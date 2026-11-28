BEGIN;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM curadorias GROUP BY instituicao_id,versao_id,psicologo_id,designacao_id HAVING count(*) > 1) THEN
  RAISE EXCEPTION 'Chave composta duplicada em curadorias';
 END IF;
END $$;
ALTER TABLE curadorias ADD CONSTRAINT curadorias_institucional_1a1 UNIQUE(instituicao_id,versao_id,psicologo_id,designacao_id);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM progresso_atividades GROUP BY instituicao_id,aplicacao_id,aluno_id HAVING count(*) > 1) THEN
  RAISE EXCEPTION 'Chave composta duplicada em progresso_atividades';
 END IF;
END $$;
ALTER TABLE progresso_atividades ADD CONSTRAINT progresso_atividades_institucional_1a1 UNIQUE(instituicao_id,aplicacao_id,aluno_id);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM respostas GROUP BY instituicao_id,aplicacao_id,aluno_id HAVING count(*) > 1) THEN
  RAISE EXCEPTION 'Chave composta duplicada em respostas';
 END IF;
END $$;
ALTER TABLE respostas ADD CONSTRAINT respostas_institucional_1a1 UNIQUE(instituicao_id,aplicacao_id,aluno_id);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM feedbacks GROUP BY instituicao_id,aplicacao_id,aluno_id HAVING count(*) > 1) THEN
  RAISE EXCEPTION 'Chave composta duplicada em feedbacks';
 END IF;
END $$;
ALTER TABLE feedbacks ADD CONSTRAINT feedbacks_institucional_1a1 UNIQUE(instituicao_id,aplicacao_id,aluno_id);
COMMIT;
