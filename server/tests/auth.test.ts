import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/omnia_test';
  process.env.JWT_SECRET = 'test-only-secret-at-least-32-characters';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
});
vi.mock('../src/shared/database.js', () => ({ db: {
  usuario: { create: vi.fn(), findUnique: vi.fn() },
  sessao: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  $transaction: vi.fn(),
} }));
import { db } from '../src/shared/database.js';
import { createApp } from '../src/app.js';
import { requireAuth, requireRole } from '../src/modules/auth/auth.middleware.js';
import { errorHandler } from '../src/shared/errors.js';
import { renovar } from '../src/modules/auth/auth.service.js';

const user = { id: '37c8307d-387c-4da6-9c17-870f7e06308f', nome: 'Aluno Teste', email: 'aluno@example.test', perfil: 'aluno' as const, ativo: true, senhaHash: bcrypt.hashSync('senha-segura-123', 4), criadoEm: new Date(), atualizadoEm: new Date() };
const session = { id: 'db60ebcf-1b97-4c68-b420-a6799cf535cf', usuarioId: user.id, tokenHash: 'hash', expiraEm: new Date(Date.now() + 60_000), revogadaEm: null, criadoEm: new Date(), usuario: user };
const token = (extra = {}) => jwt.sign({ sid: session.id, ...extra }, process.env.JWT_SECRET!, { subject: user.id, issuer: 'omnia-api', audience: 'omnia-client', expiresIn: '15m' });

beforeEach(() => vi.resetAllMocks());
describe('Contrato HTTP e autenticação (banco simulado)', () => {
  it('recusa perfil privilegiado no cadastro público', async () => {
    for (const perfil of ['professor', 'psicologo', 'admin']) {
      const res = await request(createApp()).post('/api/auth/register').send({ nome: 'Teste', email: 'teste@example.test', senha: 'senha-segura-123', perfil });
      expect(res.status).toBe(400);
    }
    expect(db.usuario.create).not.toHaveBeenCalled();
  });
  it('cadastra aluno com e-mail normalizado e senha protegida', async () => {
    vi.mocked(db.usuario.create).mockResolvedValue(user);
    const res = await request(createApp()).post('/api/auth/register').send({ nome: 'Aluno Teste', email: 'ALUNO@example.test', senha: 'senha-segura-123' });
    expect(res.status).toBe(201);
    expect(res.body.data).not.toHaveProperty('senhaHash');
    const data = vi.mocked(db.usuario.create).mock.calls[0]![0].data;
    expect(data.email).toBe('aluno@example.test');
    expect(data.perfil).toBe('aluno');
    expect(await bcrypt.compare('senha-segura-123', data.senhaHash as string)).toBe(true);
  });
  it('não revela se o usuário existe ao falhar login', async () => {
    vi.mocked(db.usuario.findUnique).mockResolvedValueOnce(null).mockResolvedValueOnce(user);
    const app = createApp();
    const a = await request(app).post('/api/auth/login').send({ email: user.email, senha: 'incorreta' });
    const b = await request(app).post('/api/auth/login').send({ email: user.email, senha: 'incorreta' });
    expect(a.status).toBe(401);
    expect(b.body).toEqual(a.body);
  });
  it('login retorna tokens sem expor senha e armazena só hash do refresh', async () => {
    vi.mocked(db.usuario.findUnique).mockResolvedValue(user);
    vi.mocked(db.sessao.create).mockResolvedValue(session);
    vi.mocked(db.$transaction).mockImplementation(async (fn: any) => fn({ $queryRaw: vi.fn().mockResolvedValue([{ativo: true, senha_hash: user.senhaHash}]), sessao: db.sessao }));
    const res = await request(createApp()).post('/api/auth/login').send({ email: user.email, senha: 'senha-segura-123' });
    expect(res.status).toBe(200);
    expect(res.body.data.usuario).not.toHaveProperty('senhaHash');
    expect(res.body.data.refreshToken).toHaveLength(96);
    expect(vi.mocked(db.sessao.create).mock.calls[0]![0].data.tokenHash).not.toEqual(res.body.data.refreshToken);
  });
  it('recusa conta inativa no login', async () => {
    vi.mocked(db.usuario.findUnique).mockResolvedValue({ ...user, ativo: false });
    const res = await request(createApp()).post('/api/auth/login').send({ email: user.email, senha: 'senha-segura-123' });
    expect(res.status).toBe(401);
    expect(db.sessao.create).not.toHaveBeenCalled();
  });
  it('recusa ausência de token, token adulterado e expirado', async () => {
    const app = createApp();
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').auth('invalid', { type: 'bearer' })).status).toBe(401);
    expect((await request(app).get('/api/auth/me').auth(token({ iat: 1 }), { type: 'bearer' })).status).toBe(401);
  });
  it('retorna somente os dados do usuário da sessão', async () => {
    vi.mocked(db.sessao.findUnique).mockResolvedValue(session);
    const res = await request(createApp()).get('/api/auth/me').auth(token(), { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(user.id);
    expect(res.body.data).not.toHaveProperty('senhaHash');
  });
  it('recusa sessão revogada ou conta desativada', async () => {
    for (const value of [{ ...session, revogadaEm: new Date() }, { ...session, usuario: { ...user, ativo: false } }]) {
      vi.mocked(db.sessao.findUnique).mockResolvedValue(value);
      expect((await request(createApp()).get('/api/auth/me').auth(token(), { type: 'bearer' })).status).toBe(401);
    }
  });
  it('aplica autorização por perfil sem confiar em claims de papel', async () => {
    const app = express();
    app.get('/restrito', requireAuth, requireRole('psicologo'), (_req, res) => res.sendStatus(200));
    app.use(errorHandler);
    vi.mocked(db.sessao.findUnique).mockResolvedValue(session);
    expect((await request(app).get('/restrito').auth(token({ perfil: 'psicologo' }), { type: 'bearer' })).status).toBe(403);
    vi.mocked(db.sessao.findUnique).mockResolvedValue(Object.assign({}, session, { usuario: { ...user, perfil: 'psicologo' as const } }));
    expect((await request(app).get('/restrito').auth(token(), { type: 'bearer' })).status).toBe(200);
  });
  it('rejeita refresh já consumido durante concorrência', async () => {
    const tx = { $queryRaw: vi.fn().mockResolvedValue([{id: user.id}]), sessao: { findUnique: vi.fn().mockResolvedValue(session), updateMany: vi.fn().mockResolvedValue({ count: 0 }), create: vi.fn() } };
    vi.mocked(db.$transaction).mockImplementation(async (fn: any) => fn(tx));
    await expect(renovar('a'.repeat(96))).rejects.toMatchObject({ status: 401 });
    expect(tx.sessao.create).not.toHaveBeenCalled();
  });
  it('padroniza JSON inválido', async () => {
    const res = await request(createApp()).post('/api/auth/login').set('Content-Type', 'application/json').send('{');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_BODY');
  });
});

describe('Logs da API', () => {
  it('registra falhas inesperadas sem repassar o objeto de erro ou seus cabeçalhos', async () => {
    const { logger } = await import('../src/shared/logger.js');
    const logged = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const app = express();
    const failure = Object.assign(new Error('detalhe privado de teste'), {
      name: 'nome controlado pelo chamador', config: { headers: { authorization: 'marcador de teste' } },
    });
    app.get('/falha', (_req, _res, next) => next(failure));
    app.use(errorHandler);
    try {
      const res = await request(app).get('/falha');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
      expect(logged.mock.calls).toEqual([['Falha interna na requisição']]);
    } finally {
      logged.mockRestore();
    }
  });
});
