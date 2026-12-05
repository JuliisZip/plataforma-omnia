// Executar exclusivamente com um banco de teste migrado, conforme README.
import 'dotenv/config';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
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

const portaLivre = () =>
  new Promise<number>((ok, falha) => {
    const s = createServer();
    s.once('error', falha);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => ok(port));
    });
  });

// Arranque como no README: a configuração vem apenas do .env do diretório de trabalho.
// O ambiente do processo não traz DATABASE_URL, JWT_SECRET, CORS_ORIGIN, PORT nem NODE_ENV.
it('inicia apenas com o .env do diretório de trabalho e consulta o banco configurado nele', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'omnia-arranque-'));
  const porta = await portaLivre();
  writeFileSync(
    join(pasta, '.env'),
    [
      'NODE_ENV=test',
      `PORT=${porta}`,
      `DATABASE_URL=${process.env.DATABASE_URL}`,
      `JWT_SECRET=${randomUUID()}${randomUUID()}`,
      'CORS_ORIGIN=http://localhost:5173',
      '',
    ].join('\n'),
  );
  // PGHOST/PGPORT apontam para uma porta fechada: se o cliente ignorar o .env e usar os
  // padrões do driver, a consulta falha aqui em vez de alcançar outro PostgreSQL local.
  const ambiente = {
    PATH: process.env.PATH ?? '',
    SystemRoot: process.env.SystemRoot ?? '',
    TEMP: tmpdir(),
    TMP: tmpdir(),
    PGHOST: '127.0.0.1',
    PGPORT: '1',
  };
  const tsx = pathToFileURL(resolve('node_modules/tsx/dist/esm/index.mjs')).href;
  const filho = spawn(process.execPath, ['--import', tsx, resolve('src/main.ts')], {
    cwd: pasta,
    env: ambiente,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise<void>((ok, falha) => {
      const prazo = setTimeout(() => falha(new Error('A API não iniciou em 30 s')), 30_000);
      filho.stdout.on('data', (d: Buffer) => {
        if (d.toString().includes('Omnia API iniciada')) {
          clearTimeout(prazo);
          ok();
        }
      });
      filho.once('exit', (codigo) => {
        clearTimeout(prazo);
        falha(new Error(`A API encerrou durante o arranque (código ${codigo})`));
      });
    });
    const resposta = await fetch(`http://127.0.0.1:${porta}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: `arranque-${randomUUID()}@example.test`, senha: 'senha-inexistente-1' }),
    });
    // 401 exige consultar o usuário no banco do .env; sem a configuração correta a API responde 500.
    expect(resposta.status).toBe(401);
  } finally {
    if (filho.exitCode === null && filho.signalCode === null) {
      const encerrado = new Promise((ok) => filho.once('exit', ok));
      filho.kill();
      await encerrado;
    }
    rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}, 45_000);
