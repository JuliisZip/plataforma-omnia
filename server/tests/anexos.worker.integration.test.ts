import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARCADOR_DE_DEMONSTRACAO, ScannerDemonstracao } from '../src/shared/anexos/scanner.js';
import { db } from '../src/shared/database.js';
import { logger } from '../src/shared/logger.js';
import { executarCiclo, type DependenciasDoCiclo } from '../src/worker/ciclo.js';
import { executarLaco } from '../src/worker/laco.js';
import { concluirObjeto } from '../src/worker/concluir.js';
import { devolverLease } from '../src/worker/recuperar.js';
import { reivindicarObjeto } from '../src/worker/reivindicar.js';
import { Escola, pausa, sqlstate, TX, um } from './anexos.fixture.js';
import { ScannerControlavel } from './scanner.controlavel.js';
import { arrendar, criarObjetoComArquivo, i8, inserirObjeto, LIMITES_DE_IMAGEM, linhaDe, raizEfemera, sha256De, vencerLease, type RaizEfemera } from './worker.fixture.js';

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
// Ciclo completo, laço e ponto de entrada (item 2)
describe('executarCiclo, laço e processo (item 2)', () => {
  let armaz: RaizEfemera;
  let quieto = false; // nenhum objeto de outra suíte à espera na fila
  const scanner = new ScannerControlavel();
  const dep = (o: Partial<DependenciasDoCiclo> = {}): DependenciasDoCiclo => ({
    db, armazenamento: armaz.armazenamento, scanner, limitesDeImagem: LIMITES_DE_IMAGEM,
    timeoutDoScannerMs: 5_000, tentativasMax: 5, recuoBaseMs: 1_000, recuoMaxMs: 8_000, ...o,
  });
  const nomesEm = async (sub: string) => (await readdir(path.join(armaz.raiz, sub))).sort();
  const arquivo = (id: string, sub: string) => path.join(armaz.raiz, sub, id);
  // Conteúdo único por chamada: o mesmo hash de um objeto já bloqueado por malware (de outro teste) bloquearia o novo.
  const txt = (s = 'Conteúdo fictício de teste.') => Buffer.from(s + ' ' + randomUUID(), 'utf8');

  beforeAll(async () => {
    armaz = await raizEfemera();
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'revisao_manual', lease_token = NULL, lease_ate = NULL
      WHERE instituicao_id IN (${A.id}::uuid, ${B.id}::uuid) AND estado = 'quarentena'`;
    const r = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM anexo_objetos
      WHERE estado = 'quarentena' AND (lease_ate IS NULL OR lease_ate < now()) AND tentativas < 5 AND instituicao_id NOT IN (${A.id}::uuid, ${B.id}::uuid)`;
    quieto = Number(r[0]!.n) === 0;
  }, 60000);
  afterAll(async () => {
    await armaz?.remover();
  });
  beforeEach(() => {
    scanner.modo = 'limpo';
    scanner.saudavel = true;
    scanner.esperaMs = undefined;
    scanner.aoComecarEspera = undefined;
    scanner.verificacoes = 0;
    scanner.verificacoesDeSaude = 0;
  });

  it('fila vazia: ocioso, sem efeito', async (ctx) => {
    if (!quieto) ctx.skip(); // há objetos de outras suítes no banco: o ciclo reivindicaria um deles
    expect(await executarCiclo(dep())).toEqual({ resultado: 'ocioso' });
  });

  it('objeto limpo é liberado: arquivo na área final, temporário apagado, lease limpa; I8 = 0', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
    expect(await executarCiclo(dep())).toEqual({ resultado: 'concluido', objetoId: o.id, estado: 'liberado', motivo: null, bloqueadoPorHash: false });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'liberado', motivo: null, tentativas: 1, lease_token: null });
    expect(await nomesEm('finais')).toContain(o.id);
    expect(await nomesEm('temporarios')).not.toContain(o.id);
    await armaz.armazenamento.conferirHash(o.id, 'finais', o.sha256Hex, o.bytes);
    expect(await i8(o.sha256)).toBe(0);
  });

  it('infectado (scanner de demonstração) nunca fica liberado: bloqueado/malware, arquivo isolado, nada na área final; I8 = 0', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt('antes ' + MARCADOR_DE_DEMONSTRACAO + ' depois'));
    const r = await executarCiclo(dep({ scanner: new ScannerDemonstracao() }));
    expect(r).toMatchObject({ resultado: 'concluido', objetoId: o.id, estado: 'bloqueado', motivo: 'malware' });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'bloqueado', motivo: 'malware', lease_token: null });
    expect(await nomesEm('finais')).not.toContain(o.id);
    expect(await nomesEm('temporarios')).not.toContain(o.id);
    expect(await nomesEm('isolados')).toContain(o.id);
    expect(await i8(o.sha256)).toBe(0);
    const historico = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM anexo_objetos WHERE id = ${o.id}::uuid AND estado = 'liberado'`;
    expect(Number(historico[0]!.n)).toBe(0);
  });

  it('infectado (scanner de teste): bloqueado/malware e isolado', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
    scanner.modo = 'infectado';
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', estado: 'bloqueado', motivo: 'malware' });
    expect(await nomesEm('isolados')).toContain(o.id);
  });

  it('formato inválido (HTML): bloqueado/formato_invalido e o arquivo, ainda não promovido, vai para a área isolada', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, Buffer.from('<html><body><script>1</script></body></html>'));
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', estado: 'bloqueado', motivo: 'formato_invalido' });
    expect(await nomesEm('isolados')).toContain(o.id);
    expect(await nomesEm('temporarios')).not.toContain(o.id);
    expect(scanner.verificacoes).toBe(0); // nem chegou ao scanner
  });

  it('hash divergente (arquivo adulterado): bloqueado/inspecao_falhou e isolado', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
    await writeFile(arquivo(o.id, 'temporarios'), Buffer.alloc(o.bytes, 0x41));
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', estado: 'bloqueado', motivo: 'inspecao_falhou' });
    expect(await nomesEm('isolados')).toContain(o.id);
  });

  it('tamanho divergente do banco: bloqueado/inspecao_falhou', async () => {
    const id = randomUUID();
    const r = await armaz.armazenamento.gravarTemporario(id, Readable.from([txt()]), { limiteBytes: 1_000_000 });
    await inserirObjeto(A, { id, bytes: r.bytes + 1, sha256: Buffer.from(r.sha256, 'hex') });
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', objetoId: id, estado: 'bloqueado', motivo: 'inspecao_falhou' });
  });

  it('hash já bloqueado por malware em outra instituição: o novo conclui bloqueado/malware, isolado; I8 = 0', async () => {
    const conteudo = txt('conteúdo conhecido ' + randomUUID());
    const conhecido = await inserirObjeto(B, { sha256: sha256De(conteudo) });
    await bloquear(conhecido.id, 'malware');
    const novo = await criarObjetoComArquivo(A, armaz.armazenamento, conteudo);
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', objetoId: novo.id, estado: 'bloqueado', motivo: 'malware', bloqueadoPorHash: true });
    expect(await nomesEm('isolados')).toContain(novo.id);
    expect(await nomesEm('finais')).not.toContain(novo.id);
    expect(await i8(novo.sha256)).toBe(0);
  });

  it('queda depois de promover e antes de concluir: o reprocessamento segue do arquivo final e libera', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt('promovido antes da queda'));
    await armaz.armazenamento.promover(o.id); // o worker anterior promoveu e caiu
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', objetoId: o.id, estado: 'liberado' });
    expect(await nomesEm('finais')).toContain(o.id);
  });

  it('scanner com a saúde ruim: nada é reivindicado nem consome tentativa', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
    scanner.saudavel = false;
    for (let i = 0; i < 6; i++) expect(await executarCiclo(dep())).toEqual({ resultado: 'scanner_indisponivel' });
    expect(scanner.verificacoes).toBe(0);
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'quarentena', tentativas: 0, lease_token: null });
  });

  it('scanner cai durante a verificação: lease devolvida com tentativas - 1 e recuo; nunca liberado, nem depois de muitas vezes', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
    scanner.modo = 'indisponivel';
    for (let i = 0; i < 8; i++) {
      expect(await executarCiclo(dep(), { recuoDoScannerMs: 20_000 })).toEqual({ resultado: 'scanner_indisponivel', objetoId: o.id });
      const l = await linhaDe(o.id);
      expect(l).toMatchObject({ estado: 'quarentena', motivo: null, tentativas: 0 });
      expect((l.lease_ate!.getTime() - Date.now()) / 1000).toBeGreaterThan(15); // recuo
      await vencerLease(o.id); // o recuo termina
    }
    expect(await nomesEm('finais')).not.toContain(o.id);
    // quando o scanner volta, o objeto é inspecionado normalmente
    scanner.modo = 'limpo';
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', objetoId: o.id, estado: 'liberado' });
  });

  it('limite de 5 tentativas: erros do arquivo contam; a quinta bloqueia como inspecao_falhou e a fila não o pega mais', async () => {
    const o = await inserirObjeto(A); // sem arquivo no armazenamento: erro do próprio arquivo
    for (let n = 1; n <= 4; n++) {
      expect(await executarCiclo(dep())).toEqual({ resultado: 'tentativa_falha', objetoId: o.id, codigo: 'AUSENTE', tentativas: n });
      const l = await linhaDe(o.id);
      expect(l).toMatchObject({ estado: 'quarentena', tentativas: n });
      expect(l.lease_ate!.getTime()).toBeGreaterThan(Date.now()); // recuo exponencial
      await vencerLease(o.id);
    }
    expect(await executarCiclo(dep())).toMatchObject({ resultado: 'concluido', objetoId: o.id, estado: 'bloqueado', motivo: 'inspecao_falhou' });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'bloqueado', motivo: 'inspecao_falhou', tentativas: 5, lease_token: null });
    if (quieto) expect(await executarCiclo(dep())).toEqual({ resultado: 'ocioso' });
  });

  it('o recuo por erro do arquivo é exponencial (1 s, 2 s, 4 s, 8 s)', async () => {
    const o = await inserirObjeto(A);
    const esperas: number[] = [];
    for (let n = 1; n <= 4; n++) {
      await executarCiclo(dep());
      esperas.push(Math.round(((await linhaDe(o.id)).lease_ate!.getTime() - Date.now()) / 1000));
      await vencerLease(o.id);
    }
    expect(esperas[0]!).toBeLessThanOrEqual(1);
    expect(esperas[1]!).toBeGreaterThanOrEqual(1);
    expect(esperas[1]!).toBeLessThanOrEqual(2);
    expect(esperas[2]!).toBeGreaterThanOrEqual(3);
    expect(esperas[2]!).toBeLessThanOrEqual(4);
    expect(esperas[3]!).toBeGreaterThanOrEqual(7);
    expect(esperas[3]!).toBeLessThanOrEqual(8);
  });

  it('scanner lento além do limite de tempo: conta tentativa, volta à fila e nada é liberado', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
    scanner.modo = 'lento';
    expect(await executarCiclo(dep({ timeoutDoScannerMs: 200 }))).toEqual({ resultado: 'tentativa_falha', objetoId: o.id, codigo: 'SCANNER_TEMPO_ESGOTADO', tentativas: 1 });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'quarentena', tentativas: 1 });
    scanner.liberar();
  });

  it('lease perdida durante o processamento: o resultado é descartado, o outro dono continua e nenhum arquivo é movido', async () => {
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
    scanner.modo = 'lento';
    const dentro = new Promise<void>((ok) => (scanner.aoComecarEspera = ok));
    const ciclo = executarCiclo(dep({ timeoutDoScannerMs: 30_000 }));
    await dentro;
    await vencerLease(o.id);
    const outro = await reivindicarObjeto(db, { tentativasMax: 5 }); // outro worker assume o objeto
    expect(outro?.id).toBe(o.id);
    scanner.liberar();
    expect(await ciclo).toEqual({ resultado: 'lease_perdida', objetoId: o.id });
    expect(await linhaDe(o.id)).toMatchObject({ estado: 'quarentena', lease_token: outro!.leaseToken });
  });

  it('dois workers simultâneos processam cada objeto exatamente uma vez', async (ctx) => {
    if (!quieto) ctx.skip();
    const objetos = [];
    for (let i = 0; i < 8; i++) objetos.push(await criarObjetoComArquivo(i % 2 ? A : B, armaz.armazenamento, txt('objeto ' + i + ' ' + randomUUID())));
    const trabalhador = async () => {
      const feitos: string[] = [];
      for (;;) {
        const r = await executarCiclo(dep());
        if (r.resultado === 'ocioso') return feitos;
        if (r.resultado === 'concluido') feitos.push(r.objetoId);
      }
    };
    const [w1, w2] = await Promise.all([trabalhador(), trabalhador()]);
    expect([...w1, ...w2].sort()).toEqual(objetos.map((o) => o.id).sort()); // união exata, sem repetição
    expect(w1.filter((id) => w2.includes(id))).toEqual([]);
    expect(scanner.verificacoes).toBe(8);
    for (const o of objetos) expect(await linhaDe(o.id)).toMatchObject({ estado: 'liberado', tentativas: 1 });
  });

  it('o registro do ciclo não contém conteúdo, caminho da raiz, nome de arquivo nem token de lease', async () => {
    const segredo = 'CONTEUDO-SECRETO-' + randomUUID();
    const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt(segredo));
    const espioes = (['info', 'warn', 'error', 'debug', 'fatal'] as const).map((n) => vi.spyOn(logger, n).mockImplementation(() => undefined));
    let chamadas: unknown[][] = [];
    try {
      await executarCiclo(dep());
      scanner.modo = 'indisponivel';
      await criarObjetoComArquivo(A, armaz.armazenamento, txt(segredo + ' 2'));
      await executarCiclo(dep());
    } finally {
      chamadas = espioes.flatMap((e) => [...(e.mock.calls as unknown[][])]); // copiar antes de restaurar (mockRestore zera as chamadas)
      for (const e of espioes) e.mockRestore();
    }
    expect(chamadas.length).toBeGreaterThan(0);
    const texto = JSON.stringify(chamadas);
    expect(texto).not.toContain(segredo);
    expect(texto).not.toContain(armaz.raiz);
    expect(texto).not.toContain(armaz.raiz.replaceAll('\\', '\\\\'));
    expect(texto).not.toContain('arquivo-ficticio');
    // Os únicos UUIDs que aparecem são IDs de objeto e de instituição (um token de lease também é UUID e seria pego aqui).
    const uuids = new Set(texto.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g) ?? []);
    const objetosVistos = new Set((await db.$queryRaw<{ id: string }[]>`SELECT id::text FROM anexo_objetos WHERE instituicao_id = ${A.id}::uuid`).map((r) => r.id));
    for (const u of uuids) expect(objetosVistos.has(u) || u === A.id || u === B.id).toBe(true);
    expect(uuids.has(o.id)).toBe(true);
    for (const [campos] of chamadas as [Record<string, unknown>][]) expect(campos).toMatchObject({ ator: 'worker-inspecao' });
  });

  describe('laço', () => {
    it('processa a fila e encerra de forma ordenada ao receber o sinal', async () => {
      const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
      const controle = new AbortController();
      const resultados: string[] = [];
      const laco = executarLaco(dep(), {
        sinal: controle.signal, intervaloMs: 50, recuoBaseMs: 50, recuoMaxMs: 200,
        aoTerminarCiclo: (r) => {
          resultados.push(r.resultado);
          if (r.resultado === 'concluido' && r.objetoId === o.id) controle.abort();
        },
      });
      await laco; // termina sozinho depois de concluir o objeto
      expect((await linhaDe(o.id)).estado).toBe('liberado');
      expect(resultados).toContain('concluido');
    });

    it('encerramento ordenado: o ciclo em andamento termina (não é cortado) antes de o laço sair', async () => {
      const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
      scanner.modo = 'lento';
      const dentro = new Promise<void>((ok) => (scanner.aoComecarEspera = ok));
      const controle = new AbortController();
      let terminou = false;
      const laco = executarLaco(dep({ timeoutDoScannerMs: 30_000 }), { sinal: controle.signal, intervaloMs: 50, recuoBaseMs: 50, recuoMaxMs: 200 }).then(() => (terminou = true));
      await dentro;
      controle.abort(); // pedido de encerramento no meio da verificação
      await new Promise((ok) => setTimeout(ok, 400));
      expect(terminou).toBe(false); // ainda terminando o ciclo
      scanner.liberar();
      await laco;
      expect((await linhaDe(o.id)).estado).toBe('liberado'); // o objeto foi concluído, não abandonado
    });

    it('scanner indisponível: o laço espera com recuo e não consome tentativa; ao voltar, conclui', async () => {
      const o = await criarObjetoComArquivo(A, armaz.armazenamento, txt());
      scanner.saudavel = false;
      const controle = new AbortController();
      const resultados: string[] = [];
      const laco = executarLaco(dep(), {
        sinal: controle.signal, intervaloMs: 30, recuoBaseMs: 30, recuoMaxMs: 120,
        aoTerminarCiclo: (r) => {
          resultados.push(r.resultado);
          if (resultados.filter((x) => x === 'scanner_indisponivel').length === 3) scanner.saudavel = true;
          if (r.resultado === 'concluido' && r.objetoId === o.id) controle.abort();
        },
      });
      await laco;
      expect(resultados.slice(0, 3)).toEqual(['scanner_indisponivel', 'scanner_indisponivel', 'scanner_indisponivel']);
      expect(await linhaDe(o.id)).toMatchObject({ estado: 'liberado', tentativas: 1 });
    });
  });

  describe('ponto de entrada (npm run worker)', () => {
    const servidor = path.resolve(__dirname, '..');
    const rodar = (extra: Record<string, string | undefined>, ms = 60_000) =>
      spawnSync(process.execPath, ['--import', 'tsx', 'src/worker/main.ts'], {
        cwd: servidor, encoding: 'utf8', timeout: ms,
        env: { ...process.env, ANEXOS_SCANNER: undefined, ANEXOS_RAIZ_PRIVADA: undefined, ...extra } as NodeJS.ProcessEnv,
      });

    it('sem ANEXOS_SCANNER não inicia (falha fechada) e sai com código 1', () => {
      const r = rodar({});
      expect(r.status).toBe(1);
      expect(r.stdout + r.stderr).toContain('configuracao_invalida');
    });

    it('sem raiz privada não inicia', () => {
      const r = rodar({ ANEXOS_SCANNER: 'demonstracao' });
      expect(r.status).toBe(1);
      expect(r.stdout + r.stderr).toContain('ANEXOS_RAIZ_PRIVADA');
    });

    it('com a configuração certa inicia, registra o aviso de substituto de demonstração e encerra quando a fila está vazia e o processo é morto', async (ctx) => {
      if (!quieto) ctx.skip(); // o processo reivindicaria objetos de outras suítes
      const { spawn } = await import('node:child_process');
      const filho = spawn(process.execPath, ['--import', 'tsx', 'src/worker/main.ts'], {
        cwd: servidor,
        env: { ...process.env, ANEXOS_SCANNER: 'demonstracao', ANEXOS_RAIZ_PRIVADA: armaz.raiz, ANEXOS_WORKER_INTERVALO_MS: '200' } as NodeJS.ProcessEnv,
      });
      let saida = '';
      filho.stdout.on('data', (b: Buffer) => (saida += b.toString()));
      filho.stderr.on('data', (b: Buffer) => (saida += b.toString()));
      try {
        // o aviso do scanner e a mensagem de início chegam em momentos diferentes: espera pelos dois
        await vi.waitFor(
          () => {
            expect(saida).toContain('scanner_de_demonstracao');
            expect(saida).toMatch(/não é antivírus/);
            expect(saida).toContain('"iniciado"');
          },
          { timeout: 40_000, interval: 200 },
        );
        expect(saida).not.toContain(armaz.raiz);
      } finally {
        filho.kill();
      }
    });
  });
});
