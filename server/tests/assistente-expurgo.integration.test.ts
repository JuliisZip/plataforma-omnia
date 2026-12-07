import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { AUDITORIA_RETENCAO_DIAS, expurgarAssistente, LOTE_PADRAO, LOCK_TIMEOUT, USO_RETENCAO_DIAS } from '../src/modules/assistente/expurgo.js';

// Expurgo manual do assistente (E8). Integração com PostgreSQL, em série, só com dados do próprio arquivo: as linhas de auditoria e de
// uso criadas aqui pertencem a usuários criados aqui. Como o expurgo é GLOBAL (apaga tudo o que passou do prazo), o banco de teste não
// pode ter linhas antigas de fora deste arquivo (a verificação abaixo falha com mensagem clara). Linhas recentes de auditoria são
// protegidas contra DELETE pelo gatilho, então a limpeza final usa session_replication_role = replica, só em banco terminado em _test.
vi.setConfig({ testTimeout: 120000 });

const usuarios: string[] = [];
async function usuario(): Promise<string> {
  const u = await db.usuario.create({ data: { nome: 'Teste do expurgo', email: `${randomUUID()}@example.test`, senhaHash: 'inutilizavel', perfil: 'professor' } });
  usuarios.push(u.id);
  return u.id;
}
// Auditoria: INSERT aceita qualquer data (o gatilho cobre só UPDATE e DELETE).
async function auditoria(u: string, diasAtras: number, quantas = 1) {
  await db.$executeRaw`
    INSERT INTO public.assistente_auditoria (ocorrida_em, usuario_id, papel, resultado, tamanho_consulta, n_termos, duracao_ms)
    SELECT now() - make_interval(days => ${diasAtras}::int) - make_interval(secs => g), ${u}::uuid, 'professor', 'atendida', 10, 2, 5
      FROM generate_series(1, ${quantas}::int) g`;
}
// Uso: chave (usuário, janela, início); cada linha tem um início diferente.
async function uso(u: string, diasAtras: number, quantas = 1) {
  await db.$executeRaw`
    INSERT INTO public.assistente_uso (usuario_id, janela, inicio, contagem)
    SELECT ${u}::uuid, 'minuto', date_trunc('minute', now()) - make_interval(days => ${diasAtras}::int) - make_interval(mins => g), 1
      FROM generate_series(1, ${quantas}::int) g`;
}
const contagens = async (us: string[]) => {
  const [a] = await db.$queryRaw<{ antiga: number; recente: number }[]>`
    SELECT count(*) FILTER (WHERE ocorrida_em < now() - interval '180 days')::int AS antiga, count(*) FILTER (WHERE ocorrida_em >= now() - interval '180 days')::int AS recente
      FROM public.assistente_auditoria WHERE usuario_id = ANY(${us}::uuid[])`;
  const [b] = await db.$queryRaw<{ antiga: number; recente: number }[]>`
    SELECT count(*) FILTER (WHERE inicio < now() - interval '7 days')::int AS antiga, count(*) FILTER (WHERE inicio >= now() - interval '7 days')::int AS recente
      FROM public.assistente_uso WHERE usuario_id = ANY(${us}::uuid[])`;
  return { auditoria: a!, uso: b! };
};

beforeAll(async () => {
  const [d] = await db.$queryRaw<{ a: number; u: number }[]>`
    SELECT (SELECT count(*) FROM public.assistente_auditoria WHERE ocorrida_em < now() - interval '180 days')::int AS a,
           (SELECT count(*) FROM public.assistente_uso WHERE inicio < now() - interval '7 days')::int AS u`;
  expect(d, 'o banco de teste não pode ter linhas antigas de auditoria ou de uso de fora deste arquivo (o expurgo é global)').toEqual({ a: 0, u: 0 });
}, 60000);

afterAll(async () => {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? '')) throw new Error('Limpeza com session_replication_role só é permitida em banco terminado em _test.');
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${usuarios}::uuid[])`;
  });
  await db.$disconnect();
}, 60000);

describe('expurgo do assistente: regras e lotes', () => {
  it('constantes do plano: 180 dias de auditoria (os do gatilho), 7 de uso, lotes de 5.000, lock_timeout curto', () => {
    expect(AUDITORIA_RETENCAO_DIAS).toBe(180);
    expect(USO_RETENCAO_DIAS).toBe(7);
    expect(LOTE_PADRAO).toBe(5000);
    expect(LOCK_TIMEOUT).toBe('2s');
    const fonte = readFileSync(new URL('../src/modules/assistente/expurgo.ts', import.meta.url), 'utf8');
    expect(fonte).toContain('FOR UPDATE SKIP LOCKED');
    expect(fonte).toContain("SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'");
    expect(fonte).toContain("ocorrida_em < now() - interval '180 days'");
    expect(fonte).toContain("inicio < now() - interval '7 days'");
    expect(fonte).not.toMatch(/RETURNING/); // nunca devolve conteúdo
  });

  it('só as linhas antigas somem (auditoria > 180 dias e uso > 7 dias); as recentes ficam; as contagens vêm em lotes', async () => {
    const u = await usuario();
    await auditoria(u, 181, 4); await auditoria(u, 400, 3); // 7 antigas
    await auditoria(u, 179, 2); await auditoria(u, 10, 2); await auditoria(u, 0, 1); // 5 recentes (inclui as de 179 dias)
    await uso(u, 8, 4); await uso(u, 30, 3); // 7 antigas
    await uso(u, 6, 2); await uso(u, 0, 2); // 4 recentes
    expect(await contagens([u])).toEqual({ auditoria: { antiga: 7, recente: 5 }, uso: { antiga: 7, recente: 4 } });
    const r = await expurgarAssistente({ lote: 3 });
    expect(r).toMatchObject({ auditoriaApagada: 7, usoApagado: 7 });
    expect(r.lotes).toBeGreaterThanOrEqual(6); // 7 linhas em lotes de 3 = 3 lotes por tabela
    expect(await contagens([u])).toEqual({ auditoria: { antiga: 0, recente: 5 }, uso: { antiga: 0, recente: 4 } });
  });

  it('as linhas RECENTES de auditoria continuam protegidas contra DELETE direto pelo gatilho (e contra UPDATE do conteúdo)', async () => {
    const u = (await db.$queryRaw<{ usuario_id: string }[]>`SELECT usuario_id FROM public.assistente_auditoria WHERE usuario_id = ANY(${usuarios}::uuid[]) LIMIT 1`)[0]!.usuario_id;
    await expect(db.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ${u}::uuid`).rejects.toThrow(/180 dias/);
    await expect(db.$executeRaw`UPDATE public.assistente_auditoria SET resultado = 'erro' WHERE usuario_id = ${u}::uuid`).rejects.toThrow(/identificação do usuário/);
    expect((await contagens([u])).auditoria.recente).toBeGreaterThanOrEqual(5);
  });

  it('é idempotente: repetir não apaga nada além do que já era antigo', async () => {
    const antes = await contagens(usuarios);
    expect(await expurgarAssistente()).toMatchObject({ auditoriaApagada: 0, usoApagado: 0 });
    expect(await expurgarAssistente({ lote: 2 })).toMatchObject({ auditoriaApagada: 0, usoApagado: 0 });
    expect(await contagens(usuarios)).toEqual(antes);
  });

  it('uma linha antiga a mais depois da execução é apagada na execução seguinte, sem tocar nas recentes', async () => {
    const u = await usuario();
    await auditoria(u, 181, 1); await uso(u, 9, 1); await auditoria(u, 1, 1); await uso(u, 1, 1);
    expect(await expurgarAssistente()).toMatchObject({ auditoriaApagada: 1, usoApagado: 1 });
    expect(await contagens([u])).toEqual({ auditoria: { antiga: 0, recente: 1 }, uso: { antiga: 0, recente: 1 } });
  });

  it('o tamanho do lote é validado (inteiro de 1 a 100.000) e nada é apagado quando inválido', async () => {
    const u = await usuario();
    await auditoria(u, 200, 2);
    for (const lote of [0, -1, 1.5, 100_001, Number.NaN]) await expect(expurgarAssistente({ lote }), String(lote)).rejects.toThrow(RangeError);
    expect((await contagens([u])).auditoria.antiga).toBe(2);
    await expurgarAssistente();
  });
});

describe('expurgo do assistente: duas execuções ao mesmo tempo', () => {
  it('cada linha é apagada por uma só execução (a outra a pula): a soma é exata e não sobra linha antiga', async () => {
    const u = await usuario();
    await auditoria(u, 200, 120); await uso(u, 20, 120);
    await auditoria(u, 2, 15); await uso(u, 2, 15); // recentes, não podem sumir
    const [a, b] = await Promise.all([expurgarAssistente({ lote: 7 }), expurgarAssistente({ lote: 5 })]);
    expect(a.auditoriaApagada + b.auditoriaApagada).toBe(120);
    expect(a.usoApagado + b.usoApagado).toBe(120);
    expect(await contagens([u])).toEqual({ auditoria: { antiga: 0, recente: 15 }, uso: { antiga: 0, recente: 15 } });
    const c = await Promise.all([expurgarAssistente(), expurgarAssistente(), expurgarAssistente()]);
    expect(c.every((r) => r.auditoriaApagada === 0 && r.usoApagado === 0)).toBe(true);
  });
});

describe('script npm run assistente:expurgo', () => {
  const tsx = join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const rodar = (env: NodeJS.ProcessEnv) => spawnSync(process.execPath, [tsx, 'scripts/assistente-expurgo.ts'], { encoding: 'utf8', env, cwd: process.cwd(), timeout: 180000 });

  it('imprime só contagens (sem URL, segredo nem conteúdo) e sai com 0; apaga o que é antigo', async () => {
    const u = await usuario();
    await auditoria(u, 190, 3); await uso(u, 12, 2); await auditoria(u, 3, 1);
    const r = rodar(process.env);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim()).toMatch(/^Expurgo concluído: auditoria 3 linha\(s\) apagada\(s\); uso 2 linha\(s\) apagada\(s\); \d+ lote\(s\)\.$/);
    expect((await contagens([u])).auditoria).toEqual({ antiga: 0, recente: 1 });
    const senha = decodeURIComponent(new URL(process.env.DATABASE_URL!).password);
    for (const segredo of [senha, process.env.JWT_SECRET!, process.env.DATABASE_URL!, u]) for (const saida of [r.stdout, r.stderr]) if (segredo) expect(saida).not.toContain(segredo);
  });

  it('com variável ASSISTENTE_* inválida o expurgo CONTINUA (código 0) e apaga o que é antigo: o script não lê a configuração do assistente (5.36, item 1)', async () => {
    const u = await usuario();
    await auditoria(u, 190, 2); await uso(u, 12, 3);
    const invalido = 'valor-invalido-xyz';
    const variaveis = ['ASSISTENTE_LIMITE_POR_MINUTO', 'ASSISTENTE_ATIVO', 'ASSISTENTE_EXPANSAO_MAX_TERMOS'];
    // Todas inválidas ao mesmo tempo, na mesma execução.
    const r = rodar({ ...process.env, ...Object.fromEntries(variaveis.map((v) => [v, invalido])) });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim()).toMatch(/^Expurgo concluído: auditoria 2 linha\(s\) apagada\(s\); uso 3 linha\(s\) apagada\(s\); \d+ lote\(s\)\.$/);
    expect(r.stdout + r.stderr).not.toContain(invalido);
    expect((await contagens([u])).auditoria.antiga).toBe(0);
    expect((await contagens([u])).uso.antiga).toBe(0);
  });

  it('com o ambiente do banco inválido sai com 2, imprime só os NOMES das variáveis, não apaga nada e não imprime valor nem URL', async () => {
    const u = await usuario();
    await auditoria(u, 190, 2);
    const url = process.env.DATABASE_URL!;
    const senha = decodeURIComponent(new URL(url).password);
    const casos: [string, NodeJS.ProcessEnv, string[]][] = [
      ['DATABASE_URL vazia', { ...process.env, DATABASE_URL: '' }, ['DATABASE_URL']],
      ['DATABASE_URL que não é URL', { ...process.env, DATABASE_URL: 'segredo-que-nao-e-url-xyz' }, ['DATABASE_URL']],
      ['JWT_SECRET curto', { ...process.env, JWT_SECRET: 'curto-xyz' }, ['JWT_SECRET']],
    ];
    for (const [rotulo, ambiente, nomes] of casos) {
      const r = rodar(ambiente);
      expect(r.status, rotulo).toBe(2);
      expect(r.stdout.trim(), rotulo).toBe('');
      expect(r.stderr, rotulo).toMatch(/^Configuração do banco inválida \(variáveis de ambiente: [A-Z_, ]+\)\. Nada foi apagado\.\s*$/);
      for (const nome of nomes) expect(r.stderr, rotulo).toContain(nome);
      for (const valor of ['segredo-que-nao-e-url-xyz', 'curto-xyz', 'postgresql://', senha]) if (valor) expect(r.stdout + r.stderr, rotulo).not.toContain(valor);
    }
    // Ambiente do banco inválido E variável do assistente inválida: só a do ambiente do banco é citada (a do assistente nem é lida).
    const mista = rodar({ ...process.env, DATABASE_URL: '', ASSISTENTE_ATIVO: 'valor-invalido-xyz' });
    expect(mista.status).toBe(2);
    expect(mista.stderr).toContain('DATABASE_URL');
    expect(mista.stderr).not.toContain('ASSISTENTE_');
    expect((await contagens([u])).auditoria.antiga).toBe(2); // nada foi apagado
    await expurgarAssistente();
  });
});
