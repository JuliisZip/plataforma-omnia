import { readFile } from 'node:fs/promises';
import { afterAll, expect, it } from 'vitest';
import { db } from '../src/shared/database.js';

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) {
  throw new Error('Use um banco local de teste.');
}
afterAll(() => db.$disconnect());

it('classifica destinatários legados sem perder linhas ou conceder acesso ambíguo', async () => {
  const arquivo = new URL(
    '../prisma/migrations/202611280001_revogacao_destinatario/migration.sql',
    import.meta.url,
  );
  const sql = await readFile(arquivo, 'utf8');
  // A transação de teste substitui BEGIN/COMMIT do arquivo. O search_path só
  // contém tabelas temporárias, com as colunas usadas pela migração legada.
  const comandos = sql
    .replace(/^--.*$/gm, '')
    .trim()
    .replace(/^BEGIN;/, '')
    .replace(/COMMIT;$/, '')
    .split(';')
    .map((c) => c.trim())
    .filter(Boolean);
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL search_path TO pg_temp`;
    await tx.$executeRaw`CREATE TEMP TABLE aplicacao_alunos (aplicacao_id int, aluno_id int) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE aplicacoes (id int, turma_id int, aplicada_em timestamptz) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE turma_alunos (turma_id int, aluno_id int, ativa boolean, criado_em timestamptz, atualizado_em timestamptz) ON COMMIT DROP`;
    await tx.$executeRaw`INSERT INTO aplicacoes VALUES (1, 1, '2026-01-05')`;
    await tx.$executeRaw`INSERT INTO aplicacao_alunos SELECT 1, n FROM generate_series(1,6) n`;
    await tx.$executeRaw`INSERT INTO turma_alunos VALUES
      (1,1,true,'2026-01-01','2026-01-02'),
      (1,2,false,'2026-01-01','2026-01-02'),
      (2,3,true,'2026-01-01','2026-01-02'),
      (1,4,true,'2026-01-01','2026-01-06'),
      (1,5,true,'2026-01-01','2026-01-05')`;
    for (const comando of comandos) await tx.$executeRawUnsafe(comando);
    const rows = await tx.$queryRaw<{ aluno_id: number; revogada: boolean }[]>`
      SELECT aluno_id, revogado_em IS NOT NULL AS revogada FROM aplicacao_alunos ORDER BY aluno_id
    `;
    expect(rows.map((r) => r.aluno_id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rows.map((r) => r.revogada)).toEqual([false, true, true, true, true, true]);
  });
});
