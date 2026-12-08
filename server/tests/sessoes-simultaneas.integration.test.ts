// Executar exclusivamente com um banco de teste migrado, conforme README.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';

// Demonstração pública: vários professores podem usar a MESMA conta ao mesmo tempo, cada um em seu navegador. Estes testes documentam, contra a
// API e o banco reais, o que acontece. Cada login cria uma sessão independente (auth.service.ts); o logout encerra só a sessão de quem saiu.
// O limite de tentativas por IP (20 em 15 min, compartilhado por todos os logins) é elevado só aqui, porque os casos fazem 20 ou mais logins.
vi.hoisted(() => {
  process.env.AUTH_LIMITE_TENTATIVAS = '300';
  process.env.AUTH_LIMITE_RENOVACOES = '300';
});
const { createApp } = await import('../src/app.js');
const { db } = await import('../src/shared/database.js');

if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test')) throw new Error('Teste exige DATABASE_URL com banco terminado em _test.');
const app = createApp();
const origin = process.env.CORS_ORIGIN!;
const email = `sessoes-${randomUUID()}@example.test`;
const senha = 'teste-seguro-1234';
let usuarioId: string;
beforeAll(async () => {
  usuarioId = (await db.usuario.create({ data: { nome: 'Conta compartilhada', email, perfil: 'professor', senhaHash: await bcrypt.hash(senha, 4) }, select: { id: true } })).id;
});
afterAll(async () => {
  await db.usuario.deleteMany({ where: { email } });
  await db.$disconnect();
});

// Cada agente tem o seu próprio "frasco" de cookies: um navegador. `cookie` guarda o último omnia_refresh recebido (cada renovação o troca).
const navegador = () => Object.assign(request.agent(app), { cookie: '' });
type Navegador = ReturnType<typeof navegador>;
const guardarCookie = (agente: Navegador, setCookie: string[] | string | undefined) => {
  const c = [setCookie ?? []].flat().find((x) => x.startsWith('omnia_refresh='));
  if (c) agente.cookie = c.split(';')[0]!;
};
const entrar = async (agente: Navegador) => {
  const r = await agente.post('/api/auth/browser/login').set('Origin', origin).send({ email, senha });
  expect(r.status).toBe(200);
  guardarCookie(agente, r.headers['set-cookie']);
  return r.body.data.token as string;
};
const renovar = async (agente: Navegador) => {
  const r = await agente.post('/api/auth/browser/refresh').set('Origin', origin);
  guardarCookie(agente, r.headers['set-cookie']);
  return { status: r.status, token: r.body?.data?.token as string | undefined };
};
const sair = (agente: Navegador) => agente.post('/api/auth/browser/logout').set('Origin', origin);
const eu = async (token: string) => (await request(app).get('/api/auth/me').auth(token, { type: 'bearer' })).status;
const sessoesAtivas = () => db.sessao.count({ where: { usuarioId, revogadaEm: null, expiraEm: { gt: new Date() } } });
const revogarTudo = () => db.sessao.updateMany({ where: { usuarioId, revogadaEm: null }, data: { revogadaEm: new Date() } });

describe('a mesma conta em vários navegadores ao mesmo tempo', () => {
  it('dois navegadores: ambos entram, ambos recarregam (renovam) sem derrubar o outro, e o logout de um não encerra o outro', async () => {
    await revogarTudo();
    const a = navegador();
    const b = navegador();
    let tokenA = await entrar(a);
    let tokenB = await entrar(b);
    expect(tokenA).not.toBe(tokenB);
    expect(await sessoesAtivas()).toBe(2); // uma sessão por navegador
    expect(await eu(tokenA)).toBe(200);
    expect(await eu(tokenB)).toBe(200);

    // Recargas alternadas (cada recarga de página renova pelo cookie): uma não derruba a outra.
    for (let i = 0; i < 3; i++) {
      const anteriorA = tokenA;
      const ra = await renovar(a);
      expect(ra.status).toBe(200);
      tokenA = ra.token!;
      expect(await eu(tokenA)).toBe(200);
      expect(await eu(tokenB)).toBe(200); // o outro navegador não foi afetado
      expect(await eu(anteriorA)).toBe(401); // a renovação gira a sessão: o token de acesso ANTERIOR do mesmo navegador deixa de valer

      const anteriorB = tokenB;
      const rb = await renovar(b);
      expect(rb.status).toBe(200);
      tokenB = rb.token!;
      expect(await eu(tokenB)).toBe(200);
      expect(await eu(tokenA)).toBe(200); // e vice-versa
      expect(await eu(anteriorB)).toBe(401);
    }
    expect(await sessoesAtivas()).toBe(2);

    // O navegador A sai: só a sessão de A termina (token de acesso e renovação). Guarda o cookie para tentar reaproveitá-lo.
    const cookieDeA = a.cookie;
    expect(cookieDeA).toContain('omnia_refresh=');
    expect((await sair(a)).status).toBe(200);
    expect(await eu(tokenA)).toBe(401);
    expect((await renovar(a)).status).toBe(401);
    expect((await request(app).post('/api/auth/browser/refresh').set('Origin', origin).set('Cookie', cookieDeA)).status).toBe(401);
    expect(await sessoesAtivas()).toBe(1);

    // O navegador B segue logado, recarrega normalmente e depois sai.
    expect(await eu(tokenB)).toBe(200);
    const rb = await renovar(b);
    expect(rb.status).toBe(200);
    expect(await eu(rb.token!)).toBe(200);
    expect((await sair(b)).status).toBe(200);
    expect(await eu(rb.token!)).toBe(401);
    expect(await sessoesAtivas()).toBe(0);
  }, 60_000);

  it('logout pela API (Bearer) de um navegador também não encerra o outro', async () => {
    await revogarTudo();
    const a = navegador();
    const b = navegador();
    const tokenA = await entrar(a);
    const tokenB = await entrar(b);
    expect((await request(app).post('/api/auth/logout').auth(tokenA, { type: 'bearer' })).status).toBe(200);
    expect(await eu(tokenA)).toBe(401);
    expect(await eu(tokenB)).toBe(200);
    expect((await renovar(b)).status).toBe(200);
    expect(await sessoesAtivas()).toBe(1);
  }, 60_000);

  it('dez navegadores ao mesmo tempo com a mesma conta: dez sessões independentes, todas válidas e todas renováveis', async () => {
    await revogarTudo();
    const agentes = Array.from({ length: 10 }, navegador);
    const tokens = await Promise.all(agentes.map(entrar));
    expect(new Set(tokens).size).toBe(10);
    expect(await sessoesAtivas()).toBe(10);
    expect((await Promise.all(tokens.map(eu))).every((s) => s === 200)).toBe(true);
    const renovacoes = await Promise.all(agentes.map(renovar));
    expect(renovacoes.every((r) => r.status === 200)).toBe(true);
    expect((await Promise.all(renovacoes.map((r) => eu(r.token!)))).every((s) => s === 200)).toBe(true);
    expect(await sessoesAtivas()).toBe(10);
    // Um sai: os outros nove seguem.
    expect((await sair(agentes[0]!)).status).toBe(200);
    expect(await sessoesAtivas()).toBe(9);
    expect((await Promise.all(renovacoes.slice(1).map((r) => eu(r.token!)))).every((s) => s === 200)).toBe(true);
    await revogarTudo();
  }, 120_000);
});

describe('o MESMO navegador (mesmo cookie): comportamento a conhecer', () => {
  it('um segundo login no mesmo navegador substitui a sessão do primeiro (o token de acesso anterior deixa de valer)', async () => {
    await revogarTudo();
    const navegadorUnico = navegador();
    const primeiro = await entrar(navegadorUnico); // por exemplo, a primeira aba
    const segundo = await entrar(navegadorUnico); // a segunda aba entra de novo com o mesmo cookie
    expect(await eu(primeiro)).toBe(401);
    expect(await eu(segundo)).toBe(200);
    expect(await sessoesAtivas()).toBe(1);
  }, 60_000);

  it('duas abas do mesmo navegador renovando AO MESMO TEMPO com o mesmo cookie: uma renova, a outra recebe 401', async () => {
    await revogarTudo();
    const navegadorUnico = navegador();
    await entrar(navegadorUnico);
    const cookie = navegadorUnico.cookie;
    const respostas = await Promise.all([0, 1].map(() => request(app).post('/api/auth/browser/refresh').set('Origin', origin).set('Cookie', cookie)));
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 401]);
    expect(await sessoesAtivas()).toBe(1);
  }, 60_000);
});
