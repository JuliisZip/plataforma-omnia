CREATE FUNCTION public.biblioteca_vetor_pt(
  titulo text, objetivos text[], disciplina text, nivel text,
  descricao text, instrucoes text[]
) RETURNS tsvector
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT setweight(to_tsvector('pg_catalog.portuguese', titulo), 'A')
      || setweight(to_tsvector('pg_catalog.portuguese', array_to_string(objetivos, ' ')), 'A')
      || setweight(to_tsvector('pg_catalog.portuguese', disciplina || ' ' || nivel), 'B')
      || setweight(to_tsvector('pg_catalog.portuguese', descricao), 'C')
      || setweight(to_tsvector('pg_catalog.portuguese', array_to_string(instrucoes, ' ')), 'D')
$$;
CREATE INDEX biblioteca_busca_pt_gin ON public.biblioteca_publicacoes
USING gin (public.biblioteca_vetor_pt(titulo, objetivos, disciplina, nivel, descricao, instrucoes))
WHERE retirada_em IS NULL;
