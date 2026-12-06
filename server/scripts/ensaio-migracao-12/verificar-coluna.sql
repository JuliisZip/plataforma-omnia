-- Verificações da coluna gerada vetor_busca, do índice e da função de gatilho (rodar depois da 12ª migração, em banco descartável).
SELECT 'migracoes concluidas: '||count(*) FILTER (WHERE finished_at IS NOT NULL)||' de '||count(*) FROM _prisma_migrations;
SELECT 'tabelas (sem _prisma_migrations): '||count(*) FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations';
SELECT 'coluna: '||column_name||' generated='||is_generated||' expr='||generation_expression FROM information_schema.columns WHERE table_name='biblioteca_publicacoes' AND column_name='vetor_busca';
SELECT 'indice: '||indexdef FROM pg_indexes WHERE indexname='biblioteca_busca_pt2_gin';
SELECT 'gatilho: '||tgname FROM pg_trigger WHERE tgrelid='biblioteca_publicacoes'::regclass AND NOT tgisinternal;
SELECT 'vetor_busca nulo='||count(*) FILTER (WHERE vetor_busca IS NULL)||' | DIFERENTE da funcao='||count(*) FILTER (WHERE vetor_busca IS DISTINCT FROM biblioteca_vetor_pt_v2(titulo,objetivos,disciplina,nivel,descricao,instrucoes))||' | linhas='||count(*)||' | retiradas='||count(*) FILTER (WHERE retirada_em IS NOT NULL) FROM biblioteca_publicacoes;
SELECT 'md5 do corpo da funcao do gatilho: '||md5(prosrc)||' (sem CR: '||md5(replace(prosrc,chr(13),''))||')' FROM pg_proc WHERE proname='impedir_mutacao_biblioteca';