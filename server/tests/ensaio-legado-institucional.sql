\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database() <> 'omnia_legado_institucional_test' OR to_regclass('public.usuarios') IS NOT NULL THEN RAISE EXCEPTION 'Exige banco de ensaio vazio'; END IF; END $$;
\ir ../prisma/migrations/202610180001_auth/migration.sql
\ir ../prisma/migrations/202611020001_turmas/migration.sql
\ir ../prisma/migrations/202611230001_atividades/migration.sql
\ir ../prisma/migrations/202611260001_aplicacoes/migration.sql
\ir ../prisma/migrations/202611280001_revogacao_destinatario/migration.sql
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
 INSERT INTO aplicacao_alunos VALUES(app,a,now());
 INSERT INTO progresso_atividades(aplicacao_id,aluno_id,status,atualizado_em) VALUES(app,a,'concluida',now());
 INSERT INTO respostas(aplicacao_id,aluno_id,texto,atualizado_em) VALUES(app,a,'Resposta ficticia',now());
 INSERT INTO feedbacks(aplicacao_id,aluno_id,sentimento,nivel_ajuda,recursos_ajudaram) VALUES(app,a,'bem','um_pouco','{}');
END $$;
CREATE TEMP TABLE inventario(tabela text, campos text, total bigint, assinatura text);
DO $$
DECLARE r record; n bigint; h text;
BEGIN
 FOR r IN SELECT table_name nome,string_agg(quote_ident(column_name),',' ORDER BY ordinal_position) campos
 FROM information_schema.columns WHERE table_schema='public' GROUP BY table_name LOOP
 EXECUTE format('SELECT count(*), md5(coalesce(string_agg(row_to_json(x)::text,chr(10) ORDER BY row_to_json(x)::text),'''')) FROM (SELECT %s FROM %I)x',r.campos,r.nome) INTO n,h;
 INSERT INTO inventario VALUES(r.nome,r.campos,n,h);
 END LOOP;
END $$;
\ir ../prisma/migrations/202611280002_instituicoes/migration.sql
\ir ../prisma/migrations/202611280003_unicidade_institucional/migration.sql
\ir ../prisma/migrations/202611280004_unicidade_turmas/migration.sql
DO $$
DECLARE r record; n bigint; h text;
BEGIN
 FOR r IN SELECT * FROM inventario LOOP
 EXECUTE format('SELECT count(*), md5(coalesce(string_agg(row_to_json(x)::text,chr(10) ORDER BY row_to_json(x)::text),'''')) FROM (SELECT %s FROM %I)x',r.campos,r.tabela) INTO n,h;
 IF (n,h) IS DISTINCT FROM (r.total,r.assinatura) THEN RAISE EXCEPTION 'Divergência: %',r.tabela; END IF;
 END LOOP;
 IF EXISTS (SELECT FROM aplicacao_alunos WHERE revogado_em IS NULL OR instituicao_id IS NOT NULL) THEN RAISE EXCEPTION 'Direito legado alterado'; END IF;
END $$;
SELECT tabela,total FROM inventario ORDER BY tabela;
