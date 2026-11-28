\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN IF current_database() <> 'omnia_institucional_test' OR EXISTS(SELECT FROM usuarios) THEN RAISE EXCEPTION 'Exige fixture isolada vazia'; END IF; END $$;
DO $$
DECLARE nome text; pred text; ordem text;
BEGIN
 FOR nome,pred,ordem IN VALUES ('turmas_nome_classificado','(instituicao_id IS NOT NULL)','instituicao_id,professor_id,nome,ano_letivo'),('turmas_nome_legado','(instituicao_id IS NULL)','professor_id,nome,ano_letivo') LOOP
  IF NOT EXISTS(SELECT FROM pg_index i WHERE i.indexrelid=to_regclass(nome) AND i.indrelid='turmas'::regclass AND i.indisvalid AND i.indisunique AND pg_get_expr(i.indpred,i.indrelid)=pred AND (SELECT string_agg(a.attname,',' ORDER BY k.pos) FROM unnest(i.indkey) WITH ORDINALITY k(col,pos) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.col)=ordem) THEN RAISE EXCEPTION 'Índice parcial ausente ou divergente: %',nome; END IF;
 END LOOP;
END $$;
DO $$
DECLARE p uuid := gen_random_uuid(); a uuid := gen_random_uuid(); q uuid := gen_random_uuid(); t uuid := gen_random_uuid();
atv uuid := gen_random_uuid(); v uuid := gen_random_uuid(); app uuid := gen_random_uuid();
BEGIN
 INSERT INTO usuarios(id,nome,email,senha_hash,perfil,atualizado_em)
 SELECT id, 'Fixture',id||'@example.test','inutilizavel',papel::perfil,now() FROM (VALUES(p,'professor'),(a,'aluno'),(q,'psicologo')) x(id,papel);
 INSERT INTO turmas(id,professor_id,nome,serie,ano_letivo,atualizado_em) VALUES(t,p,'Turma','5',2026,now());
 INSERT INTO turma_alunos(turma_id,aluno_id,ativa,atualizado_em) VALUES(t,a,false,now());
 INSERT INTO atividades(id,autor_id) VALUES(atv,p);
 INSERT INTO atividade_versoes(id,atividade_id,numero,titulo,disciplina,nivel_ensino,tempo_estimado_minutos,atipicidade,descricao,objetivos_aprendizagem,instrucoes_aplicacao,adaptacoes_propostas,status)
 VALUES(v,atv,1,'Legado','Ciencias','5',10,'geral','Material',ARRAY['Observar'],ARRAY['Comparar'],'{}','validada');
 INSERT INTO curadorias(id,versao_id,psicologo_id,decisao,avaliacoes_criterios) VALUES(gen_random_uuid(),v,q,'aprovada','[]');
 INSERT INTO aplicacoes(id,versao_id,turma_id,professor_id,tipo_destinatario,data_inicio,data_encerramento)
 VALUES(app,v,t,p,'turma_completa',now(),now()+interval '1 day');
 INSERT INTO aplicacao_alunos(aplicacao_id,aluno_id,revogado_em) VALUES(app,a,now());
 INSERT INTO progresso_atividades(aplicacao_id,aluno_id,status,atualizado_em) VALUES(app,a,'concluida',now());
 INSERT INTO respostas(aplicacao_id,aluno_id,texto,atualizado_em) VALUES(app,a,'Resposta ficticia',now());
 INSERT INTO feedbacks(aplicacao_id,aluno_id,sentimento,nivel_ajuda,recursos_ajudaram) VALUES(app,a,'bem','um_pouco','{}');
END $$;

DO $$
DECLARE e uuid; outra uuid; doc uuid; psi uuid; disc uuid; resp uuid; periodo uuid; des uuid; x record;
p uuid := (SELECT id FROM usuarios WHERE perfil='professor'); q uuid := (SELECT id FROM usuarios WHERE perfil='psicologo');
a uuid := (SELECT id FROM usuarios WHERE perfil='aluno'); v uuid := (SELECT id FROM atividade_versoes); turma uuid := (SELECT id FROM turmas);
BEGIN
INSERT INTO instituicoes(nome) VALUES('A') RETURNING id INTO e;
INSERT INTO instituicoes(nome) VALUES('B') RETURNING id INTO outra;
INSERT INTO vinculos_institucionais(instituicao_id,usuario_id,papel,referencia_fonte,confirmado_em)
SELECT e,id,perfil,'fixture',now() FROM usuarios;
SELECT id INTO doc FROM vinculos_institucionais WHERE usuario_id=p;
SELECT id INTO psi FROM vinculos_institucionais WHERE usuario_id=q;
SELECT id INTO disc FROM vinculos_institucionais WHERE usuario_id=a;
UPDATE turmas SET instituicao_id=e;
UPDATE atividades SET instituicao_id=e,autor_vinculo_id=doc;
UPDATE atividade_versoes SET instituicao_id=e;
INSERT INTO responsabilidades_docentes(instituicao_id,turma_id,vinculo_docente_id,professor_id) VALUES(e,turma,doc,p) RETURNING id INTO resp;
INSERT INTO periodos_matricula(instituicao_id,turma_id,vinculo_discente_id,aluno_id) VALUES(e,turma,disc,a) RETURNING id INTO periodo;
INSERT INTO usuarios(id,nome,email,senha_hash,perfil,atualizado_em) VALUES(gen_random_uuid(),'Admin','admin@example.test','inutilizavel','admin',now());
INSERT INTO vinculos_institucionais(instituicao_id,usuario_id,papel,referencia_fonte,confirmado_em) SELECT e,id,perfil,'fixture',now() FROM usuarios WHERE perfil='admin';
INSERT INTO designacoes_curadoria(instituicao_id,versao_id,vinculo_psicologo_id,psicologo_id,designado_por_vinculo_id)
SELECT e,v,psi,q,id FROM vinculos_institucionais WHERE papel='admin' RETURNING id INTO des;
UPDATE curadorias SET instituicao_id=e,designacao_id=des;
UPDATE aplicacoes SET instituicao_id=e,responsabilidade_id=resp;
UPDATE aplicacao_alunos SET instituicao_id=e,turma_id=turma,periodo_matricula_id=periodo;
UPDATE respostas SET instituicao_id=e;
UPDATE progresso_atividades SET instituicao_id=e;
UPDATE feedbacks SET instituicao_id=e;
FOR x IN SELECT unnest(ARRAY['curadorias','respostas','progresso_atividades','feedbacks']) AS tabela LOOP
 BEGIN EXECUTE format('INSERT INTO %I SELECT * FROM %I',x.tabela,x.tabela);
 RAISE EXCEPTION 'Duplicidade aceita em %',x.tabela; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN EXECUTE format('UPDATE %I SET instituicao_id=$1',x.tabela) USING outra;
 RAISE EXCEPTION 'Escola divergente aceita em %',x.tabela; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END LOOP;
BEGIN INSERT INTO periodos_matricula(instituicao_id,turma_id,vinculo_discente_id,aluno_id) VALUES(e,turma,disc,a);
 RAISE EXCEPTION 'Sobreposição aceita'; EXCEPTION WHEN exclusion_violation THEN NULL; END;
END $$;
ROLLBACK;
