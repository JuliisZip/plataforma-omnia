import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { errorHandler } from '../src/shared/errors.js';
import { sqlstateDe } from '../src/shared/erros-banco.js';
import { comRepeticaoEm40P01 } from '../src/shared/repeticao.js';
import { logger } from '../src/shared/logger.js';
import { Escola, pausa, TX } from './anexos.fixture.js';

// Deadlock real no banco descartável (mesmo padrão dos testes da etapa 4A): duas transações disputam duas linhas em
// ordem inversa; a que espera primeiro (deadlock_timeout de 1 s) é a vítima. O cenário depende de tempo; sob carga ele é
// repetido (até 3 vezes) até ocorrer um deadlock.
vi.setConfig({ testTimeout: 90000 });
let E: Escola;
beforeAll(async () => {
  E = await Escola.criar();
}, 60000);
afterAll(async () => {
  await E?.limpar();
  await db.$disconnect();
}, 60000);

const prorrogar = (id: string) => `UPDATE anexo_objetos SET prazo_inspecao = prazo_inspecao + interval '1 hour' WHERE id = '${id}'::uuid`;

describe('comRepeticaoEm40P01 com deadlock real', () => {
  it('operação segura: a vítima do deadlock repete a transação inteira uma vez e conclui; a outra não é afetada', async () => {
    let resultado: { tentativas: number; outra: string } | null = null;
    for (let rodada = 0; rodada < 3 && !resultado; rodada++) {
      const x = await E.objeto('quarentena');
      const y = await E.objeto('quarentena');
      const [lo, hi] = x < y ? [x, y] : [y, x];
      let tentativas = 0;
      const outra = db
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(prorrogar(lo));
          await pausa(600);
          await tx.$executeRawUnsafe(prorrogar(hi));
        }, TX)
        .then(() => 'OK', (e) => String(sqlstateDe(e)));
      const segura = comRepeticaoEm40P01({ operacao: 'teste.disputa', segura: true }, () =>
        db.$transaction(async (tx) => {
          tentativas += 1; // a transação inteira roda de novo, com novas leituras e travas
          await tx.$executeRawUnsafe(prorrogar(hi));
          await pausa(300);
          await tx.$executeRawUnsafe(prorrogar(lo));
        }, TX),
      );
      await segura;
      const r = { tentativas, outra: await outra };
      if (r.tentativas === 2) resultado = r;
    }
    expect(resultado).toEqual({ tentativas: 2, outra: 'OK' });
  });

  it('operação não declarada segura: o 40P01 sobe e o tratamento central responde 503 CONFLITO_TEMPORARIO com Retry-After', async () => {
    const app = express();
    let rodada = 0;
    app.get('/disputa', async (_req, res) => {
      const x = await E.objeto('quarentena');
      const y = await E.objeto('quarentena');
      const [lo, hi] = x < y ? [x, y] : [y, x];
      rodada += 1;
      const outra = db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(prorrogar(lo));
        await pausa(600);
        await tx.$executeRawUnsafe(prorrogar(hi));
      }, TX).catch(() => undefined);
      try {
        await comRepeticaoEm40P01({ operacao: 'teste.nao-segura', segura: false }, () =>
          db.$transaction(async (tx) => {
            await tx.$executeRawUnsafe(prorrogar(hi));
            await pausa(300);
            await tx.$executeRawUnsafe(prorrogar(lo));
          }, TX),
        );
      } finally {
        await outra;
      }
      res.json({ ok: true });
    });
    app.use(errorHandler);
    const aviso = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    let r = await request(app).get('/disputa');
    for (let i = 0; i < 2 && r.status === 200; i++) r = await request(app).get('/disputa');
    aviso.mockRestore();
    expect(rodada).toBeGreaterThan(0);
    expect([r.status, r.body.code]).toEqual([503, 'CONFLITO_TEMPORARIO']);
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    expect(JSON.stringify(r.body)).not.toMatch(/40P01|deadlock|anexo_objetos/i);
  });

  it('sem deadlock, a operação segura executa uma única vez', async () => {
    let tentativas = 0;
    await comRepeticaoEm40P01({ operacao: 'teste.sem-conflito', segura: true }, () =>
      db.$transaction(async (tx) => {
        tentativas += 1;
        await tx.$queryRaw`SELECT 1`;
      }, TX),
    );
    expect(tentativas).toBe(1);
  });
});
