import { randomUUID } from 'node:crypto';
import express from 'express';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { errorHandler } from '../src/shared/errors.js';
import { restricaoDe, sqlstateDe } from '../src/shared/erros-banco.js';
import { Escola, truncarDesfeito, TX } from './anexos.fixture.js';

// A função única sqlstateDe/restricaoDe e o tratamento central contra erros reais do banco descartável: os caminhos do
// mapeamento da etapa 4A (SQL cru, $transaction interativa, $transaction em lote, API de modelos) e o pg direto.
vi.setConfig({ testTimeout: 90000 });
let E: Escola;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
beforeAll(async () => {
  E = await Escola.criar();
}, 60000);
afterAll(async () => {
  await pool.end();
  await E?.limpar();
  await db.$disconnect();
}, 60000);

const capturar = async (fn: () => Promise<unknown>): Promise<unknown> => {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  throw new Error('a operação não falhou');
};

// Cenário comum: item ativo numa versão em rascunho, objeto em quarentena e objeto bloqueado.
async function cenario() {
  const { a, v } = await E.atividade();
  const item = await E.anexar(v, await E.objeto('liberado'), 1);
  const quarentena = await E.objeto('quarentena');
  const bloqueado = await E.objeto('bloqueado');
  const comQuarentena = await E.atividade();
  await E.anexar(comQuarentena.v, await E.objeto('quarentena'), 1);
  const imagem = await E.atividade();
  await E.anexar(imagem.v, await E.objeto('liberado', 'image/png'), 1);
  return {
    a, v, item, quarentena, bloqueado,
    sql: {
      OM001: `DELETE FROM versao_anexos WHERE id = '${item}'`,
      OM003: `UPDATE versao_anexos SET nome = 'outro' WHERE id = '${item}'`,
      OM006: `DELETE FROM anexo_objetos WHERE id = '${quarentena}'`,
      OM007: `UPDATE anexo_objetos SET bytes = 2 WHERE id = '${quarentena}'`,
      OM008: `UPDATE anexo_objetos SET estado = 'liberado', motivo = NULL WHERE id = '${bloqueado}'`,
      OM009: `UPDATE atividade_versoes SET status = 'em_analise', enviada_em = now() WHERE id = '${comQuarentena.v}'`,
      OM010: `UPDATE atividade_versoes SET status = 'em_analise', enviada_em = now() WHERE id = '${imagem.v}'`,
      OM013: `SELECT anexo_travar_lote(array(SELECT gen_random_uuid() FROM generate_series(1, 101)))`,
      '23505': `INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, slot, nome) VALUES ('${E.id}', '${v}', '${quarentena}', gen_random_uuid(), 1, 'x')`,
      '23514': `INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, slot, nome) VALUES ('${E.id}', '${v}', '${quarentena}', gen_random_uuid(), 6, 'x')`,
    } as Record<string, string>,
  };
}

describe('extrator de SQLSTATE nos quatro caminhos do Prisma e no pg direto', () => {
  it('devolve o SQLSTATE próprio de cada regra por $executeRaw, $queryRaw, $transaction interativa, $transaction em lote e pg', async () => {
    const c = await cenario();
    for (const [esperado, sql] of Object.entries(c.sql)) {
      const select = sql.startsWith('SELECT');
      const raw = await capturar(() => (select ? db.$queryRawUnsafe(sql) : db.$executeRawUnsafe(sql)));
      const interativa = await capturar(() => db.$transaction(async (tx) => (select ? tx.$queryRawUnsafe(sql) : tx.$executeRawUnsafe(sql)), TX));
      const lote = await capturar(() => db.$transaction([select ? db.$queryRawUnsafe(sql) : db.$executeRawUnsafe(sql)]));
      const direto = await capturar(async () => {
        const cliente = await pool.connect();
        try {
          await cliente.query('BEGIN');
          await cliente.query(sql);
        } finally {
          await cliente.query('ROLLBACK').catch(() => undefined);
          cliente.release();
        }
      });
      for (const [caminho, erro] of Object.entries({ raw, interativa, lote, direto })) expect(sqlstateDe(erro), `${esperado} por ${caminho}`).toBe(esperado);
    }
  });

  it('TRUNCATE recusado: OM012 e 0A000 chegam pela transação interativa', async () => {
    expect(await truncarDesfeito('TRUNCATE anexo_proveniencias')).toBe('OM012');
    expect(await truncarDesfeito('TRUNCATE anexo_objetos')).toBe('0A000');
  });

  it('nome da restrição em 23505: cause.constraint.index no Prisma e constraint no pg, nos quatro caminhos', async () => {
    const { v, quarentena } = await cenario();
    const slot = (op: string, o: string, s: number) =>
      `INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, slot, nome) VALUES ('${E.id}', '${v}', '${o}', '${op}', ${s}, 'x')`;
    const op = randomUUID();
    const objetoAtivo = await E.objeto('liberado');
    await db.$executeRawUnsafe(slot(op, objetoAtivo, 2));
    const casos: [string, string][] = [
      ['versao_anexos_slot_ativo', slot(randomUUID(), quarentena, 1)],
      ['versao_anexos_objeto_ativo', slot(randomUUID(), objetoAtivo, 3)],
      ['versao_anexos_operacao_key', slot(op, quarentena, 4)],
    ];
    for (const [restricao, sql] of casos) {
      const raw = await capturar(() => db.$executeRawUnsafe(sql));
      const interativa = await capturar(() => db.$transaction(async (tx) => tx.$executeRawUnsafe(sql), TX));
      const lote = await capturar(() => db.$transaction([db.$executeRawUnsafe(sql)]));
      const direto = await capturar(() => pool.query(sql));
      for (const erro of [raw, interativa, lote, direto]) {
        expect(sqlstateDe(erro)).toBe('23505');
        expect(restricaoDe(erro)).toBe(restricao);
      }
    }
    // API de modelos: a violação de unicidade chega como P2002 com a mesma restrição
    const modelo = await capturar(() => db.versao_anexos.create({ data: { instituicao_id: E.id, versao_id: v, objeto_id: quarentena, operacao: randomUUID(), slot: 1, nome: 'x' } }));
    expect([sqlstateDe(modelo), restricaoDe(modelo)]).toEqual(['23505', 'versao_anexos_slot_ativo']);
  });

  it('API de modelos: as regras OM chegam com o SQLSTATE próprio', async () => {
    const { item, quarentena } = await cenario();
    expect(sqlstateDe(await capturar(() => db.versao_anexos.delete({ where: { id: item } })))).toBe('OM001');
    expect(sqlstateDe(await capturar(() => db.versao_anexos.update({ where: { id: item }, data: { nome: 'outro' } })))).toBe('OM003');
    expect(sqlstateDe(await capturar(() => db.anexo_objetos.update({ where: { id: quarentena }, data: { bytes: 2 } })))).toBe('OM007');
    expect(sqlstateDe(await capturar(() => db.anexo_objetos.delete({ where: { id: quarentena } })))).toBe('OM006');
  });
});

describe('tratamento central com erros reais do banco', () => {
  const app = express();
  const casos = new Map<string, () => Promise<unknown>>();
  app.get('/erro/:caso', async (req, res) => {
    await casos.get(String(req.params.caso))!();
    res.json({ ok: true });
  });
  app.use(errorHandler);

  it('traduz cada regra para o status e o código da API, sem SQLSTATE, tabela nem restrição na resposta', async () => {
    const c = await cenario();
    const esperado: Record<string, [number, string]> = {
      OM001: [409, 'ANEXO_HISTORICO'],
      OM003: [409, 'ANEXO_IMUTAVEL'],
      OM006: [409, 'OBJETO_HISTORICO'],
      OM007: [409, 'OBJETO_IMUTAVEL'],
      OM008: [409, 'TRANSICAO_INVALIDA'],
      OM009: [409, 'ANEXO_PENDENTE'],
      OM010: [422, 'TEXTO_ALTERNATIVO_OBRIGATORIO'],
      OM013: [500, 'INTERNAL_ERROR'],
      '23505': [409, 'LIMITE_ANEXOS'],
    };
    const alerta = vi.spyOn((await import('../src/shared/logger.js')).logger, 'error').mockImplementation(() => undefined);
    for (const [sqlstate, [status, code]] of Object.entries(esperado)) {
      const sql = c.sql[sqlstate]!;
      casos.set(sqlstate, () => (sql.startsWith('SELECT') ? db.$queryRawUnsafe(sql) : db.$executeRawUnsafe(sql)));
      const r = await request(app).get('/erro/' + sqlstate);
      expect([r.status, r.body.code], sqlstate).toEqual([status, code]);
      expect(JSON.stringify(r.body), sqlstate).not.toMatch(/OM0\d|P20\d\d|versao_anexos|anexo_objetos|atividade_versoes|constraint|SQLSTATE/i);
    }
    // OM013 é defeito do serviço: gera alerta no log, que não chega ao cliente
    expect(alerta.mock.calls.some((c) => (c[0] as { sqlstate?: string })?.sqlstate === 'OM013')).toBe(true);
    alerta.mockRestore();
  });

  it('versaoAtual só chega no corpo quando o serviço lança o erro de domínio; OM002 do banco sozinho não a conhece', async () => {
    const { a, v } = await E.atividade();
    await E.novaVersao(a); // v vira rascunho substituído
    const objeto = await E.objeto('liberado');
    casos.set('om002', () => E.anexar(v, objeto, 2));
    const r = await request(app).get('/erro/om002');
    expect([r.status, r.body.code]).toEqual([409, 'VERSAO_DESATUALIZADA']);
    expect(r.body).not.toHaveProperty('versaoAtual');
  });
});
