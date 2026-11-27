CREATE TYPE "perfil" AS ENUM ('professor', 'psicologo', 'aluno', 'admin');
CREATE TABLE "usuarios" (
  "id" UUID NOT NULL,
  "nome" VARCHAR(160) NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "senha_hash" TEXT NOT NULL,
  "perfil" "perfil" NOT NULL DEFAULT 'aluno',
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");
CREATE TABLE "sessoes" (
  "id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expira_em" TIMESTAMPTZ(3) NOT NULL,
  "revogada_em" TIMESTAMPTZ(3),
  "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sessoes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sessoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "sessoes_token_hash_key" ON "sessoes"("token_hash");
CREATE INDEX "sessoes_usuario_id_idx" ON "sessoes"("usuario_id");
CREATE INDEX "sessoes_expira_em_idx" ON "sessoes"("expira_em");
