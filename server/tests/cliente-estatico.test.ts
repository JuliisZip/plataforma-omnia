import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Demonstração em nuvem: CLIENTE_DIST faz o servidor entregar o build do cliente (mesma origem da API). Sem ela nada muda.
vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/omnia_test';
  process.env.JWT_SECRET = 'test-only-secret-at-least-32-characters';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
});
vi.mock('../src/shared/database.js', () => ({ db: {} }));

const ORIGINAL = { ...process.env };
let dist: string;
beforeAll(() => {
  dist = mkdtempSync(path.join(tmpdir(), 'omnia-cliente-'));
  mkdirSync(path.join(dist, 'assets'));
  mkdirSync(path.join(dist, 'branding'));
  writeFileSync(path.join(dist, 'index.html'), '<!doctype html><html lang="pt-BR"><body><div id="root"></div><script type="module" src="/assets/app-abc123.js"></script></body></html>');
  writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), 'console.log("omnia");');
  writeFileSync(path.join(dist, 'branding', 'logo.png'), 'png');
});
afterAll(() => rmSync(dist, { recursive: true, force: true }));
afterEach(() => {
  delete process.env.CLIENTE_DIST;
  Object.assign(process.env, ORIGINAL);
});

async function appCom(clienteDist?: string) {
  vi.resetModules();
  delete process.env.CLIENTE_DIST;
  if (clienteDist !== undefined) process.env.CLIENTE_DIST = clienteDist;
  return (await import('../src/app.js')).createApp();
}

describe('sem CLIENTE_DIST (padrão): o servidor só atende a API, como sempre', () => {
  it('rota de tela devolve o 404 JSON padrão', async () => {
    const r = await request(await appCom()).get('/login');
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ success: false, code: 'NOT_FOUND', message: 'Rota não encontrada.' });
  });
  it('vazio equivale a ausente', async () => {
    expect((await request(await appCom('')).get('/login')).status).toBe(404);
  });
});

describe('com CLIENTE_DIST', () => {
  it('rotas do React Router (diretas) devolvem o index.html', async () => {
    const app = await appCom(dist);
    for (const rota of ['/', '/login', '/biblioteca/assistente', '/professor/turmas/abc-123']) {
      const r = await request(app).get(rota);
      expect(r.status, rota).toBe(200);
      expect(r.headers['content-type']).toMatch(/text\/html/);
      expect(r.text).toContain('<div id="root">');
      expect(r.headers['cache-control']).toBe('no-cache');
    }
  });

  it('arquivos de /assets têm cache longo e imutável; o restante é revalidado', async () => {
    const app = await appCom(dist);
    const js = await request(app).get('/assets/app-abc123.js');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toMatch(/javascript/);
    expect(js.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const png = await request(app).get('/branding/logo.png');
    expect(png.status).toBe(200);
    expect(png.headers['cache-control']).toBe('no-cache');
  });

  it('arquivo inexistente é 404, nunca o index.html', async () => {
    const app = await appCom(dist);
    for (const rota of ['/assets/ausente.js', '/branding/ausente.png', '/favicon.ico']) {
      const r = await request(app).get(rota);
      expect(r.status, rota).toBe(404);
      expect(r.text).not.toContain('<div id="root">');
    }
  });

  it('a API continua a mesma: saúde em JSON e /api desconhecida em 404 JSON (nunca o index.html)', async () => {
    const app = await appCom(dist);
    const saude = await request(app).get('/api/health');
    expect(saude.status).toBe(200);
    expect(saude.body).toEqual({ success: true, data: { status: 'ok' } });
    for (const rota of ['/api/nao-existe', '/api', '/api/']) {
      const r = await request(app).get(rota);
      expect(r.status, rota).toBe(404);
      expect(r.body).toEqual({ success: false, code: 'NOT_FOUND', message: 'Rota não encontrada.' });
    }
  });

  it('só GET devolve telas: POST em rota de tela é 404 JSON', async () => {
    const r = await request(await appCom(dist)).post('/login').send({});
    expect(r.status).toBe(404);
    expect(r.body.code).toBe('NOT_FOUND');
  });

  it('os cabeçalhos de segurança (helmet) continuam nas telas', async () => {
    const r = await request(await appCom(dist)).get('/login');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toContain("default-src 'self'");
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('pasta sem index.html impede o servidor de iniciar', async () => {
    const vazia = mkdtempSync(path.join(tmpdir(), 'omnia-vazia-'));
    await expect(appCom(vazia)).rejects.toThrow(/index\.html/);
    rmSync(vazia, { recursive: true, force: true });
  });
});
