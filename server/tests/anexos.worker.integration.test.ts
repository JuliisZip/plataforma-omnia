import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { concluirObjeto } from '../src/worker/concluir.js';
import { devolverLease } from '../src/worker/recuperar.js';
import { reivindicarObjeto } from '../src/worker/reivindicar.js';
import { Escola, pausa, sqlstate, TX, um } from './anexos.fixture.js';
import { arrendar, i8, inserirObjeto, linhaDe, sha256De, vencerLease } from './worker.fixture.js';

// Worker de inspeção (etapa A1), contra o banco descartável. Esta suíte roda sozinha (--no-file-parallelism): o worker
// reivindica qualquer objeto em quarentena do banco, e os objetos daqui têm prazo no passado distante para saírem primeiro.
vi.setConfig({ testTimeout: 60000 });
let A: Escola;
let B: Escola;
beforeAll(async () => {
  A = await Escola.criar();
  B = await Escola.criar();
}, 60000);
afterAll(async () => {
  await A?.limpar();
  await B?.limpar();
  await db.$disconnect();
}, 60000);

// Cada teste começa com a fila das duas escolas vazia: sobras de testes anteriores (objetos ainda em quarentena) seriam
// reivindicadas no lugar do objeto do teste. Objetos de outras suítes ficam atrás pelo prazo no passado distante.
beforeEach(async () => {
  await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'revisao_manual', lease_token = NULL, lease_ate = NULL
    WHERE instituicao_id IN (${A.id}::uuid, ${B.id}::uuid) AND estado = 'quarentena'`;
});

const TENTATIVAS = 5;

describe('reivindicar (item 3)', () => {
  it('devolve o objeto mais antigo, com lease de 10 minutos, tentativas + 1 e token', async () => {
    const x = await inserirObjeto(A);
    const y = await inserirObjeto(A);
    const r = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS });
    expect(r).toMatchObject({ id: x.id, instituicaoId: A.id, mime: 'text/plain', bytes: 1000, tentativas: 1 });
    expect(r!.sha256Hex).toBe(x.sha256Hex);
    expect(r!.sha256.equals(x.sha256)).toBe(true);
    const l = await linhaDe(x.id);
    expect(l.lease_token).toBe(r!.leaseToken);
    expect(l.tentativas).toBe(1);
    const restante = (l.lease_ate!.getTime() - Date.now()) / 1000;
    expect(restante).toBeGreaterThan(590);
    expect(restante).toBeLessThanOrEqual(600);
    expect((await linhaDe(y.id)).lease_token).toBeNull(); // o outro não foi tocado
    const seguinte = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS });
    expect(seguinte?.id).toBe(y.id);
  });

  it('não reivindica objeto com lease ativa, nem liberado, nem bloqueado, nem com tentativas no limite', async () => {
    const comLease = await inserirObjeto(A);
    await db.$executeRaw`UPDATE anexo_objetos SET lease_token = gen_random_uuid(), lease_ate = now() + interval '5 minutes' WHERE id = ${comLease.id}::uuid`;
    const liberado = await inserirObjeto(A);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'liberado', inspecionado_em = now() WHERE id = ${liberado.id}::uuid`;
    const bloqueado = await inserirObjeto(A);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${bloqueado.id}::uuid`;
    const noLimite = await inserirObjeto(A);
    await db.$executeRaw`UPDATE anexo_objetos SET tentativas = ${TENTATIVAS}::smallint WHERE id = ${noLimite.id}::uuid`;
    const ids = new Set([comLease.id, liberado.id, bloqueado.id, noLimite.id]);
    const r = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS });
    expect(r === undefined || !ids.has(r.id)).toBe(true);
    if (r) await vencerLease(r.id); // devolve o objeto de outra suíte, se houver
    // o limite é configurável: com 6, o objeto com 5 tentativas volta a ser elegível
    const r2 = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS + 1 });
    expect(r2?.id).toBe(noLimite.id);
    expect(r2?.tentativas).toBe(TENTATIVAS + 1);
  });

  it('lease expirada volta à fila, com mais uma tentativa e outro token', async () => {
    const x = await inserirObjeto(A);
    const primeira = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS });
    expect(primeira?.id).toBe(x.id);
    const outro = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS });
    expect(outro?.id).not.toBe(x.id); // lease ativa: ninguém mais o pega
    if (outro) await vencerLease(outro.id);
    await vencerLease(x.id);
    const segunda = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS });
    expect(segunda?.id).toBe(x.id);
    expect(segunda?.tentativas).toBe(2);
    expect(segunda?.leaseToken).not.toBe(primeira?.leaseToken);
    expect((await linhaDe(x.id)).lease_token).toBe(segunda?.leaseToken);
  });

  it('dois workers simultâneos nunca pegam o mesmo objeto', async () => {
    const meus = await Promise.all(Array.from({ length: 8 }, () => inserirObjeto(A)));
    const ids = new Set(meus.map((m) => m.id));
    // 16 reivindicações ao mesmo tempo (dois workers de 8) sobre 8 objetos elegíveis
    const resultados = await Promise.all(Array.from({ length: 16 }, () => reivindicarObjeto(db, { tentativasMax: TENTATIVAS })));
    const pegos = resultados.filter((r) => r !== undefined).map((r) => r!.id);
    expect(new Set(pegos).size).toBe(pegos.length); // nenhum objeto duas vezes
    expect(pegos.filter((id) => ids.has(id))).toHaveLength(8); // e todos os meus foram atendidos
    for (const m of meus) expect((await linhaDe(m.id)).tentativas).toBe(1); // cada um foi reivindicado exatamente uma vez
    for (const id of pegos) if (!ids.has(id)) await vencerLease(id);
  });

  it('a reivindicação usa o token informado e uma única instrução em transação curta', async () => {
    const x = await inserirObjeto(A);
    const token = randomUUID();
    const r = await reivindicarObjeto(db, { tentativasMax: TENTATIVAS, leaseToken: token });
    expect(r?.id).toBe(x.id);
    expect(r?.leaseToken).toBe(token);
  });
});

// Conclusão (item 5)
const mesmoHash = (tag: string) => sha256De(Buffer.from(tag + randomUUID()));
const bloquear = (id: string, motivo: string) => db.$executeRawUnsafe(`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = $2 WHERE id = $1::uuid`, id, motivo);
async function pronto(escola: Escola, hash?: Buffer) {
  const o = await inserirObjeto(escola, hash ? { sha256: hash } : {});
  const leaseToken = await arrendar(o.id);
  return { ...o, leaseToken };
}

describe('concluir (item 5)', () => {
  it('liberar: estado liberado, sem motivo, lease limpa e instante gravado; I8 = 0', async () => {
    const o = await pronto(A);
    expect(await concluirObjeto({ db }, o, { estado: 'liberado' })).toEqual({ tipo: 'concluido', estado: 'liberado', motivo: null, bloqueadoPorHash: false });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'liberado', motivo: null, lease_token: null, lease_ate: null });
    expect((await linhaDe(o.id)).inspecionado_em).not.toBeNull();
    expect(await i8(o.sha256)).toBe(0);
  });

  it.each(['malware', 'formato_invalido', 'inspecao_falhou'] as const)('bloquear por %s', async (motivo) => {
    const o = await pronto(A);
    expect(await concluirObjeto({ db }, o, { estado: 'bloqueado', motivo })).toEqual({ tipo: 'concluido', estado: 'bloqueado', motivo, bloqueadoPorHash: false });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'bloqueado', motivo, lease_token: null, lease_ate: null });
  });

  it('conferência de hash: mesmo conteúdo já bloqueado por malware (outra instituição) conclui bloqueado/malware; I8 = 0', async () => {
    const h = mesmoHash('malware');
    const conhecido = await inserirObjeto(B, { sha256: h });
    await bloquear(conhecido.id, 'malware');
    const novo = await pronto(A, h);
    expect(await concluirObjeto({ db }, novo, { estado: 'liberado' })).toEqual({ tipo: 'concluido', estado: 'bloqueado', motivo: 'malware', bloqueadoPorHash: true });
    expect(await linhaDe(novo.id)).toMatchObject({ estado: 'bloqueado', motivo: 'malware' });
    expect(await i8(h)).toBe(0);
  });

  it('conferência de hash: bloqueio por revisao_manual, formato_invalido ou expurgado NÃO impede a liberação; I8 = 0', async () => {
    const h = mesmoHash('outros');
    const a = await inserirObjeto(B, { sha256: h });
    await bloquear(a.id, 'revisao_manual');
    const b = await inserirObjeto(B, { sha256: h });
    await bloquear(b.id, 'formato_invalido');
    const c = await inserirObjeto(B, { sha256: h });
    await bloquear(c.id, 'malware');
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', expurgado_em = now() WHERE id = ${c.id}::uuid`; // falso positivo expurgado
    const novo = await pronto(A, h);
    expect(await concluirObjeto({ db }, novo, { estado: 'liberado' })).toMatchObject({ tipo: 'concluido', estado: 'liberado', bloqueadoPorHash: false });
    expect(await i8(h)).toBe(0);
  });

  it('lease perdida: token errado, objeto já concluído ou reivindicado por outro worker descartam o resultado sem efeito', async () => {
    const o = await pronto(A);
    expect(await concluirObjeto({ db }, { ...o, leaseToken: randomUUID() }, { estado: 'liberado' })).toEqual({ tipo: 'lease_perdida' });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'quarentena', lease_token: o.leaseToken });
    // lease vence e outro worker reivindica; o primeiro conclui com o token antigo
    await vencerLease(o.id);
    const outro = await reivindicarObjeto(db, { tentativasMax: 5 });
    expect(outro?.id).toBe(o.id);
    expect(await concluirObjeto({ db }, o, { estado: 'bloqueado', motivo: 'malware' })).toEqual({ tipo: 'lease_perdida' });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'quarentena', motivo: null, lease_token: outro!.leaseToken });
    // o dono atual conclui; uma repetição do resultado antigo continua sem efeito
    expect(await concluirObjeto({ db }, outro!, { estado: 'liberado' })).toMatchObject({ tipo: 'concluido', estado: 'liberado' });
    expect(await concluirObjeto({ db }, outro!, { estado: 'bloqueado', motivo: 'malware' })).toEqual({ tipo: 'lease_perdida' });
    expect((await linhaDe(o.id)).estado).toBe('liberado');
  });

  it('uma lease perdida também não aplica a conferência de hash de forma a mudar outro objeto (só o próprio objeto é escrito)', async () => {
    const h = mesmoHash('so-proprio');
    const outro = await inserirObjeto(B, { sha256: h });
    const o = await pronto(A, h);
    await concluirObjeto({ db }, { ...o, leaseToken: randomUUID() }, { estado: 'liberado' });
    expect((await linhaDe(outro.id)).estado).toBe('quarentena');
  });
});

// Corrida da trava 7414 em duas sessões, contra o código do worker (concluirObjeto). A outra sessão é o bloqueio central por
// hash, em SQL, como a propagação da proposta: captura os IDs, espera, trava pela função L1 e bloqueia.
async function bloquearPorHash(hash: Buffer, comTrava: boolean, espera: number, aoCapturar?: () => void) {
  return db.$transaction(async (tx) => {
    if (comTrava) await tx.$executeRaw`SELECT pg_advisory_xact_lock(7414, hashtext(encode(${hash}::bytea, 'hex')))`;
    const ids = (await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM anexo_objetos WHERE sha256 = ${hash}::bytea AND estado IN ('quarentena','liberado') ORDER BY id`).map((r) => r.id);
    aoCapturar?.();
    await pausa(espera);
    await tx.$queryRawUnsafe('SELECT anexo_travar_lote($1::uuid[])', ids);
    await tx.$executeRawUnsafe(`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ANY($1::uuid[]) AND estado IN ('quarentena','liberado')`, ids);
    return ids.length;
  }, TX);
}
async function corrida(comTrava: boolean) {
  const hash = mesmoHash('corrida');
  await inserirObjeto(A, { sha256: hash });
  await inserirObjeto(B, { sha256: hash });
  let capturou!: () => void;
  const jaCapturou = new Promise<void>((ok) => (capturou = ok));
  const bloqueio = bloquearPorHash(hash, comTrava, 2000, capturou);
  await jaCapturou; // X só entra em quarentena depois da captura dos IDs
  const x = await pronto(A, hash);
  const inicio = Date.now();
  const deps = comTrava ? { db } : { db, travarConteudo: async () => undefined }; // sem a trava: só para documentar o defeito
  const resultado = await concluirObjeto(deps, x, { estado: 'liberado' }).then((r) => r, sqlstate);
  const esperouMs = Date.now() - inicio;
  const bloqueados = await bloqueio;
  return { hash, x, resultado, bloqueados, esperouMs };
}

describe('corrida da trava 7414 contra o código do worker (item 5)', () => {
  it('sem a trava, X escapa e é liberado (documenta por que a trava existe); I8 do cenário = 1', async () => {
    const r = await corrida(false);
    expect(r.bloqueados).toBe(2);
    expect(r.resultado).toMatchObject({ tipo: 'concluido', estado: 'liberado' });
    expect(await i8(r.hash)).toBe(1);
    expect(r.esperouMs).toBeLessThan(1500); // não esperou o commit do bloqueio
  });

  it('com a trava, concluirObjeto espera o commit do bloqueio e X conclui bloqueado/malware, sem deadlock; I8 do cenário = 0', async () => {
    const r = await corrida(true);
    expect(r.bloqueados).toBe(2);
    expect(r.resultado).toEqual({ tipo: 'concluido', estado: 'bloqueado', motivo: 'malware', bloqueadoPorHash: true });
    expect(r.esperouMs).toBeGreaterThan(1000); // ficou esperando a trava 7414
    expect(await linhaDe(r.x.id)).toMatchObject({ estado: 'bloqueado', motivo: 'malware' });
    expect(await i8(r.hash)).toBe(0);
  });

  it('hashes diferentes não se serializam: a conclusão de outro conteúdo não espera a propagação', async () => {
    const h1 = mesmoHash('seg1');
    const h2 = mesmoHash('seg2');
    await inserirObjeto(A, { sha256: h1 });
    let capturou!: () => void;
    const jaCapturou = new Promise<void>((ok) => (capturou = ok));
    const bloqueio = bloquearPorHash(h1, true, 1500, capturou);
    await jaCapturou;
    const y = await pronto(B, h2);
    const t0 = Date.now();
    expect(await concluirObjeto({ db }, y, { estado: 'liberado' })).toMatchObject({ estado: 'liberado' });
    expect(Date.now() - t0).toBeLessThan(1200);
    await bloqueio;
    expect(um([await i8(h2)])).toBe(0);
  });
});
// Recuperação (item 6)
describe('devolver a lease (item 6)', () => {
  it('scanner indisponível: tentativas - 1, recuo mantendo o token, objeto fora da fila durante o recuo e nada liberado', async () => {
    const x = await inserirObjeto(A);
    const r = (await reivindicarObjeto(db, { tentativasMax: 5 }))!;
    expect(r.id).toBe(x.id);
    expect(r.tentativas).toBe(1);
    expect(await devolverLease(db, r, { devolverTentativa: true, esperaMs: 30_000 })).toBe(true);
    const l = await linhaDe(x.id);
    expect(l).toMatchObject({ estado: 'quarentena', motivo: null, tentativas: 0, lease_token: r.leaseToken });
    const espera = (l.lease_ate!.getTime() - Date.now()) / 1000;
    expect(espera).toBeGreaterThan(25);
    expect(espera).toBeLessThanOrEqual(30);
    const outro = await reivindicarObjeto(db, { tentativasMax: 5 });
    expect(outro?.id).not.toBe(x.id); // durante o recuo ninguém o reivindica
    if (outro) await vencerLease(outro.id);
    await vencerLease(x.id); // o recuo termina
    const de_novo = await reivindicarObjeto(db, { tentativasMax: 5 });
    expect(de_novo?.id).toBe(x.id);
    expect(de_novo?.tentativas).toBe(1); // a indisponibilidade não consumiu tentativa
  });

  it('indisponibilidade repetida muitas vezes nunca consome tentativa nem libera o objeto', async () => {
    const x = await inserirObjeto(A);
    for (let i = 0; i < 10; i++) {
      const r = (await reivindicarObjeto(db, { tentativasMax: 5 }))!;
      expect(r.id).toBe(x.id);
      expect(r.tentativas).toBe(1);
      await devolverLease(db, r, { devolverTentativa: true, esperaMs: 0 });
      await vencerLease(x.id);
    }
    expect(await linhaDe(x.id)).toMatchObject({ estado: 'quarentena', tentativas: 0 });
  });

  it('erro do arquivo: a tentativa fica contada', async () => {
    const x = await inserirObjeto(A);
    const r = (await reivindicarObjeto(db, { tentativasMax: 5 }))!;
    await devolverLease(db, r, { devolverTentativa: false, esperaMs: 5_000 });
    expect(await linhaDe(x.id)).toMatchObject({ estado: 'quarentena', tentativas: 1 });
  });

  it('lease perdida ou objeto já decidido: não altera nada e informa false', async () => {
    const x = await inserirObjeto(A);
    const r = (await reivindicarObjeto(db, { tentativasMax: 5 }))!;
    expect(await devolverLease(db, { id: x.id, leaseToken: randomUUID() }, { devolverTentativa: true, esperaMs: 0 })).toBe(false);
    expect((await linhaDe(x.id)).tentativas).toBe(1);
    await concluirObjeto({ db }, r, { estado: 'liberado' });
    expect(await devolverLease(db, r, { devolverTentativa: true, esperaMs: 0 })).toBe(false);
    expect(await linhaDe(x.id)).toMatchObject({ estado: 'liberado', tentativas: 1 });
  });

  it('tentativas nunca ficam abaixo de zero', async () => {
    const x = await inserirObjeto(A);
    const token = await arrendar(x.id);
    await db.$executeRaw`UPDATE anexo_objetos SET tentativas = 0 WHERE id = ${x.id}::uuid`;
    expect(await devolverLease(db, { id: x.id, leaseToken: token }, { devolverTentativa: true, esperaMs: 0 })).toBe(true);
    expect((await linhaDe(x.id)).tentativas).toBe(0);
  });
});