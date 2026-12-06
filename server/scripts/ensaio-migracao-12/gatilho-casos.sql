-- Casos do gatilho impedir_mutacao_biblioteca: cada coluna de conteúdo, publicada_em e vetor_busca devem continuar bloqueadas; só o UPDATE que preenche retirada_em passa.
-- Cada caso é revertido (subtransação). Uso: psql -At -f gatilho-casos.sql <banco descartável com publicações>
DO $t$
DECLARE pid uuid; rid uuid; oid_ uuid; casos text[][] := ARRAY[
 ['a1 so retirada_em','retirada_em = clock_timestamp()'],
 ['b titulo','titulo = titulo||''x'''],['b descricao','descricao = descricao||''x'''],['b disciplina','disciplina = disciplina||''x'''],['b nivel','nivel = nivel||''x'''],
 ['b objetivos','objetivos = array_append(objetivos,''x'')'],['b instrucoes','instrucoes = array_append(instrucoes,''x'')'],
 ['b credito','credito = credito||''x'''],['b origem_publica','origem_publica = origem_publica||''x'''],['b versao_numero','versao_numero = versao_numero+1'],
 ['b termos_versao','termos_versao = termos_versao||''x'''],['b termos_aceitos','termos_aceitos = termos_aceitos||''x'''],['b permite_copia_adaptacao','permite_copia_adaptacao = NOT permite_copia_adaptacao'],
 ['b publicada_em','publicada_em = publicada_em + interval ''1 day'''],['b chave_operacao','chave_operacao = gen_random_uuid()'],['b id','id = gen_random_uuid()'],
 ['b escola_origem','escola_origem = gen_random_uuid()'],['b vinculo_publicador','vinculo_publicador = gen_random_uuid()'],['b versao_origem','versao_origem = gen_random_uuid()'],
 ['b vetor_busca (escrita direta)','vetor_busca = ''x''::tsvector'],['b vetor_busca = DEFAULT','vetor_busca = DEFAULT'],
 ['c retirada + titulo','retirada_em = clock_timestamp(), titulo = titulo||''x'''],
 ['c retirada + vetor_busca DEFAULT','retirada_em = clock_timestamp(), vetor_busca = DEFAULT'],
 ['c retirada + publicada_em','retirada_em = clock_timestamp(), publicada_em = publicada_em - interval ''1 day''']];
 i int; r text;
BEGIN
 SELECT id INTO pid FROM biblioteca_publicacoes WHERE retirada_em IS NULL ORDER BY id LIMIT 1;
 SELECT id INTO rid FROM biblioteca_publicacoes WHERE retirada_em IS NOT NULL ORDER BY id LIMIT 1;
 FOR i IN 1..array_length(casos,1) LOOP
  BEGIN EXECUTE format('UPDATE biblioteca_publicacoes SET %s WHERE id=%L', casos[i][2], pid); RAISE EXCEPTION USING ERRCODE='P0099', MESSAGE='ok';
  EXCEPTION WHEN SQLSTATE 'P0099' THEN r:='PASSOU (linha atualizada)'; WHEN OTHERS THEN r:='BLOQUEADO: '||SQLERRM; END;
  RAISE NOTICE '% | %', rpad(casos[i][1],34), r;
 END LOOP;
 BEGIN UPDATE biblioteca_publicacoes SET retirada_em=clock_timestamp() WHERE id=rid; RAISE EXCEPTION USING ERRCODE='P0099', MESSAGE='ok'; EXCEPTION WHEN SQLSTATE 'P0099' THEN r:='PASSOU'; WHEN OTHERS THEN r:='BLOQUEADO: '||SQLERRM; END; RAISE NOTICE '% | %', rpad('e retirada ja retirada (de novo)',34), r;
 BEGIN DELETE FROM biblioteca_publicacoes WHERE id=pid; RAISE EXCEPTION USING ERRCODE='P0099', MESSAGE='ok'; EXCEPTION WHEN SQLSTATE 'P0099' THEN r:='PASSOU'; WHEN OTHERS THEN r:='BLOQUEADO: '||SQLERRM; END; RAISE NOTICE '% | %', rpad('d DELETE publicacao',34), r;
 SELECT atividade_derivada INTO oid_ FROM biblioteca_origens LIMIT 1;
 BEGIN UPDATE biblioteca_origens SET chave_operacao=gen_random_uuid() WHERE atividade_derivada=oid_; RAISE EXCEPTION USING ERRCODE='P0099', MESSAGE='ok'; EXCEPTION WHEN SQLSTATE 'P0099' THEN r:='PASSOU'; WHEN OTHERS THEN r:='BLOQUEADO: '||SQLERRM; END; RAISE NOTICE '% | %', rpad('d UPDATE biblioteca_origens',34), r;
 BEGIN DELETE FROM biblioteca_origens WHERE atividade_derivada=oid_; RAISE EXCEPTION USING ERRCODE='P0099', MESSAGE='ok'; EXCEPTION WHEN SQLSTATE 'P0099' THEN r:='PASSOU'; WHEN OTHERS THEN r:='BLOQUEADO: '||SQLERRM; END; RAISE NOTICE '% | %', rpad('d DELETE biblioteca_origens',34), r;
END $t$;