import type { RequestHandler } from 'express';
import type { Perfil } from '@prisma/client';
import { autenticar } from './auth.service.js';
import { AppError } from '../../shared/errors.js';

// Tipagem dos dados autenticados compartilhados entre os handlers da requisição.
declare global {
  namespace Express {
    interface Locals { auth: Awaited<ReturnType<typeof autenticar>> }
  }
}
// Deve vir antes dos handlers protegidos: extrai o Bearer token e valida a sessão.
export const requireAuth: RequestHandler = async (req, res, next) => {
  const match = /^Bearer ([^\s]+)$/.exec(req.headers.authorization ?? '');
  if (!match?.[1]) throw new AppError(401, 'UNAUTHENTICATED', 'Autenticação necessária.');
  res.locals.auth = await autenticar(match[1]);
  next();
};
// Usar depois de requireAuth. Perfil não substitui a futura verificação
// de propriedade do recurso (por exemplo, se a turma pertence ao professor).
export const requireRole = (...perfis: Perfil[]): RequestHandler => (_req, res, next) => {
  if (!res.locals.auth) throw new AppError(401, 'UNAUTHENTICATED', 'Autenticação necessária.');
  if (!perfis.includes(res.locals.auth.usuario.perfil)) throw new AppError(403, 'FORBIDDEN', 'Perfil sem permissão.');
  next();
};
