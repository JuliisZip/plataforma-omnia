import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

// Guarda do `prisma migrate diff`: depois de todas as migrações, a comparação do banco com o schema.prisma deve propor SOMENTE estas quinze
// alterações, todas conhecidas e explicadas em docs/certificacao-institucional-p0.md ("Divergências conhecidas do prisma migrate diff").
// Qualquer linha a mais (uma divergência nova) ou a menos (uma divergência que sumiu) reprova. Só lê o catálogo do banco: não aplica nada.
//  - quatro colunas de papel geradas pelo PostgreSQL (GENERATED ALWAYS no SQL, dbgenerated() no cliente): o Prisma propõe remover o default;
//  - a coluna gerada vetor_busca (12ª migração), que não está no schema.prisma de propósito;
//  - o índice GIN biblioteca_busca_pt2_gin sobre essa coluna, que o Prisma enxerga por ser um índice sobre coluna simples;
//  - as quatro tabelas da 13ª migração (assistente_sinonimo_versoes, assistente_sinonimo_termos, assistente_uso e assistente_auditoria),
//    que não estão no schema.prisma de propósito (só o SQL cru as usa): o Prisma propõe remover as quatro tabelas (DROP TABLE) e as
//    cinco chaves estrangeiras delas (DROP CONSTRAINT), nove linhas no total.
const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Exige banco descartável');

const ESPERADAS = [
  'ALTER TABLE "atividades" ALTER COLUMN "papel_autor" DROP DEFAULT;',
  'ALTER TABLE "designacoes_curadoria" ALTER COLUMN "papel" DROP DEFAULT;',
  'ALTER TABLE "periodos_matricula" ALTER COLUMN "papel" DROP DEFAULT;',
  'ALTER TABLE "responsabilidades_docentes" ALTER COLUMN "papel" DROP DEFAULT;',
  'ALTER TABLE "biblioteca_publicacoes" DROP COLUMN "vetor_busca";',
  'DROP INDEX "biblioteca_busca_pt2_gin";',
  'ALTER TABLE "assistente_auditoria" DROP CONSTRAINT "assistente_auditoria_usuario_fkey";',
  'ALTER TABLE "assistente_auditoria" DROP CONSTRAINT "assistente_auditoria_versao_sinonimos_fkey";',
  'ALTER TABLE "assistente_sinonimo_termos" DROP CONSTRAINT "assistente_sinonimo_termos_versao_fkey";',
  'ALTER TABLE "assistente_sinonimo_versoes" DROP CONSTRAINT "assistente_sinonimo_versoes_criada_por_fkey";',
  'ALTER TABLE "assistente_uso" DROP CONSTRAINT "assistente_uso_usuario_fkey";',
  'DROP TABLE "assistente_auditoria";',
  'DROP TABLE "assistente_sinonimo_termos";',
  'DROP TABLE "assistente_sinonimo_versoes";',
  'DROP TABLE "assistente_uso";',
];

it('prisma migrate diff propõe exatamente as quinze divergências conhecidas', () => {
  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const r = spawnSync(process.execPath, [cli, 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--script'], {
    cwd: process.cwd(),
    env: { ...process.env, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    encoding: 'utf8',
    timeout: 120_000,
  });
  expect(r.status, r.stderr).toBe(0);
  // As linhas "-- ..." são comentários do Prisma (por exemplo, "-- AlterTable"); a linha "Loaded Prisma config" é informativa.
  const linhas = r.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('--') && !l.startsWith('Loaded Prisma'));
  const faltando = ESPERADAS.filter((l) => !linhas.includes(l));
  const extras = linhas.filter((l) => !ESPERADAS.includes(l));
  expect({ faltando, extras }).toEqual({ faltando: [], extras: [] });
  expect(linhas).toHaveLength(ESPERADAS.length);
}, 180_000);