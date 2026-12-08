import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { z } from '../src/shared/validation.js';
import { configuracaoAnexos, ErroDeConfiguracaoDeAnexos, substituirConfiguracaoParaTeste } from '../src/shared/anexos-config.js';
import { errorHandler } from '../src/shared/errors.js';
import { logger } from '../src/shared/logger.js';

// Uma configuração de anexos inválida no servidor não pode entregar ao cliente o NOME da variável de ambiente (antes: 400 VALIDATION_ERROR
// com `details.fieldErrors.ANEXOS_RAIZ_PRIVADA). É falha do servidor, não do usuário: 500 genérico, e o nome vai só para o log.
const ORIGINAL = { ...process.env };
beforeEach(() => substituirConfiguracaoParaTeste(undefined));
afterEach(() => {
  process.env = { ...ORIGINAL };
  substituirConfiguracaoParaTeste(undefined);
  vi.restoreAllMocks();
});

// Rota mínima que usa a configuração como as rotas de anexos (anexos.service.ts faz configuracaoAnexos() no envio).
function appDeTeste() {
  const app = express();
  app.post('/anexos', (_req, res) => {
    configuracaoAnexos();
    res.sendStatus(204);
  });
  app.use(errorHandler);
  return app;
}
const emProducaoSemRaiz = () => {
  process.env.NODE_ENV = 'production';
  delete process.env.ANEXOS_RAIZ_PRIVADA;
};

describe('configuração de anexos inválida na resposta da API', () => {
  it('produção sem ANEXOS_RAIZ_PRIVADA: 500 genérico, sem nome de variável, sem details', async () => {
    emProducaoSemRaiz();
    const aviso = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const r = await request(appDeTeste()).post('/anexos');
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
    expect(r.text).not.toMatch(/ANEXOS_|RAIZ|VALIDATION_ERROR|details|fieldErrors/);
    // O nome da variável existe para o operador: vai ao log, que não é a resposta.
    expect(aviso).toHaveBeenCalledWith({ variaveis: ['ANEXOS_RAIZ_PRIVADA'] }, expect.stringContaining('anexos inválida'));
  });

  it('valor inválido de outra variável: mesma resposta genérica, e o valor nunca aparece', async () => {
    process.env.NODE_ENV = 'test';
    process.env.ANEXOS_BYTES_MAX_ARQUIVO = '999999999999';
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const r = await request(appDeTeste()).post('/anexos');
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
    expect(r.text).not.toMatch(/ANEXOS_|999999999999/);
  });

  it('o erro carrega só nomes (para log e worker), nunca valores nem a mensagem do Zod', () => {
    process.env.NODE_ENV = 'test';
    process.env.ANEXOS_ITENS_MAX_VERSAO = '999';
    process.env.ANEXOS_TENTATIVAS_INSPECAO = 'muito-secreto';
    let erro: unknown;
    try {
      configuracaoAnexos();
    } catch (e) {
      erro = e;
    }
    expect(erro).toBeInstanceOf(ErroDeConfiguracaoDeAnexos);
    expect(erro).not.toBeInstanceOf(z.ZodError);
    expect((erro as ErroDeConfiguracaoDeAnexos).variaveis).toEqual(['ANEXOS_ITENS_MAX_VERSAO', 'ANEXOS_TENTATIVAS_INSPECAO']);
    expect((erro as Error).message).toContain('ANEXOS_ITENS_MAX_VERSAO');
    expect((erro as Error).message).not.toMatch(/999|muito-secreto/);
  });

  it('configuração válida segue funcionando (sem raiz fora de produção) e uma falha não fica em cache', async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.ANEXOS_RAIZ_PRIVADA;
    expect((await request(appDeTeste()).post('/anexos')).status).toBe(204);
    substituirConfiguracaoParaTeste(undefined);
    emProducaoSemRaiz();
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    expect((await request(appDeTeste()).post('/anexos')).status).toBe(500);
    process.env.NODE_ENV = 'test';
    expect((await request(appDeTeste()).post('/anexos')).status).toBe(204);
  });

  it('erro de validação de entrada do usuário continua 400 com details (comportamento preservado)', async () => {
    const app = express();
    app.post('/x', () => {
      z.object({ nome: z.string() }).parse({});
    });
    app.use(errorHandler);
    const r = await request(app).post('/x');
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('VALIDATION_ERROR');
    expect(r.body.details).toBeDefined();
  });
});
