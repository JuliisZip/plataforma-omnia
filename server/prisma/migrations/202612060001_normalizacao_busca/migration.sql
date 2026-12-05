-- 12ª migração: normalização de acentos e plural para a busca em português (v2).
--
-- Esta migração NÃO altera o comportamento do Omnia. Ela só acrescenta duas funções e um índice novos.
-- Nada passa a usá-los até que o código da aplicação troque biblioteca_vetor_pt por biblioteca_vetor_pt_v2
-- e aplique biblioteca_normalizar_pt à consulta (outra etapa, com outra aprovação).
-- NÃO remove nem altera a função biblioteca_vetor_pt, o índice biblioteca_busca_pt_gin nem qualquer objeto
-- existente. Não cria tabela, não instala extensão e não grava dado.
--
-- Regras de biblioteca_normalizar_pt, nesta ordem:
--   0. normalização Unicode NFC, por normalize(texto, NFC): uma letra acentuada digitada de forma decomposta
--      (letra base + acento combinante) passa à forma composta, a única que as regras seguintes reconhecem.
--      EXIGE PostgreSQL 13 ou superior e banco em UTF-8 (SHOW server_encoding); em outra codificação o PostgreSQL
--      recusa a chamada com erro. A função é IMMUTABLE;
--   1. minúsculas, com as maiúsculas acentuadas convertidas à mão (não depende da localidade do banco);
--   2. terminações ões, ães e ãos viram ão, em qualquer palavra (a terminação acentuada já indica o plural);
--   3. todos os acentos do português são dobrados por translate (ão vira ao, ç vira c);
--   4. plural SEM acento: oes, aes e aos viram ao, SOMENTE em palavras de 5 ou mais letras.
--
-- CORTE_PLURAL_SEM_ACENTO = 5 letras (a palavra inteira, já sem acento).
--   O corte vive no quantificador {2,} do passo 4: radical de pelo menos 2 letras + terminação de 3 letras = 5.
--   Efeito: fracoes, acoes e equacoes (5 ou mais) são normalizadas; caos, caes, maos, maes, paes, poes e aos
--   (4 letras ou menos) NÃO são, o que evita unir caos com cão e poes com pão. Alterar o corte exige novo
--   par de funções e novo índice, porque o índice é construído sobre o resultado da função.
--
-- Pré-requisito de manutenção: biblioteca_normalizar_pt é IMMUTABLE e usa lower(), que depende do agrupamento
-- (collation) do banco. Se o agrupamento padrão do banco mudar, o índice biblioteca_busca_pt2_gin deve ser refeito.
-- A construção do índice bloqueia escritas em biblioteca_publicacoes enquanto durar (CREATE INDEX sem CONCURRENTLY).
--
-- Retorno (se a migração for aplicada e depois descartada, e nada usar a v2):
--   DROP INDEX public.biblioteca_busca_pt2_gin;
--   DROP FUNCTION public.biblioteca_vetor_pt_v2(text, text[], text, text, text, text[]);
--   DROP FUNCTION public.biblioteca_normalizar_pt(text);

CREATE FUNCTION public.biblioteca_normalizar_pt(texto text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT regexp_replace(
    translate(
      regexp_replace(
        translate(lower(normalize(texto, NFC)), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'áàâãäéèêëíìîïóòôõöúùûüçñ'),
        '(ões|ães|ãos)(?![a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])', 'ão', 'g'),
      'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '(^|[^a-z0-9])([a-z]{2,})(oes|aes|aos)(?=[^a-z0-9]|$)', '\1\2ao', 'g')
$$;

CREATE FUNCTION public.biblioteca_vetor_pt_v2(
  titulo text, objetivos text[], disciplina text, nivel text,
  descricao text, instrucoes text[]
) RETURNS tsvector
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT setweight(to_tsvector('pg_catalog.portuguese', public.biblioteca_normalizar_pt(titulo)), 'A')
      || setweight(to_tsvector('pg_catalog.portuguese', public.biblioteca_normalizar_pt(array_to_string(objetivos, ' '))), 'A')
      || setweight(to_tsvector('pg_catalog.portuguese', public.biblioteca_normalizar_pt(disciplina || ' ' || nivel)), 'B')
      || setweight(to_tsvector('pg_catalog.portuguese', public.biblioteca_normalizar_pt(descricao)), 'C')
      || setweight(to_tsvector('pg_catalog.portuguese', public.biblioteca_normalizar_pt(array_to_string(instrucoes, ' '))), 'D')
$$;

CREATE INDEX biblioteca_busca_pt2_gin ON public.biblioteca_publicacoes
USING gin (public.biblioteca_vetor_pt_v2(titulo, objetivos, disciplina, nivel, descricao, instrucoes))
WHERE retirada_em IS NULL;
