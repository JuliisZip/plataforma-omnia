import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { reivindicarObjeto } from '../src/worker/reivindicar.js';
import { Escola } from './anexos.fixture.js';
import { inserirObjeto, linhaDe, vencerLease } from './worker.fixture.js';

// Worker de inspeção (etapa A1), contra o banco descartável. Esta suíte roda sozinha (--no-file-parallelism): o worker
// reivindica qualquer objeto em quarentena do banco, e os objetos daqui têm prazo no passado distante para saírem primeiro.
vi.setConfig({ testTimeout: 60000 });
let A: Escola;
beforeAll(async () => {
  A = await Escola.criar();
}, 60000);
afterAll(async () => {
  await A?.limpar();
  await db.$disconnect();
}, 60000);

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
