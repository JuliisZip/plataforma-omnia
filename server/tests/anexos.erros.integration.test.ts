import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { Escola, pausa, restricao, sqlstate, truncarDesfeito, TX, um } from './anexos.fixture.js';

// Mapeamento de erros do @prisma/adapter-pg e do cliente Prisma (primeiro passo de implementação da fase 4).
// Resultado do ensaio da etapa 4A: o SQLSTATE chega em meta.driverAdapterError.cause.originalCode por $executeRaw,
// $queryRaw, $transaction (interativa e em lote) e pela API de modelos; o código do Prisma varia (P2010, P2039, P2002).
// O nome da restrição só chega como campo para violação de unicidade (cause.constraint.index).
vi.setConfig({ testTimeout: 90000 });
let E: Escola;
beforeAll(async () => {
  E = await Escola.criar();
}, 60000);
afterAll(async () => {
  await E?.limpar();
  await db.$disconnect();
}, 60000);

interface Forma {
  code?: string;
  meta?: { modelName?: string; driverAdapterError?: { name?: string; cause?: { originalCode?: string; originalMessage?: string; kind?: string; constraint?: { index?: string }; table?: string } } };
}
const capturar = async (fn: () => Promise<unknown>): Promise<Forma> => {
  try {
    await fn();
  } catch (e) {
    return e as Forma;
  }
  throw new Error('a operação não falhou');
};
const originalCode = (e: Forma) => e.meta?.driverAdapterError?.cause?.originalCode;

describe('SQLSTATE e restrição pelo cliente Prisma', () => {
  it('cada regra OM001 a OM013 e 0A000 chega como SQLSTATE próprio, por raw, transação interativa e transação em lote', async () => {
    const { a, v } = await E.atividade();
    const item = await E.anexar(v, await E.objeto('liberado'), 1);
    const outra = await E.atividade();
    await E.anexar(outra.v, await E.objeto('quarentena'), 1);
    const qua = await E.objeto('quarentena');
    const bloq = await E.objeto('bloqueado');
    const casos: [string, string][] = [
      ['OM001', `DELETE FROM versao_anexos WHERE id = '${item}'`],
      ['OM003', `UPDATE versao_anexos SET nome = 'outro' WHERE id = '${item}'`],
      ['OM006', `DELETE FROM anexo_objetos WHERE id = '${qua}'`],
      ['OM007', `UPDATE anexo_objetos SET bytes = 2 WHERE id = '${qua}'`],
      ['OM008', `UPDATE anexo_objetos SET estado = 'liberado', motivo = NULL WHERE id = '${bloq}'`],
      ['OM009', `UPDATE atividade_versoes SET status = 'em_analise', enviada_em = now() WHERE id = '${outra.v}'`],
      ['OM012', 'TRUNCATE anexo_proveniencias'],
      ['0A000', 'TRUNCATE anexo_objetos'],
    ];
    for (const [esperado, sql] of casos) {
      if (sql.startsWith('TRUNCATE')) {
        // sempre desfeito e com lock_timeout (não bloqueia outras suítes); o SQLSTATE vem pela transação interativa
        expect(await truncarDesfeito(sql), esperado).toBe(esperado);
        continue;
      }
      const raw = await capturar(() => db.$executeRawUnsafe(sql));
      const tx = await capturar(() => db.$transaction(async (t) => t.$executeRawUnsafe(sql), TX));
      const lote = await capturar(() => db.$transaction([db.$executeRawUnsafe(sql)]));
      for (const e of [raw, tx, lote]) {
        expect(e.code, esperado).toBe('P2010');
        expect(originalCode(e), esperado).toBe(esperado);
        expect(sqlstate(e)).toBe(esperado);
      }
    }
    await E.novaVersao(a); // v vira rascunho substituído
    const om002 = await capturar(() => E.anexar(v, qua, 4));
    expect(originalCode(om002)).toBe('OM002');
    const om004 = await capturar(() => E.anexar(outra.v, bloq, 2));
    expect(originalCode(om004)).toBe('OM004');
    const om005 = await capturar(() =>
      db.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, herdado_de, slot, nome)
        SELECT instituicao_id, ${outra.v}::uuid, objeto_id, gen_random_uuid(), id, 2, nome FROM versao_anexos WHERE id = ${item}::uuid`,
    );
    expect(originalCode(om005)).toBe('OM005');
    const om010 = await (async () => {
      const x = await E.atividade();
      await E.anexar(x.v, await E.objeto('liberado', 'image/png'), 1);
      return capturar(() => E.enviar(x.v));
    })();
    expect(originalCode(om010)).toBe('OM010');
    const om011 = await (async () => {
      const x = await E.atividade();
      const i = await E.anexar(x.v, await E.objeto('liberado'), 1);
      await E.validar(x.v);
      const pub = await E.publicacao(x.v);
      await db.$executeRaw`INSERT INTO biblioteca_anexo_direitos (publicacao_id, escola_origem, versao_origem, anexo_id, credito, termos, download, copia)
        VALUES (${pub}::uuid, ${E.id}::uuid, ${x.v}::uuid, ${i}::uuid, 'c', 't', true, true)`;
      return capturar(() => db.$executeRaw`UPDATE biblioteca_anexo_direitos SET download = false WHERE publicacao_id = ${pub}::uuid`);
    })();
    expect(originalCode(om011)).toBe('OM011');
    const om013 = await capturar(() => db.$queryRawUnsafe('SELECT anexo_travar_lote($1::uuid[])', Array.from({ length: 101 }, () => randomUUID())));
    expect(originalCode(om013)).toBe('OM013');
  });

  it('23505 expõe o nome da restrição em cause.constraint.index; 23514 só pela mensagem; modelos usam P2002 (unicidade) e P2039 (demais)', async () => {
    const { v } = await E.atividade();
    const o1 = await E.objeto('liberado');
    const op = randomUUID();
    await E.anexar(v, o1, 1, null, op);
    const slot = await capturar(async () => E.anexar(v, await E.objeto('liberado'), 1));
    expect([sqlstate(slot), restricao(slot)]).toEqual(['23505', 'versao_anexos_slot_ativo']);
    const objeto = await capturar(() => E.anexar(v, o1, 2));
    expect(restricao(objeto)).toBe('versao_anexos_objeto_ativo');
    const operacao = await capturar(async () => E.anexar(v, await E.objeto('liberado'), 3, null, op));
    expect(restricao(operacao)).toBe('versao_anexos_operacao_key');
    const check = await capturar(async () => E.anexar(v, await E.objeto('liberado'), 6));
    expect(sqlstate(check)).toBe('23514');
    expect(restricao(check)).toBeUndefined();
    expect(check.meta?.driverAdapterError?.cause?.originalMessage).toContain('versao_anexos_slot_check');
    // API de modelos
    const criar = await capturar(async () => db.versao_anexos.create({ data: { instituicao_id: E.id, versao_id: v, objeto_id: await E.objeto('liberado'), operacao: randomUUID(), slot: 1, nome: 'x' } }));
    expect([criar.code, originalCode(criar), restricao(criar)]).toEqual(['P2002', '23505', 'versao_anexos_slot_ativo']);
    const item = (await db.versao_anexos.findFirstOrThrow({ where: { versao_id: v, slot: 1 } })).id;
    const apagar = await capturar(() => db.versao_anexos.delete({ where: { id: item } }));
    expect([apagar.code, originalCode(apagar), apagar.meta?.modelName]).toEqual(['P2039', 'OM001', 'versao_anexos']);
    const atualizar = await capturar(() => db.anexo_objetos.update({ where: { id: o1 }, data: { bytes: 2 } }));
    expect([atualizar.code, originalCode(atualizar)]).toEqual(['P2039', 'OM007']);
  });

  it('40P01 chega como originalCode 40P01 com kind TransactionWriteConflict', async () => {
    // O deadlock depende de tempo; sob carga o cenário é repetido (até 3 vezes) até ocorrer.
    let perdedores: Forma[] = [];
    for (let tentativa = 0; tentativa < 3 && perdedores.length === 0; tentativa++) {
      const x = await E.objeto('quarentena');
      const y = await E.objeto('quarentena');
      const [lo, hi] = x < y ? [x, y] : [y, x];
      const up = (id: string) => `UPDATE anexo_objetos SET prazo_inspecao = prazo_inspecao + interval '1 hour' WHERE id = '${id}'::uuid`;
      const ta = db.$transaction(async (t) => { await t.$executeRawUnsafe(up(lo)); await pausa(600); await t.$executeRawUnsafe(up(hi)); }, TX).then(() => null, (e) => e as Forma);
      const tb = db.$transaction(async (t) => { await t.$executeRawUnsafe(up(hi)); await pausa(300); await t.$executeRawUnsafe(up(lo)); }, TX).then(() => null, (e) => e as Forma);
      perdedores = (await Promise.all([ta, tb])).filter((e): e is Forma => e !== null);
    }
    expect(perdedores).toHaveLength(1);
    const perdeu = um(perdedores);
    expect(originalCode(perdeu)).toBe('40P01');
    expect(perdeu.meta?.driverAdapterError?.cause?.kind).toBe('TransactionWriteConflict');
  });
});