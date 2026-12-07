import { bibliotecaRouter } from './modules/biblioteca/biblioteca.routes.js';
import { gestaoRouter } from './modules/instituicoes/gestao.routes.js';
import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { turmasRouter } from './modules/turmas/turmas.routes.js';
import { atividadesRouter, curadoriaRouter } from './modules/atividades/atividades.routes.js';
import { aplicacoesRouter, alunoRouter } from './modules/aplicacoes/aplicacoes.routes.js';
import { notificacoesRouter } from './modules/notificacoes/notificacoes.routes.js';
import { favoritosRouter } from './modules/favoritos/favoritos.routes.js';
import { minhasAplicacoesRouter, versoesAnexosRouter } from './modules/anexos/anexos.routes.js';
import { montarCliente } from './shared/cliente-estatico.js';
import { errorHandler } from './shared/errors.js';
import { logger } from './shared/logger.js';

// Monta a aplicação sem abrir uma porta, permitindo testá-la com Supertest.
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Só com TRUST_PROXY definida (hospedagem atrás de proxy reverso): sem ela, X-Forwarded-For é ignorado.
  if (env.TRUST_PROXY !== undefined) app.set('trust proxy', env.TRUST_PROXY);
  // Cabeçalhos de proteção e origem permitida ao frontend no navegador.
  // CORS não substitui a autenticação das rotas.
  app.use(helmet());
  // Retry-After precisa ser legível pelo navegador (503 CONFLITO_TEMPORARIO), por isso é exposto no CORS.
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true, exposedHeaders: ['Retry-After'] }));
  // Identifica a requisição nos logs sem registrar credenciais ou o body.
  app.use((_req, res, next) => {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Cache-Control', 'no-store');
    res.on('finish', () => logger.info({ requestId, status: res.statusCode }, 'HTTP'));
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  // Indica que o processo responde; não faz uma consulta ao banco a cada chamada.
  app.get('/api/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }));
  app.use('/api/biblioteca', bibliotecaRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/gestao', gestaoRouter);
  app.use('/api/turmas', turmasRouter);
  app.use('/api/atividades', atividadesRouter);
  app.use('/api/curadoria', curadoriaRouter);
  app.use('/api/aplicacoes', aplicacoesRouter);
  app.use('/api/aluno', alunoRouter);
  app.use('/api/notificacoes', notificacoesRouter);
  app.use('/api/favoritos', favoritosRouter);
  app.use('/api/versoes', versoesAnexosRouter);
  app.use('/api/minhas-aplicacoes', minhasAplicacoesRouter);
  // Só com CLIENTE_DIST (demonstração em nuvem): entrega o build do cliente depois de todas as rotas da API.
  if (env.CLIENTE_DIST) montarCliente(app, env.CLIENTE_DIST);
  app.use((_req, res) =>
    res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Rota não encontrada.' }),
  );
  // Deve ficar depois das rotas para padronizar as falhas encaminhadas por elas.
  app.use(errorHandler);
  return app;
}
