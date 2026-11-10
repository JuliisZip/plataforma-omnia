import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { turmasRouter } from './modules/turmas/turmas.routes.js';
import { errorHandler } from './shared/errors.js';
import { logger } from './shared/logger.js';

// Monta a aplicação sem abrir uma porta, permitindo testá-la com Supertest.
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Cabeçalhos de proteção e origem permitida ao frontend no navegador.
  // CORS não substitui a autenticação das rotas.
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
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
  app.use('/api/auth', authRouter);
  app.use('/api/turmas', turmasRouter);
  app.use((_req, res) => res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Rota não encontrada.' }));
  // Deve ficar depois das rotas para padronizar as falhas encaminhadas por elas.
  app.use(errorHandler);
  return app;
}
