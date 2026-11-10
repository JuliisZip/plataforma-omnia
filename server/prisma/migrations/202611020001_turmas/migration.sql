CREATE TABLE "turmas" (
  "id" UUID NOT NULL,
  "professor_id" UUID NOT NULL,
  "nome" VARCHAR(120) NOT NULL,
  "serie" VARCHAR(80) NOT NULL,
  "ano_letivo" INTEGER NOT NULL,
  "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "turmas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "turmas_ano_valido" CHECK ("ano_letivo" BETWEEN 2000 AND 2100),
  CONSTRAINT "turmas_professor_id_fkey" FOREIGN KEY ("professor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "turmas_professor_id_nome_ano_letivo_key" ON "turmas"("professor_id", "nome", "ano_letivo");
CREATE INDEX "turmas_professor_id_ano_letivo_idx" ON "turmas"("professor_id", "ano_letivo");
CREATE TABLE "turma_alunos" (
  "turma_id" UUID NOT NULL,
  "aluno_id" UUID NOT NULL,
  "ativa" BOOLEAN NOT NULL DEFAULT true,
  "em_acompanhamento" BOOLEAN NOT NULL DEFAULT false,
  "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "turma_alunos_pkey" PRIMARY KEY ("turma_id", "aluno_id"),
  CONSTRAINT "turma_alunos_turma_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turmas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "turma_alunos_aluno_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "turma_alunos_aluno_id_ativa_idx" ON "turma_alunos"("aluno_id", "ativa");
