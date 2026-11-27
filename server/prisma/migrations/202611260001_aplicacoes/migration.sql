CREATE TYPE "TipoDestinatario" AS ENUM ('turma_completa', 'alunos_especificos');
CREATE TYPE "StatusProgresso" AS ENUM ('pendente', 'em_andamento', 'concluida');

CREATE TABLE "aplicacoes" (
  "id" UUID NOT NULL,
  "versao_id" UUID NOT NULL,
  "turma_id" UUID NOT NULL,
  "professor_id" UUID NOT NULL,
  "tipo_destinatario" "TipoDestinatario" NOT NULL,
  "data_inicio" TIMESTAMPTZ(3) NOT NULL,
  "data_encerramento" TIMESTAMPTZ(3) NOT NULL,
  "observacoes" TEXT,
  "aplicada_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "aplicacoes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "aplicacoes_periodo_check" CHECK ("data_encerramento" > "data_inicio"),
  CONSTRAINT "aplicacoes_versao_id_fkey" FOREIGN KEY ("versao_id") REFERENCES "atividade_versoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "aplicacoes_turma_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turmas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "aplicacoes_professor_id_fkey" FOREIGN KEY ("professor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "aplicacoes_professor_id_aplicada_em_idx" ON "aplicacoes"("professor_id", "aplicada_em");
CREATE INDEX "aplicacoes_turma_id_data_inicio_data_encerramento_idx" ON "aplicacoes"("turma_id", "data_inicio", "data_encerramento");

CREATE TABLE "aplicacao_alunos" (
  "aplicacao_id" UUID NOT NULL,
  "aluno_id" UUID NOT NULL,
  CONSTRAINT "aplicacao_alunos_pkey" PRIMARY KEY ("aplicacao_id", "aluno_id"),
  CONSTRAINT "aplicacao_alunos_aplicacao_id_fkey" FOREIGN KEY ("aplicacao_id") REFERENCES "aplicacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "aplicacao_alunos_aluno_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "aplicacao_alunos_aluno_id_idx" ON "aplicacao_alunos"("aluno_id");

CREATE TABLE "progresso_atividades" (
  "aplicacao_id" UUID NOT NULL,
  "aluno_id" UUID NOT NULL,
  "passo_atual" INTEGER NOT NULL DEFAULT 0 CHECK ("passo_atual" >= 0),
  "status" "StatusProgresso" NOT NULL DEFAULT 'pendente',
  "concluida_em" TIMESTAMPTZ(3),
  "atualizado_em" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "progresso_atividades_pkey" PRIMARY KEY ("aplicacao_id", "aluno_id"),
  CONSTRAINT "progresso_atividades_aplicacao_id_fkey" FOREIGN KEY ("aplicacao_id") REFERENCES "aplicacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "progresso_atividades_aluno_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "respostas" (
  "aplicacao_id" UUID NOT NULL,
  "aluno_id" UUID NOT NULL,
  "texto" TEXT NOT NULL DEFAULT '',
  "finalizada" BOOLEAN NOT NULL DEFAULT false,
  "atualizado_em" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "respostas_pkey" PRIMARY KEY ("aplicacao_id", "aluno_id"),
  CONSTRAINT "respostas_aplicacao_id_fkey" FOREIGN KEY ("aplicacao_id") REFERENCES "aplicacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "respostas_aluno_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "feedbacks" (
  "aplicacao_id" UUID NOT NULL,
  "aluno_id" UUID NOT NULL,
  "sentimento" VARCHAR(30) NOT NULL,
  "nivel_ajuda" VARCHAR(30) NOT NULL,
  "recursos_ajudaram" TEXT[] NOT NULL,
  "comentario" TEXT,
  "enviado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feedbacks_pkey" PRIMARY KEY ("aplicacao_id", "aluno_id"),
  CONSTRAINT "feedbacks_aplicacao_id_fkey" FOREIGN KEY ("aplicacao_id") REFERENCES "aplicacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "feedbacks_aluno_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "notificacoes" (
  "id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "tipo" VARCHAR(50) NOT NULL,
  "titulo" VARCHAR(200) NOT NULL,
  "mensagem" TEXT NOT NULL,
  "atividade_id" UUID,
  "lida" BOOLEAN NOT NULL DEFAULT false,
  "criada_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notificacoes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notificacoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "notificacoes_usuario_id_lida_criada_em_idx" ON "notificacoes"("usuario_id", "lida", "criada_em");

CREATE TABLE "favoritos" (
  "usuario_id" UUID NOT NULL,
  "atividade_id" UUID NOT NULL,
  "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "favoritos_pkey" PRIMARY KEY ("usuario_id", "atividade_id"),
  CONSTRAINT "favoritos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "favoritos_atividade_id_fkey" FOREIGN KEY ("atividade_id") REFERENCES "atividades"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
