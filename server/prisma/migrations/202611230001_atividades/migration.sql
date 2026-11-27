CREATE TYPE "StatusAtividade" AS ENUM ('rascunho','em_analise','ajustes_solicitados','validada','recusada');
CREATE TABLE "atividades" (
 "id" UUID NOT NULL PRIMARY KEY, "autor_id" UUID NOT NULL,
 "ultima_versao" INTEGER NOT NULL DEFAULT 1 CHECK ("ultima_versao" > 0),
 "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "atividades_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "atividades_autor_id_idx" ON "atividades"("autor_id");
CREATE TABLE "atividade_versoes" (
 "id" UUID NOT NULL PRIMARY KEY, "atividade_id" UUID NOT NULL, "numero" INTEGER NOT NULL CHECK ("numero" > 0),
 "titulo" VARCHAR(200) NOT NULL, "disciplina" VARCHAR(100) NOT NULL, "nivel_ensino" VARCHAR(80) NOT NULL,
 "tempo_estimado_minutos" INTEGER NOT NULL CHECK ("tempo_estimado_minutos" > 0),
 "atipicidade" VARCHAR(20) NOT NULL CHECK ("atipicidade" IN ('tdah','tea','dislexia','geral')),
 "descricao" TEXT NOT NULL, "objetivos_aprendizagem" TEXT[] NOT NULL, "instrucoes_aplicacao" TEXT[] NOT NULL,
 "adaptacoes_propostas" TEXT[] NOT NULL, "respostas_ajustes" JSONB NOT NULL DEFAULT '[]',
 "status" "StatusAtividade" NOT NULL DEFAULT 'rascunho', "enviada_em" TIMESTAMPTZ(3),
 "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "atividade_versoes_atividade_id_fkey" FOREIGN KEY ("atividade_id") REFERENCES "atividades"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "atividade_versoes_atividade_id_numero_key" ON "atividade_versoes"("atividade_id","numero");
CREATE INDEX "atividade_versoes_status_enviada_em_idx" ON "atividade_versoes"("status","enviada_em");
CREATE TABLE "curadorias" (
 "id" UUID NOT NULL PRIMARY KEY, "versao_id" UUID NOT NULL, "psicologo_id" UUID NOT NULL,
 "decisao" VARCHAR(30) NOT NULL CHECK ("decisao" IN ('aprovada','ajustes_solicitados','recusada')),
 "avaliacoes_criterios" JSONB NOT NULL, "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "curadorias_versao_id_fkey" FOREIGN KEY ("versao_id") REFERENCES "atividade_versoes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "curadorias_psicologo_id_fkey" FOREIGN KEY ("psicologo_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "curadorias_versao_id_key" ON "curadorias"("versao_id");
CREATE INDEX "curadorias_psicologo_id_criado_em_idx" ON "curadorias"("psicologo_id","criado_em");
