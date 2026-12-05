-- 12ª migração: busca em português tolerante a acento e plural (vetor v2).
--
-- Esta migração NÃO altera o comportamento do Omnia. Ela só acrescenta quatro funções e um índice novos.
-- Nada passa a usá-los até que o código da aplicação troque biblioteca_vetor_pt por biblioteca_vetor_pt_v2
-- e passe a consulta por biblioteca_tsvector_pt (outra etapa, com outra aprovação).
-- NÃO remove nem altera a função biblioteca_vetor_pt, o índice biblioteca_busca_pt_gin nem qualquer objeto
-- existente. Não cria tabela, não instala extensão e não grava dado.
--
-- MOTIVO DO DESENHO. O stemmer português do PostgreSQL só reconhece os sufixos -ção, -ções e -ão quando
-- eles trazem o acento: comparação vira o lexema compar, o mesmo de comparar. Se os acentos fossem dobrados ANTES do
-- stemmer, comparacao viraria comparaca e perderia a ligação com o verbo. Por isso a ordem é: restaurar o que falta
-- (til e cedilha de palavras escritas sem acento), aplicar o stemmer e só então dobrar os acentos dos LEXEMAS.
--
-- Funções (todas IMMUTABLE, STRICT, PARALLEL SAFE, com search_path = pg_catalog):
--   biblioteca_preparar_pt(texto)    texto preparado para o stemmer; NÃO dobra acentos. Passos, nesta ordem:
--     0. normalização Unicode NFC (letra + acento combinante vira a letra composta);
--     1. minúsculas, com as maiúsculas acentuadas convertidas por translate (não depende da localidade);
--     2. plural sem acento -coes, em palavra de 5 ou mais letras, vira -ção (operacoes -> operação);
--     3. plural sem acento oes, aes ou aos, em palavra de 5 ou mais letras, vira -ão (razoes -> razão);
--     4. terminações ões, ães e ãos viram ão, em qualquer palavra (frações -> fração; ções -> ção);
--     5. singular sem acento -cao, em palavra de 4 ou mais letras, vira -ção (comparacao -> comparação);
--     6. singular sem acento -ao, em palavra de 3 ou mais letras, vira -ão (razao -> razão, mao -> mão).
--     "Letra" é a-z, ç, ñ e as vogais acentuadas do português; "palavra" é a sequência de letras e dígitos
--     delimitada por qualquer outro caractere. O CORTE de 5 letras vale para os passos 2 e 3: palavras de 4 letras ou menos
--     (caos, caes, maos, maes, paes, poes, aos) e a palavra ao NÃO mudam. A palavra de 5 letras é o radical (1 letra
--     no passo 2, 2 letras no passo 3) mais a terminação, e isso aparece nos quantificadores + e {2,} dos passos.
--   biblioteca_dobrar_pt(texto)      NFC, minúsculas e dobra de acentos por translate (24 letras). Serve só para
--                                    comparar igualdade (palavras genéricas, disciplina e nível); não é usada no índice.
--   biblioteca_tsvector_pt(texto)    to_tsvector('pg_catalog.portuguese', biblioteca_preparar_pt(texto)), com os acentos dos
--                                    LEXEMAS dobrados em seguida (pelo texto do tsvector, preservando posições e pesos).
--   biblioteca_vetor_pt_v2(...)      mesma assinatura, mesma estrutura e mesmos pesos (A, A, B, C, D) de
--                                    biblioteca_vetor_pt, usando biblioteca_tsvector_pt em cada bloco.
--
-- Exigências e cuidados:
--   * PostgreSQL 13 ou superior (normalize) e banco em UTF-8 (SHOW server_encoding); em outra codificação o PostgreSQL
--     recusa a chamada com erro.
--   * lower() depende do agrupamento (collation) do banco e as funções são declaradas IMMUTABLE. Se o agrupamento padrão do
--     banco mudar, o índice biblioteca_busca_pt2_gin deve ser refeito.
--   * A construção do índice bloqueia escritas em biblioteca_publicacoes enquanto durar (CREATE INDEX sem CONCURRENTLY).
--   * Alterar o corte ou qualquer regra exige novas funções e novo índice, porque o índice é construído sobre o resultado.
--
-- Limitações conhecidas:
--   * mae (sem til, 3 letras) não se une a mãe; maos e maes (4 letras, sem til) não se unem a mãos e mães;
--   * a regra de singular -ao (passos 5 e 6) assume que toda palavra terminada em ao sem til é -ão;
--   * palavras com dígito colado ao início (3operacoes) não são tratadas, porque o início da palavra não é um limite;
--   * a regra de plural lê verbos como pões (de pôr) como plural de pão.
--
-- Retorno (se a migração for aplicada e depois descartada, e nada usar a v2):
--   DROP INDEX public.biblioteca_busca_pt2_gin;
--   DROP FUNCTION public.biblioteca_vetor_pt_v2(text, text[], text, text, text, text[]);
--   DROP FUNCTION public.biblioteca_tsvector_pt(text);
--   DROP FUNCTION public.biblioteca_dobrar_pt(text);
--   DROP FUNCTION public.biblioteca_preparar_pt(text);

CREATE FUNCTION public.biblioteca_preparar_pt(texto text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            translate(lower(normalize(texto, NFC)), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'áàâãäéèêëíìîïóòôõöúùûüçñ'),
              '(^|[^a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])([a-zçñáàâãäéèêëíìîïóòôõöúùûü]+)coes(?![a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])',
              '\1\2ção', 'g'),
            '(^|[^a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])([a-zçñáàâãäéèêëíìîïóòôõöúùûü]{2,})(oes|aes|aos)(?![a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])',
            '\1\2ão', 'g'),
          '(ões|ães|ãos)(?![a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])',
          'ão', 'g'),
        '(^|[^a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])([a-zçñáàâãäéèêëíìîïóòôõöúùûü]+)cao(?![a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])',
        '\1\2ção', 'g'),
      '(^|[^a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])([a-zçñáàâãäéèêëíìîïóòôõöúùûü]+)ao(?![a-zçñáàâãäéèêëíìîïóòôõöúùûü0-9])',
      '\1\2ão', 'g')
$$;

CREATE FUNCTION public.biblioteca_dobrar_pt(texto text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT translate(
    translate(lower(normalize(texto, NFC)), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'áàâãäéèêëíìîïóòôõöúùûüçñ'),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;

CREATE FUNCTION public.biblioteca_tsvector_pt(texto text) RETURNS tsvector
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT translate(
    to_tsvector('pg_catalog.portuguese', public.biblioteca_preparar_pt(texto))::text,
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')::tsvector
$$;

CREATE FUNCTION public.biblioteca_vetor_pt_v2(
  titulo text, objetivos text[], disciplina text, nivel text,
  descricao text, instrucoes text[]
) RETURNS tsvector
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT setweight(public.biblioteca_tsvector_pt(titulo), 'A')
      || setweight(public.biblioteca_tsvector_pt(array_to_string(objetivos, ' ')), 'A')
      || setweight(public.biblioteca_tsvector_pt(disciplina || ' ' || nivel), 'B')
      || setweight(public.biblioteca_tsvector_pt(descricao), 'C')
      || setweight(public.biblioteca_tsvector_pt(array_to_string(instrucoes, ' ')), 'D')
$$;

CREATE INDEX biblioteca_busca_pt2_gin ON public.biblioteca_publicacoes
USING gin (public.biblioteca_vetor_pt_v2(titulo, objetivos, disciplina, nivel, descricao, instrucoes))
WHERE retirada_em IS NULL;
