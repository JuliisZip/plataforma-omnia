BEGIN;
ALTER TABLE "aplicacao_alunos" ADD COLUMN "revogado_em" TIMESTAMPTZ(3);

-- O legado guarda somente o último estado. Mantemos acesso quando a matrícula
-- ativa já existia e não registra alteração desde a distribuição. Em caso
-- de ausência, empate ou mudança posterior, exigimos nova distribuição.
UPDATE "aplicacao_alunos" AS destino SET "revogado_em" = CURRENT_TIMESTAMP
WHERE NOT EXISTS (
  SELECT 1 FROM "aplicacoes" AS app
  JOIN "turma_alunos" AS matricula ON matricula."turma_id" = app."turma_id"
  WHERE app."id" = destino."aplicacao_id" AND matricula."aluno_id" = destino."aluno_id"
    AND matricula."ativa" AND matricula."atualizado_em" < app."aplicada_em"
    AND matricula."criado_em" < app."aplicada_em"
);
COMMIT;
