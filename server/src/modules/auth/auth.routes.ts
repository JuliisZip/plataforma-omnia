import { db } from '../../shared/database.js';
import { confirmado } from '../instituicoes/contexto.js';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from '../../shared/validation.js';
import * as service from './auth.service.js';
import * as publico from './publico.service.js';
import { requireAuth } from './auth.middleware.js';
import { env } from '../../config.js';
import { AppError } from '../../shared/errors.js';

// A borda HTTP normaliza entradas e rejeita campos desconhecidos com strict().
// O limite em bytes da senha evita truncamento silencioso pelo bcrypt no cadastro.
const email = z.string().trim().toLowerCase().email().max(320);
const senha = z
  .string()
  .min(12)
  .refine((s) => Buffer.byteLength(s, 'utf8') <= 72, 'Máximo de 72 bytes');
const cadastro = z
  .object({ nome: z.string().trim().min(2).max(160), email, senha, perfil: z.literal('aluno').optional() })
  .strict();
const credenciais = z.object({ email, senha: z.string().min(1).max(72) }).strict();
const refresh = z.object({ refreshToken: z.string().regex(/^[a-f0-9]{96}$/) }).strict();
export const authRouter = Router();
// Limite compartilhado por IP entre cadastro, login e refresh, por processo.
// Em múltiplas instâncias, será necessário um armazenamento compartilhado.
const limiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.AUTH_LIMITE_TENTATIVAS,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    code: 'RATE_LIMITED',
    message: 'Muitas tentativas. Tente novamente mais tarde.',
  },
});
// As rotas cuidam de entrada/saída; as regras e a persistência ficam no serviço.
// Express 5 encaminha rejeições dos handlers async ao middleware de erros.
authRouter.post('/register', limiter, async (req, res) => {
  res.status(201).json({ success: true, data: await service.cadastrar(cadastro.parse(req.body)) });
});
authRouter.post('/solicitacoes-acesso', limiter, async (req, res) => {
  const input = z.object({nome: z.string().trim().min(2).max(160), email, senha, perfil: z.enum(['professor','psicologo']), instituicao: z.string().trim().min(1).max(160)}).strict().parse(req.body);
  await publico.solicitarAcesso(input);
  res.status(201).json({success: true, data: null});
});
authRouter.post('/forgot-password', limiter, async (req, res) => {
  const input = z.object({email}).strict().parse(req.body);
  await publico.solicitarRecuperacao(input.email);
  res.status(202).json({success: true, data: null});
});
authRouter.post('/reset-password', limiter, async (req, res) => {
  const input = z.object({token: z.string().regex(/^[a-f0-9]{64}$/), senha}).strict().parse(req.body);
  await publico.redefinirSenha(input.token, input.senha);
  res.status(204).end();
});
authRouter.post('/login', limiter, async (req, res) => {
  const input = credenciais.parse(req.body);
  res.json({ success: true, data: await service.login(input.email, input.senha) });
});
authRouter.post('/refresh', limiter, async (req, res) => {
  res.json({ success: true, data: await service.renovar(refresh.parse(req.body).refreshToken) });
});
authRouter.get('/instituicoes', requireAuth, async (_req, res) => {
  const u = res.locals.auth.usuario;
  const rows = await db.vinculos_institucionais.findMany({
    where: { usuario_id: u.id, papel: u.perfil, instituicoes: { ativa: true }, ...confirmado() },
    select: { instituicoes: { select: { id: true, nome: true } } },
    orderBy: { instituicoes: { nome: 'asc' } },
  });
  res.json({ success: true, data: rows.map((r) => r.instituicoes) });
});
authRouter.get('/me', requireAuth, (_req, res) => res.json({ success: true, data: res.locals.auth.usuario }));
authRouter.post('/logout', requireAuth, async (_req, res) => {
  await service.logout(res.locals.auth.sessaoId);
  res.json({ success: true, data: null, message: 'Sessão encerrada.' });
});

// Refresh em cookie HttpOnly: não é exposto ao JavaScript do navegador.
const cookieName = 'omnia_refresh';
const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/api/auth/browser',
};
const browser = Router();
browser.use((req, _res, next) => {
  if (req.get('origin') !== new URL(env.CORS_ORIGIN).origin)
    throw new AppError(403, 'FORBIDDEN', 'Origem não permitida.');
  next();
});
function readRefresh(cookie: string | undefined) {
  return cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
}
browser.post('/login', limiter, async (req, res) => {
  const input = credenciais.parse(req.body);
  const result = await service.login(input.email, input.senha);
  const old = readRefresh(req.headers.cookie);
  if (old) await service.logoutRefresh(old);
  res.cookie(cookieName, result.refreshToken, { ...cookieOptions, maxAge: 7 * 86400_000 });
  res.json({
    success: true,
    data: { token: result.token, usuario: result.usuario, expiresIn: result.expiresIn },
  });
});
const refreshLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.AUTH_LIMITE_RENOVACOES,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Muitas renovações. Aguarde e tente novamente.' },
});
browser.post('/refresh', refreshLimiter, async (req, res) => {
  const value = readRefresh(req.headers.cookie);
  if (!value) throw new AppError(401, 'UNAUTHENTICATED', 'Sessão ausente.');
  const result = await service.renovar(value);
  res.cookie(cookieName, result.refreshToken, { ...cookieOptions, maxAge: 7 * 86400_000 });
  res.json({ success: true, data: { token: result.token, expiresIn: result.expiresIn } });
});
browser.post('/logout', async (req, res) => {
  const value = readRefresh(req.headers.cookie);
  if (value) await service.logoutRefresh(value);
  res.clearCookie(cookieName, cookieOptions);
  res.json({ success: true, data: null });
});
authRouter.use('/browser', browser);
