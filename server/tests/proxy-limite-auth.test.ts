import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// Hospedagem atrás de proxy reverso (demonstração em nuvem): TRUST_PROXY e AUTH_LIMITE_TENTATIVAS.
// Sem as duas variáveis o comportamento é o de sempre: X-Forwarded-For ignorado e 20 tentativas por IP em 15 minutos.
// O corpo {} é recusado com 400 DEPOIS do limitador, então cada pedido conta para o limite sem tocar no banco.
vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/omnia_test';
  process.env.JWT_SECRET = 'test-only-secret-at-least-32-characters';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
});
vi.mock('../src/shared/database.js', () => ({ db: {} }));

const VARIAVEIS = ['TRUST_PROXY', 'AUTH_LIMITE_TENTATIVAS', 'AUTH_LIMITE_RENOVACOES'] as const;
const ORIGINAL = { ...process.env };

// Cada cenário precisa de uma aplicação nova: o limitador e a configuração são criados na importação.
async function appCom(extra: Partial<Record<(typeof VARIAVEIS)[number], string>> = {}) {
  vi.resetModules();
  for (const v of VARIAVEIS) delete process.env[v];
  Object.assign(process.env, extra);
  return (await import('../src/app.js')).createApp();
}
const tentar = (app: ReturnType<typeof import('../src/app.js').createApp>, ip?: string) => {
  const r = request(app).post('/api/auth/login').send({});
  return (ip ? r.set('X-Forwarded-For', ip) : r).then((x) => x.status);
};
async function tentativas(app: Parameters<typeof tentar>[0], n: number, ip?: string) {
  const status: number[] = [];
  for (let i = 0; i < n; i++) status.push(await tentar(app, ip));
  return status;
}

beforeAll(() => {
  // O express-rate-limit avisa (console.error) quando recebe X-Forwarded-For sem proxy confiável: esperado em um dos cenários.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  for (const v of VARIAVEIS) delete process.env[v];
  Object.assign(process.env, ORIGINAL);
});

describe('sem as variáveis novas (padrão, igual ao comportamento anterior)', () => {
  it('20 tentativas passam e a 21ª recebe 429', async () => {
    const app = await appCom();
    const s = await tentativas(app, 21);
    expect(s.slice(0, 20).every((x) => x === 400)).toBe(true);
    expect(s[20]).toBe(429);
  });

  it('X-Forwarded-For é IGNORADO: IPs diferentes no cabeçalho dividem o mesmo contador (todos atrás de um proxy seriam um só)', async () => {
    const app = await appCom();
    for (let i = 0; i < 20; i++) expect(await tentar(app, `203.0.113.${i + 1}`)).toBe(400);
    expect(await tentar(app, '198.51.100.99')).toBe(429);
  });
});

describe('TRUST_PROXY=1 (um proxy confiável)', () => {
  it('cada IP do cabeçalho tem o próprio contador: um IP esgotado não bloqueia outro', async () => {
    const app = await appCom({ TRUST_PROXY: '1' });
    expect((await tentativas(app, 20, '203.0.113.10')).every((x) => x === 400)).toBe(true);
    expect(await tentar(app, '203.0.113.10')).toBe(429);
    expect(await tentar(app, '203.0.113.11')).toBe(400);
  });

  it('um IP forjado à esquerda não escapa: vale o do proxy confiável (o da direita)', async () => {
    const app = await appCom({ TRUST_PROXY: '1' });
    for (let i = 0; i < 20; i++) expect(await tentar(app, `10.0.0.${i + 1}, 203.0.113.20`)).toBe(400);
    expect(await tentar(app, '10.9.9.9, 203.0.113.20')).toBe(429);
  });

  it('sem o cabeçalho usa o IP da conexão (um contador só)', async () => {
    const app = await appCom({ TRUST_PROXY: '1' });
    const s = await tentativas(app, 21);
    expect(s[20]).toBe(429);
  });
});

describe('AUTH_LIMITE_TENTATIVAS', () => {
  it('um valor maior eleva o limite do contador compartilhado (cadastro, login e renovação)', async () => {
    const app = await appCom({ AUTH_LIMITE_TENTATIVAS: '25' });
    const s = await tentativas(app, 26);
    expect(s.slice(0, 25).every((x) => x === 400)).toBe(true);
    expect(s[25]).toBe(429);
  });

  it('um valor menor também vale', async () => {
    const app = await appCom({ AUTH_LIMITE_TENTATIVAS: '3' });
    expect(await tentativas(app, 4)).toEqual([400, 400, 400, 429]);
  });

  it('vazio equivale a ausente (padrão 20)', async () => {
    const app = await appCom({ AUTH_LIMITE_TENTATIVAS: '', TRUST_PROXY: '' });
    const s = await tentativas(app, 21);
    expect(s[19]).toBe(400);
    expect(s[20]).toBe(429);
  });
});

describe('AUTH_LIMITE_RENOVACOES (rota /api/auth/browser/refresh)', () => {
  // Sem cookie a rota responde 401 DEPOIS do limitador, então cada pedido conta sem tocar no banco.
  const renovar = async (app: Awaited<ReturnType<typeof appCom>>) => (await request(app).post('/api/auth/browser/refresh').set('Origin', 'http://localhost:5173')).status;
  it('padrão 120: 120 passam (401) e a 121ª recebe 429', async () => {
    const app = await appCom();
    let ultimo = 0;
    for (let i = 0; i < 120; i++) ultimo = await renovar(app);
    expect(ultimo).toBe(401);
    expect(await renovar(app)).toBe(429);
  });
  it('configurado para 3: a 4ª recebe 429, e o contador de login não é afetado', async () => {
    const app = await appCom({ AUTH_LIMITE_RENOVACOES: '3' });
    expect([await renovar(app), await renovar(app), await renovar(app), await renovar(app)]).toEqual([401, 401, 401, 429]);
    expect(await tentar(app)).toBe(400);
  });
});

describe('validação das variáveis (falha ao iniciar, antes de atender HTTP)', () => {
  it.each([
    ['TRUST_PROXY', '0'],
    ['TRUST_PROXY', '6'],
    ['TRUST_PROXY', 'true'],
    ['TRUST_PROXY', '1.5'],
    ['AUTH_LIMITE_TENTATIVAS', '0'],
    ['AUTH_LIMITE_TENTATIVAS', '1001'],
    ['AUTH_LIMITE_TENTATIVAS', 'muitos'],
    ['AUTH_LIMITE_RENOVACOES', '0'],
    ['AUTH_LIMITE_RENOVACOES', '5001'],
  ] as const)('%s=%s é recusado', async (nome, valor) => {
    await expect(appCom({ [nome]: valor })).rejects.toThrow();
  });
});
