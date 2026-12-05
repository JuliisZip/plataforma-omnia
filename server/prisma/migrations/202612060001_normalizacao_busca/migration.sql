-- 12ª migração: busca em português tolerante a acento e plural (vetor v2 guardado em coluna gerada).
--
-- ATENÇÃO: esta migração ALTERA uma tabela existente. O ALTER TABLE ... ADD COLUMN ... GENERATED ALWAYS AS (...) STORED
-- reescreve biblioteca_publicacoes inteira (calcula o vetor de cada linha, inclusive das retiradas) e mantém um bloqueio de acesso
-- exclusivo (ACCESS EXCLUSIVE) na tabela até o fim da reescrita: leituras e escritas esperam. Em seguida, o CREATE INDEX (sem
-- CONCURRENTLY) bloqueia escritas enquanto o índice é construído. O tempo cresce com o número de publicações (medido em ensaio:
-- cerca de 1,9 ms por linha para calcular o vetor v2).
--
-- Fora isso, a migração não altera o comportamento do Omnia: nada passa a usar a coluna vetor_busca nem a v2 até que o código da
-- aplicação seja trocado (outra etapa, com outra aprovação). NÃO remove nem altera a função biblioteca_vetor_pt, o índice
-- biblioteca_busca_pt_gin nem qualquer outro objeto existente, salvo a coluna acrescentada à tabela e a função de gatilho 
-- impedir_mutacao_biblioteca, que é substituída (ver abaixo). Não instala extensão e não grava dado (a coluna é calculada).
--
-- MOTIVO DA COLUNA. O vetor v2 é caro de calcular (as regras de acento e plural são várias expressões regulares). Medido com a v2
-- calculada por expressão, o p95 da busca com 1.000 publicações foi de 1.854 ms, contra 250 ms da busca antiga: o vetor era
-- recalculado por candidata, no filtro de cobertura e na ordenação por ts_rank_cd. Guardado em coluna, o vetor é calculado na
-- escrita, uma vez, e a leitura só o lê. A coluna é calculada ao gravar a linha; se o UPDATE de retirada_em (retirada e suspensão de
-- publicação) a recalcula é medido na etapa de aplicação, e esta migração não afirma nada a respeito.
--
-- MOTIVO DA SUBSTITUIÇÃO DO GATILHO. A função de gatilho impedir_mutacao_biblioteca (nascida na migração 202611300001_biblioteca_global,
-- usada pelos gatilhos proteger_publicacao e proteger_origem) autoriza o UPDATE que só preenche retirada_em comparando a linha inteira, sem
-- retirada_em, antes e depois: (to_jsonb(OLD) - 'retirada_em') = (to_jsonb(NEW) - 'retirada_em'). Com a coluna gerada, num BEFORE UPDATE a
-- coluna vetor_busca da linha nova ainda não foi calculada, a linha nova difere da antiga e a retirada e a suspensão de publicação seriam
-- recusadas. A função é substituída (CREATE OR REPLACE) com o corpo original, mudando SOMENTE as duas comparações, que passam a excluir
-- também vetor_busca dos dois lados: (to_jsonb(OLD) - 'retirada_em' - 'vetor_busca') e (to_jsonb(NEW) - 'retirada_em' - 'vetor_busca').
-- Qualquer alteração de outra coluna continua bloqueada. Em biblioteca_origens, que também usa a função e não tem essa coluna, a
-- exclusão de uma chave ausente não tem efeito (e a comparação só é feita para biblioteca_publicacoes).
--
-- MOTIVO DO DESENHO DO VETOR. O stemmer português do PostgreSQL só reconhece os sufixos -ção, -ções e -ão quando eles trazem o acento:
-- comparação vira o lexema compar, o mesmo de comparar. Se os acentos fossem dobrados ANTES do stemmer, comparacao viraria
-- comparaca e perderia a ligação com o verbo. Por isso a ordem é: restaurar o que falta (til e cedilha de palavras escritas sem
-- acento), aplicar o stemmer e só então dobrar os acentos dos LEXEMAS.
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
--                                    comparar igualdade (palavras genéricas, disciplina e nível); não é usada na coluna nem no índice.
--   biblioteca_tsvector_pt(texto)    to_tsvector('pg_catalog.portuguese', biblioteca_preparar_pt(texto)), com os acentos dos
--                                    LEXEMAS dobrados em seguida (pelo texto do tsvector, preservando posições e pesos).
--   biblioteca_vetor_pt_v2(...)      mesma assinatura, mesma estrutura e mesmos pesos (A, A, B, C, D) de
--                                    biblioteca_vetor_pt, usando biblioteca_tsvector_pt em cada bloco.
--
-- Objetos de tabela:
--   biblioteca_publicacoes.vetor_busca    coluna tsvector GERADA e ARMAZENADA: biblioteca_vetor_pt_v2(titulo, objetivos, disciplina,
--                                         nivel, descricao, instrucoes). Aceita NULL por construção do tipo, mas as seis colunas de que
--                                         depende são NOT NULL, então nunca é NULL. Não pode ser escrita diretamente.
--   biblioteca_busca_pt2_gin              índice GIN parcial sobre vetor_busca, com o mesmo predicado do índice atual (retirada_em IS NULL).
--   impedir_mutacao_biblioteca()          função de gatilho SUBSTITUÍDA (mesma assinatura, linguagem plpgsql e atributos); só as duas
--                                         comparações de linha inteira mudam, como descrito acima.
--
-- Exigências e cuidados:
--   * PostgreSQL 13 ou superior (normalize) e banco em UTF-8 (SHOW server_encoding); em outra codificação o PostgreSQL
--     recusa a chamada com erro.
--   * lower() depende do agrupamento (collation) do banco e as funções são declaradas IMMUTABLE. Se o agrupamento padrão do
--     banco mudar, a coluna vetor_busca e o índice biblioteca_busca_pt2_gin devem ser refeitos.
--   * Alterar o corte ou qualquer regra exige novas funções, nova coluna e novo índice, porque o valor guardado é o resultado.
--   * A coluna aumenta o tamanho de cada linha de biblioteca_publicacoes (um tsvector por publicação).
--
-- Limitações conhecidas:
--   * mae (sem til, 3 letras) não se une a mãe; maos e maes (4 letras, sem til) não se unem a mãos e mães;
--   * a regra de singular -ao (passos 5 e 6) assume que toda palavra terminada em ao sem til é -ão;
--   * palavras com dígito colado ao início (3operacoes) não são tratadas, porque o início da palavra não é um limite;
--   * a regra de plural lê verbos como pões (de pôr) como plural de pão.
--
-- Retorno (se a migração for aplicada e depois descartada, e nada usar a v2), nesta ordem:
--   DROP INDEX public.biblioteca_busca_pt2_gin;
--   ALTER TABLE public.biblioteca_publicacoes DROP COLUMN vetor_busca;
--   -- restaurar o corpo original do gatilho (como na migração 202611300001_biblioteca_global):
--   CREATE OR REPLACE FUNCTION impedir_mutacao_biblioteca() RETURNS trigger
--   LANGUAGE plpgsql AS $$
--   BEGIN
--     IF TG_TABLE_NAME = 'biblioteca_publicacoes' AND TG_OP = 'UPDATE' THEN
--       IF OLD.retirada_em IS NULL AND NEW.retirada_em IS NOT NULL
--          AND (to_jsonb(OLD) - 'retirada_em') = (to_jsonb(NEW) - 'retirada_em') THEN
--         RETURN NEW;
--       END IF;
--     END IF;
--     RAISE EXCEPTION 'Registro histórico protegido';
--   END;
--   $$;
--   DROP FUNCTION public.biblioteca_vetor_pt_v2(text, text[], text, text, text, text[]);
--   DROP FUNCTION public.biblioteca_tsvector_pt(text);
--   DROP FUNCTION public.biblioteca_dobrar_pt(text);
--   DROP FUNCTION public.biblioteca_preparar_pt(text);
--   (o DROP COLUMN não reescreve a tabela; só as funções que a coluna usa não podem ser removidas antes dela)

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

-- Gatilho de proteção: corpo ORIGINAL (migração 202611300001_biblioteca_global), com a única mudança nas duas comparações de linha.
CREATE OR REPLACE FUNCTION impedir_mutacao_biblioteca() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'biblioteca_publicacoes' AND TG_OP = 'UPDATE' THEN
    IF OLD.retirada_em IS NULL AND NEW.retirada_em IS NOT NULL
       AND (to_jsonb(OLD) - 'retirada_em' - 'vetor_busca') = (to_jsonb(NEW) - 'retirada_em' - 'vetor_busca') THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Registro histórico protegido';
END;
$$;

ALTER TABLE public.biblioteca_publicacoes
  ADD COLUMN vetor_busca tsvector
  GENERATED ALWAYS AS (public.biblioteca_vetor_pt_v2(titulo, objetivos, disciplina, nivel, descricao, instrucoes)) STORED;

CREATE INDEX biblioteca_busca_pt2_gin ON public.biblioteca_publicacoes
USING gin (vetor_busca)
WHERE retirada_em IS NULL;
