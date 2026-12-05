BEGIN;
LOCK TABLE turmas IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS (SELECT FROM turmas GROUP BY instituicao_id,professor_id,nome,ano_letivo HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Duplicidade de turma exige conciliação'; END IF;
END $$;
CREATE UNIQUE INDEX turmas_nome_classificado ON turmas(instituicao_id,professor_id,nome,ano_letivo) WHERE instituicao_id IS NOT NULL;
CREATE UNIQUE INDEX turmas_nome_legado ON turmas(professor_id,nome,ano_letivo) WHERE instituicao_id IS NULL;
DROP INDEX turmas_professor_id_nome_ano_letivo_key;
COMMIT;
