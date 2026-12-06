import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { FUSO_DO_ASSISTENTE, registrarUso, type LimitesDeUso } from '../src/modules/assistente/limite.js';

// Limite de uso do assistente (E4). Integração com PostgreSQL, isolada pelos dados do próprio arquivo: cada teste usa usuários
// criados aqui (professor e aluno) e a limpeza apaga só esses usuários (assistente_uso cai em cascata). Rodar em série.
// Os testes de virada de minuto e de dia passam `agora` (só existe para teste); os demais usam o relógio do banco.
vi.setConfig({ testTimeout: 60000 });

const criados: string[] = [];
async function usuario(perfil: 'professor' | 'aluno'): Promise<string> {
  const u = await db.usuario.create({
    data: { nome: `Teste do limite (${perfil})`, email: `${randomUUID()}@example.test`, senhaHash: 'inutilizavel', perfil },
  });
  criados.push(u.id);
  return u.id;
}
const linhas = (id: string) =>
  db.$queryRaw<{ janela: string; inicio: Date; contagem: number }[]>`
    SELECT janela, inicio, contagem::int AS contagem FROM public.assistente_uso WHERE usuario_id = ${id}::uuid ORDER BY janela, inicio`;
const contagemDe = async (id: string, janela: 'minuto' | 'dia') => (await linhas(id)).filter((l) => l.janela === janela).map((l) => l.contagem);
const L = (porMinuto: number, porDia: number): LimitesDeUso => ({ porMinuto, porDia });

beforeAll(async () => {
  const [r] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'assistente_uso'`;
  expect(r?.n, 'o banco de teste precisa da 13ª migração (assistente_uso)').toBe(1);
}, 60000);
afterAll(async () => {
  if (criados.length) await db.usuario.deleteMany({ where: { id: { in: criados } } });
  await db.$disconnect();
}, 60000);

describe.each(['professor', 'aluno'] as const)('limite de uso: papel %s', (papel) => {
  it('conta por janela, devolve o restante e bloqueia a partir da tentativa seguinte ao limite do minuto', async () => {
    const id = await usuario(papel);
    const agora = new Date('2026-12-07T15:30:20.500Z');
    for (let i = 1; i <= 3; i++) {
      const r = await registrarUso(id, L(3, 100), agora);
      expect(r.permitido).toBe(true);
      if (r.permitido) {
        expect(r.minuto).toMatchObject({ limite: 3, contagem: i, restante: 3 - i });
        expect(r.dia).toMatchObject({ limite: 100, contagem: i, restante: 100 - i });
      }
    }
    const r4 = await registrarUso(id, L(3, 100), agora);
    expect(r4).toMatchObject({ permitido: false, janela: 'minuto' });
    if (!r4.permitido) {
      expect(r4.minuto).toMatchObject({ contagem: 4, restante: 0 });
      expect(r4.dia).toBeNull();
    }
  });

  it('minuto estourado NÃO toca o dia, e a tentativa acima do limite é contada no minuto', async () => {
    const id = await usuario(papel);
    const agora = new Date('2026-12-07T15:30:20.500Z');
    for (let i = 0; i < 5; i++) await registrarUso(id, L(3, 100), agora);
    expect(await contagemDe(id, 'minuto')).toEqual([5]);
    expect(await contagemDe(id, 'dia')).toEqual([3]);
  });

  it('dia estourado: bloqueia com janela "dia", o minuto já foi contado e a tentativa é contada no dia', async () => {
    const id = await usuario(papel);
    // Um minuto diferente por tentativa (o limite do minuto nunca estoura); o dia (limite 3) estoura na quarta.
    const base = Date.parse('2026-12-07T15:00:20.500Z');
    const saidas = [];
    for (let i = 0; i < 4; i++) saidas.push(await registrarUso(id, L(5, 3), new Date(base + i * 60_000)));
    expect(saidas.slice(0, 3).every((r) => r.permitido)).toBe(true);
    const r4 = saidas[3]!;
    expect(r4).toMatchObject({ permitido: false, janela: 'dia' });
    if (!r4.permitido) {
      expect(r4.minuto.contagem).toBe(1);
      expect(r4.dia).toMatchObject({ contagem: 4, restante: 0 });
    }
    expect(await contagemDe(id, 'dia')).toEqual([4]);
    expect(await contagemDe(id, 'minuto')).toEqual([1, 1, 1, 1]);
  });

  it('10 × 20 incrementos simultâneos dão exatamente 200 (sem perder nem duplicar contagem)', async () => {
    const id = await usuario(papel);
    const agora = new Date('2026-12-07T15:30:20.500Z');
    const lotes = Array.from({ length: 10 }, async () => {
      const contagens: number[] = [];
      for (let i = 0; i < 20; i++) {
        const r = await registrarUso(id, L(1000, 1000), agora);
        contagens.push(r.minuto.contagem);
      }
      return contagens;
    });
    const todas = (await Promise.all(lotes)).flat();
    expect(todas).toHaveLength(200);
    expect(new Set(todas).size).toBe(200); // cada incremento recebeu uma contagem diferente
    expect(Math.max(...todas)).toBe(200);
    expect(await contagemDe(id, 'minuto')).toEqual([200]);
    expect(await contagemDe(id, 'dia')).toEqual([200]);
  });
});

describe('limite de uso: usuários são independentes', () => {
  it('esgotar o limite do professor não consome o do aluno', async () => {
    const p = await usuario('professor');
    const a = await usuario('aluno');
    const agora = new Date('2026-12-07T15:30:20.500Z');
    for (let i = 0; i < 3; i++) await registrarUso(p, L(2, 100), agora);
    expect((await registrarUso(p, L(2, 100), agora)).permitido).toBe(false);
    const ra = await registrarUso(a, L(2, 100), agora);
    expect(ra.permitido).toBe(true);
    if (ra.permitido) expect(ra.minuto.contagem).toBe(1);
  });
});

describe('limite de uso: janelas e Retry-After', () => {
  it('Retry-After do minuto: segundos inteiros até o próximo minuto (arredonda para cima)', async () => {
    const id = await usuario('professor');
    const r = await registrarUso(id, L(1, 100), new Date('2026-12-07T15:30:20.500Z'));
    expect(r.minuto.reiniciaEmSegundos).toBe(40); // 39,5 s -> 40
    const r2 = await registrarUso(id, L(1, 100), new Date('2026-12-07T15:30:59.999Z'));
    expect(r2.permitido).toBe(false);
    if (!r2.permitido) expect(r2.retryAfter).toBe(1);
    const r3 = await registrarUso(id, L(1, 100), new Date('2026-12-07T15:31:00.000Z'));
    expect(r3.permitido).toBe(true);
    expect(r3.minuto.reiniciaEmSegundos).toBe(60);
  });

  it('Retry-After do dia: até a próxima meia-noite de America/Sao_Paulo (UTC-3), não a de UTC', async () => {
    expect(FUSO_DO_ASSISTENTE).toBe('America/Sao_Paulo');
    const id = await usuario('aluno');
    // 15:30:20,5 UTC = 12:30:20,5 em São Paulo; faltam 11h29m39,5s até 00:00 local = 03:00 UTC do dia seguinte.
    const r = await registrarUso(id, L(100, 1), new Date('2026-12-07T15:30:20.500Z'));
    expect(r.permitido).toBe(true);
    if (r.permitido) expect(r.dia.reiniciaEmSegundos).toBe(11 * 3600 + 29 * 60 + 40);
    const r2 = await registrarUso(id, L(100, 1), new Date('2026-12-07T15:30:21.500Z'));
    expect(r2).toMatchObject({ permitido: false, janela: 'dia' });
    if (!r2.permitido) expect(r2.retryAfter).toBe(11 * 3600 + 29 * 60 + 39);
  });

  it('virada do minuto: o minuto novo recomeça em 1 e o dia continua somando', async () => {
    const id = await usuario('professor');
    await registrarUso(id, L(2, 100), new Date('2026-12-07T15:30:59.000Z'));
    await registrarUso(id, L(2, 100), new Date('2026-12-07T15:30:59.900Z'));
    expect((await registrarUso(id, L(2, 100), new Date('2026-12-07T15:30:59.990Z'))).permitido).toBe(false);
    const depois = await registrarUso(id, L(2, 100), new Date('2026-12-07T15:31:00.000Z'));
    expect(depois.permitido).toBe(true);
    if (depois.permitido) {
      expect(depois.minuto.contagem).toBe(1);
      expect(depois.dia.contagem).toBe(3); // a tentativa bloqueada no minuto não tocou o dia
    }
    expect(await contagemDe(id, 'minuto')).toEqual([3, 1]);
  });

  it('virada do dia no fuso de São Paulo: 23:59:59 local e 00:00:00 local são dias diferentes; a meia-noite de UTC não vira o dia', async () => {
    const id = await usuario('aluno');
    // 2026-12-08T02:59:59Z = 23:59:59 de 07/12 em SP. 2026-12-08T03:00:00Z = 00:00:00 de 08/12 em SP.
    await registrarUso(id, L(100, 100), new Date('2026-12-08T02:59:59.000Z'));
    const virou = await registrarUso(id, L(100, 100), new Date('2026-12-08T03:00:00.000Z'));
    expect(virou.permitido).toBe(true);
    if (virou.permitido) expect(virou.dia).toMatchObject({ contagem: 1, reiniciaEmSegundos: 86400 });
    expect(await contagemDe(id, 'dia')).toEqual([1, 1]);

    // A meia-noite de UTC (00:00Z = 21:00 do dia anterior em SP) NÃO inicia outro dia de uso.
    const outro = await usuario('professor');
    await registrarUso(outro, L(100, 100), new Date('2026-12-07T23:59:59.000Z'));
    const depoisDeUtc = await registrarUso(outro, L(100, 100), new Date('2026-12-08T00:00:01.000Z'));
    expect(depoisDeUtc.permitido).toBe(true);
    if (depoisDeUtc.permitido) expect(depoisDeUtc.dia.contagem).toBe(2);
    expect(await contagemDe(outro, 'dia')).toEqual([2]);
  });

  it('o início do dia gravado é a meia-noite de São Paulo (03:00 UTC) e o do minuto é o minuto cheio', async () => {
    const id = await usuario('professor');
    await registrarUso(id, L(100, 100), new Date('2026-12-07T15:30:20.500Z'));
    const l = await linhas(id);
    expect(l.find((x) => x.janela === 'dia')!.inicio.toISOString()).toBe('2026-12-07T03:00:00.000Z');
    expect(l.find((x) => x.janela === 'minuto')!.inicio.toISOString()).toBe('2026-12-07T15:30:00.000Z');
  });

  it('sem `agora`, vale o relógio do banco: o início do minuto é o minuto cheio do now() do banco', async () => {
    const id = await usuario('aluno');
    const antes = (await db.$queryRaw<{ t: Date }[]>`SELECT now() AS t`)[0]!.t;
    await registrarUso(id, L(100, 100));
    const depois = (await db.$queryRaw<{ t: Date }[]>`SELECT now() AS t`)[0]!.t;
    const [m] = (await linhas(id)).filter((x) => x.janela === 'minuto');
    expect(m!.inicio.getUTCSeconds()).toBe(0);
    expect(m!.inicio.getUTCMilliseconds()).toBe(0);
    expect(m!.inicio.getTime()).toBeGreaterThan(antes.getTime() - 60_000);
    expect(m!.inicio.getTime()).toBeLessThanOrEqual(depois.getTime());
  });

  it('janelas de usuários diferentes e dias diferentes não se misturam (chave: usuário, janela e início)', async () => {
    const id = await usuario('professor');
    await registrarUso(id, L(10, 10), new Date('2026-12-07T15:30:20.000Z'));
    await registrarUso(id, L(10, 10), new Date('2026-12-09T15:30:20.000Z'));
    expect((await linhas(id)).map((l) => `${l.janela}:${l.contagem}`)).toEqual(['dia:1', 'dia:1', 'minuto:1', 'minuto:1']);
  });
});
