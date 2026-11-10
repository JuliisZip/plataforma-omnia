// Executar exclusivamente com um banco de teste migrado, conforme README.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';

const databaseName = new URL(process.env.DATABASE_URL!).pathname;
if (!databaseName.endsWith('_test')) throw new Error('Teste exige DATABASE_URL com banco terminado em _test.');
const email = `integration-${randomUUID()}@example.test`;
afterAll(async () => {
  await db.usuario.deleteMany({ where: { email } });
  await db.$disconnect();
});
it('persiste cadastro, bloqueia duplicidade e revoga tokens após rotação/logout', async () => {
  const app = createApp();
  const cadastro = { nome: 'Integração', email, senha: 'teste-seguro-1234' };
  expect((await request(app).post('/api/auth/register').send(cadastro)).status).toBe(201);
  expect((await request(app).post('/api/auth/register').send(cadastro)).status).toBe(409);
  expect(await db.usuario.findUnique({ where: { email } })).not.toBeNull();
  const login = await request(app).post('/api/auth/login').send({ email, senha: cadastro.senha });
  expect(login.status).toBe(200);
  const { token, refreshToken } = login.body.data;
  expect((await request(app).get('/api/auth/me').auth(token, { type: 'bearer' })).status).toBe(200);
  const rotated = await request(app).post('/api/auth/refresh').send({ refreshToken });
  expect(rotated.status).toBe(200);
  expect((await request(app).post('/api/auth/refresh').send({ refreshToken })).status).toBe(401);
  expect((await request(app).get('/api/auth/me').auth(token, { type: 'bearer' })).status).toBe(401);
  const next = rotated.body.data;
  expect((await request(app).post('/api/auth/logout').auth(next.token, { type: 'bearer' })).status).toBe(200);
  expect((await request(app).get('/api/auth/me').auth(next.token, { type: 'bearer' })).status).toBe(401);
  expect((await request(app).post('/api/auth/refresh').send({ refreshToken: next.refreshToken })).status).toBe(401);
}, 20_000);

it('protege cookie do navegador, origem, restauração e logout', async () => {
  const app = createApp();
  const agent = request.agent(app);
  const origin = process.env.CORS_ORIGIN!;
  const credentials = { email, senha: 'teste-seguro-1234' };
  expect((await agent.post('/api/auth/browser/login').send(credentials)).status).toBe(403);
  expect((await agent.post('/api/auth/browser/login').set('Origin', 'https://invalid.example').send(credentials)).status).toBe(403);
  const login = await agent.post('/api/auth/browser/login').set('Origin', origin).send(credentials);
  expect(login.status).toBe(200);
  expect(login.body.data).not.toHaveProperty('refreshToken');
  const cookies = login.headers['set-cookie'];
  expect(String(cookies)).toContain('HttpOnly');
  expect(String(cookies)).toContain('SameSite=Strict');
  const original = login.body.data.token;
  const refresh = await agent.post('/api/auth/browser/refresh').set('Origin', origin);
  expect(refresh.status).toBe(200);
  expect(refresh.body.data).not.toHaveProperty('refreshToken');
  expect((await request(app).get('/api/auth/me').auth(original, { type: 'bearer' })).status).toBe(401);
  expect((await agent.post('/api/auth/browser/logout').set('Origin', 'https://invalid.example')).status).toBe(403);
  expect((await agent.post('/api/auth/browser/logout').set('Origin', origin)).status).toBe(200);
  expect((await agent.post('/api/auth/browser/refresh').set('Origin', origin)).status).toBe(401);
  expect((await request(app).get('/api/auth/me').auth(refresh.body.data.token, { type: 'bearer' })).status).toBe(401);
}, 20_000);
