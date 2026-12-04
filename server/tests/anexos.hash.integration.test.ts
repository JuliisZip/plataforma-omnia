import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { Escola, hashDe, pausa, sqlstate, TX, um } from './anexos.fixture.js';

// Regras de propagação de bloqueio por SHA-256 (decisões de 04/12/2026), simuladas em SQL como o serviço as fará:
// trava consultiva 7414 por hash, conferência na liberação, alcance restrito a malware e expurgo de falso positivo.
// O invariante I8 (objeto liberado com hash bloqueado por malware) é avaliado por cenário, sobre o hash do cenário.
vi.setConfig({ testTimeout: 90000 });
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

// Conclusão do worker (passo 3): scanner devolveu "limpo". pg_advisory_xact_lock devolve void, que o $queryRaw do
// Prisma não desserializa; por isso a trava é chamada por $executeRaw.
async function concluir(o: string, hash: Buffer, comTrava: boolean) {
  return db.$transaction(async (tx) => {
    if (comTrava) await tx.$executeRaw`SELECT pg_advisory_xact_lock(7414, hashtext(encode(${hash}::bytea, 'hex')))`;
    const r = um(await tx.$queryRaw<{ ha: boolean }[]>`SELECT EXISTS (SELECT 1 FROM anexo_objetos WHERE sha256 = ${hash}::bytea AND estado = 'bloqueado' AND motivo = 'malware') AS ha`);
    if (r.ha) {
      await tx.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${o}::uuid AND estado = 'quarentena'`;
      return 'bloqueado';
    }
    await tx.$executeRaw`UPDATE anexo_objetos SET estado = 'liberado', inspecionado_em = now() WHERE id = ${o}::uuid AND estado = 'quarentena'`;
    return 'liberado';
  }, TX);
}
// Propagação ou bloqueio central por hash: captura os IDs, trava pela L1 e bloqueia.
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
// A propagação só parte de bloqueio por malware (scanner ou operador central), nunca de decisão de administrador.
async function propagarDe(o: string): Promise<number | 'nao-propaga'> {
  const r = um(await db.$queryRaw<{ sha256: Buffer; motivo: string | null }[]>`SELECT sha256, motivo FROM anexo_objetos WHERE id = ${o}::uuid AND estado = 'bloqueado'`);
  return r.motivo === 'malware' ? bloquearPorHash(r.sha256, true, 0) : 'nao-propaga';
}
// Invariante I8 do cenário: objeto liberado cujo hash tem objeto bloqueado por malware.
async function i8(hash: Buffer): Promise<number> {
  const r = um(await db.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM anexo_objetos l
     WHERE l.sha256 = ${hash}::bytea AND l.estado = 'liberado'
       AND EXISTS (SELECT 1 FROM anexo_objetos b WHERE b.sha256 = l.sha256 AND b.estado = 'bloqueado' AND b.motivo = 'malware')`);
  return Number(r.n);
}
const estados = async (hash: Buffer) =>
  (await db.$queryRaw<{ e: string }[]>`SELECT estado || '/' || coalesce(motivo, '-') AS e FROM anexo_objetos WHERE sha256 = ${hash}::bytea ORDER BY criado_em, id`).map((r) => r.e);

// Corrida: o bloqueio central captura os IDs e, antes do commit, X (mesmo hash) entra em quarentena e é concluído.
async function corrida(comTrava: boolean) {
  const hash = hashDe('corrida-' + randomUUID());
  await A.objeto('liberado', 'text/plain', hash);
  await B.objeto('quarentena', 'text/plain', hash);
  let capturou!: () => void;
  const jaCapturou = new Promise<void>((ok) => (capturou = ok));
  const bloqueio = bloquearPorHash(hash, comTrava, 2000, capturou);
  await jaCapturou; // X só entra em quarentena depois da captura dos IDs
  const x = await A.objeto('quarentena', 'text/plain', hash); // X entra em quarentena depois da captura
  const veredito = await concluir(x, hash, comTrava).then((r) => r, sqlstate);
  const bloqueados = await bloqueio;
  return { hash, x, veredito, bloqueados };
}

describe('corrida da trava consultiva 7414', () => {
  it('sem a trava, X escapa (documenta por que a trava existe); I8 do cenário = 1', async () => {
    const r = await corrida(false);
    expect(r.bloqueados).toBe(2);
    expect(r.veredito).toBe('liberado');
    expect(await i8(r.hash)).toBe(1);
  });

  it('com a trava, a conclusão de X espera o commit e X fica bloqueado/malware, sem deadlock; I8 do cenário = 0', async () => {
    const r = await corrida(true);
    expect(r.bloqueados).toBe(2);
    expect(r.veredito).toBe('bloqueado');
    expect(await estados(r.hash)).toEqual(['bloqueado/malware', 'bloqueado/malware', 'bloqueado/malware']);
    expect(await i8(r.hash)).toBe(0);
  });

  it('veredito do scanner já confirmado antes da captura: a conferência bloqueia X mesmo sem a trava; I8 = 0', async () => {
    const hash = hashDe('veredito-' + randomUUID());
    const y = await A.objeto('quarentena', 'text/plain', hash);
    await B.objeto('liberado', 'text/plain', hash);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${y}::uuid`;
    let capturou!: () => void;
    const jaCapturou = new Promise<void>((ok) => (capturou = ok));
    const propagacao = bloquearPorHash(hash, false, 1500, capturou);
    await jaCapturou;
    const x = await A.objeto('quarentena', 'text/plain', hash);
    expect(await concluir(x, hash, false)).toBe('bloqueado');
    await propagacao;
    expect(await i8(hash)).toBe(0);
  });
});

describe('alcance entre instituições', () => {
  it('malware do scanner bloqueia o objeto de mesmo hash de outra escola e o novo envio; I8 = 0', async () => {
    const hash = hashDe('malware-' + randomUUID());
    const a = await A.objeto('liberado', 'text/plain', hash);
    const b = await B.objeto('liberado', 'text/plain', hash);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${a}::uuid`;
    expect(await propagarDe(a)).toBe(1);
    expect(await A.estadoObjeto(b)).toBe('bloqueado');
    const novo = await B.objeto('quarentena', 'text/plain', hash);
    expect(await concluir(novo, hash, true)).toBe('bloqueado');
    expect(await i8(hash)).toBe(0);
  });

  it('decisão de administrador (revisao_manual) não propaga nem impede a liberação em outra escola; I8 = 0', async () => {
    const hash = hashDe('revisao-' + randomUUID());
    const a = await A.objeto('liberado', 'text/plain', hash);
    const b = await B.objeto('liberado', 'text/plain', hash);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'revisao_manual' WHERE id = ${a}::uuid`;
    expect(await propagarDe(a)).toBe('nao-propaga');
    expect(await A.estadoObjeto(b)).toBe('liberado');
    const novo = await B.objeto('quarentena', 'text/plain', hash);
    expect(await concluir(novo, hash, true)).toBe('liberado');
    expect(await i8(hash)).toBe(0);
  });
});

describe('falso positivo (operador central)', () => {
  it('expurga os bloqueados por malware do hash em todas as instituições e libera o novo envio; bloqueado → liberado segue proibido', async () => {
    const hash = hashDe('falso-positivo-' + randomUUID());
    const a = await A.objeto('liberado', 'text/plain', hash);
    const b = await B.objeto('quarentena', 'text/plain', hash);
    const { v } = await A.atividade();
    await A.anexar(v, a, 1);
    await A.enviar(v);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${a}::uuid`;
    await propagarDe(a);
    expect(await estados(hash)).toEqual(['bloqueado/malware', 'bloqueado/malware']);
    expect(await db.$executeRaw`UPDATE anexo_objetos SET estado = 'liberado', motivo = NULL WHERE id = ${a}::uuid`.then(() => 'OK', sqlstate)).toBe('OM008');
    const expurgados = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7414, hashtext(encode(${hash}::bytea, 'hex')))`;
      const ids = (await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM anexo_objetos WHERE sha256 = ${hash}::bytea AND estado = 'bloqueado' AND motivo = 'malware' ORDER BY id`).map((r) => r.id);
      await tx.$queryRawUnsafe('SELECT anexo_travar_lote($1::uuid[])', ids);
      return tx.$executeRawUnsafe(`UPDATE anexo_objetos SET estado = 'expurgado', expurgado_em = now() WHERE id = ANY($1::uuid[]) AND estado = 'bloqueado'`, ids);
    }, TX);
    expect(expurgados).toBe(2);
    expect(await estados(hash)).toEqual(['expurgado/malware', 'expurgado/malware']);
    const h = um(await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM versao_anexos WHERE objeto_id = ${a}::uuid`);
    expect(Number(h.n)).toBe(1); // o item histórico da versão submetida continua
    void b;
    const novo = await A.objeto('quarentena', 'text/plain', hash);
    expect(await concluir(novo, hash, true)).toBe('liberado');
    expect(await i8(hash)).toBe(0);
  });
});
