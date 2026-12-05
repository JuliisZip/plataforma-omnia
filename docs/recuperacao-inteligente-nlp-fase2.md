# Recuperação inteligente em português — fase 2

## Revisão do ponto de recuperação

Branch feat/omnia-mvp-completion inicialmente limpa em 8c724d757ee9d5b7abcfa476cb8ba9b728b12fad. O GET /api/biblioteca/publicacoes aceita busca por substring em título, descrição, disciplina, nível e crédito, com filtros opcionais de disciplina, nível e favoritos pessoais. Ordena por data e ID, com 20 fichas por página. A ficha individual usa o mesmo predicado de vigência. Aluno e professor acessam a biblioteca global; o contexto escolar importa para atos docentes e para a indicação de retirada. Consulta vazia deve continuar usando a listagem anterior. A recuperação proposta lê apenas os campos pedagógicos públicos e mantém os créditos para exibição. Não há coluna de palavras-chave internas.

## Décima migração autorizada

O índice existente ordena episódios por data. Para pesquisar o corpus global com termos em português, um LIMIT restringe a saída, mas sem índice lexical o servidor pode calcular um vetor por publicação em cada consulta. O índice GIN de expressão permite selecionar candidatos por lexemas. O ranqueamento e o limiar dependerão da calibração independente do índice. A função usa a configuração portuguesa explicitamente e recebe somente texto e arrays de texto, de conversão estável. Mudanças futuras de normalização ou de dicionário exigem revisão do índice. [Índices textuais no PostgreSQL 17](https://www.postgresql.org/docs/17/textsearch-tables.html)

**DER físico.** BibliotecaPublicacoes mantém a PK id, seus vínculos certificados e as seis colunas pedagógicas já existentes. Cada publicação aberta contribui com um vetor lógico para um único índice invertido. As relações com BibliotecaOrigens e BibliotecaFavoritos mantêm as cardinalidades anteriores. O catálogo externo é um manifesto revisado no repositório, independente dos registros escolares. O histórico editorial usa o versionamento do manifesto. A proposta acrescenta uma função e um índice parcial, sem novas tabelas, colunas, FKs ou extensões.

```sql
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
```

**Preservação e ensaio.** Procedimento do ensaio autorizado, em PostgreSQL 17 descartável. Restaurar primeiro um dump de teste com as nove migrações, guardar contagem e assinatura de cada uma das 24 tabelas, executar o DDL e comparar novamente. Verificar pg_index, pg_get_indexdef, volatilidade da função e expressão usada pela consulta. Com corpus representativo, comparar EXPLAIN (ANALYZE, BUFFERS) antes e depois. Conferir retirada, suspensão e encerramento de vínculo em consultas novas. Validar restore em instância separada, incluindo função e índice. Para desfazer o ensaio, retornar ao snapshot anterior; a remoção isolada do índice seguida da função também é possível se nenhuma versão da API depender deles. O índice parcial não expressa vigência temporal nem estado da escola: revalidar a autorização na mesma consulta que retorna os itens.

## Catálogo externo inicial

Duas fichas de matemática para o sexto ano foram verificadas diretamente nos PDFs oficiais da OBMEP. São referências gratuitas para abrir na origem. O catálogo não reproduz os PDFs e não concede licença de adaptação. Procedência editorial e aprovação por psicólogo do Omnia são classificações distintas.

## Protocolo técnico preliminar

O arquivo server/tests/fixtures/recuperacao-pt.json fixa nove fichas pedagógicas sintéticas, 15 consultas de calibração e 30 de avaliação. Os códigos M, P e E identificam matemática, língua portuguesa e estratégias de aprendizagem. Cada par contém consulta e alvo técnico esperado. As classes externo, vazio e reformular distinguem a existência de referência externa, a insuficiência do acervo e a falta de intenção pesquisável. O erro ortográfico deliberado permite medir uma falha de cobertura. Essas expectativas editoriais preliminares não são julgamentos de professores ou psicólogos. Revisar relevância de todos os pares antes de alegações acadêmicas. Com um único positivo rotulado por consulta interna, o máximo observável de Precision@3 com denominador fixo é 1/3; ampliar corpus e julgamentos antes de avaliar a meta 0,80. Não ajustar limiares aos 30 casos reservados.

## Implementação e validação em 1º de dezembro de 2026

O POST /api/biblioteca/pesquisa recebe texto no corpo, filtros de disciplina e nível, favorito pessoal e página. A interface aguarda 250 ms, cancela a busca superada e anuncia carregamento, erro, reformulação ou resultado. Pesquisa em branco continua na listagem cronológica. O backend usa parâmetros vinculados e limita texto a 200 caracteres. O cliente acessa somente o Omnia durante a busca. A navegação para a fonte depende de ação do usuário, com política sem referrer. O catálogo local não oferece cópia nem distribuição de material externo.

O PostgreSQL tokeniza em português, remove stopwords e radicaliza termos; a aplicação uniformiza espaços, caixa e composição Unicode NFC. Não há extensão unaccent nem correção ortográfica. A grafia sem acentos pode coincidir em parte pelos demais lexemas; não há garantia de equivalência. A normalização preserva o texto para apresentação. O vetor pondera título e objetivos (A), disciplina e nível (B), descrição (C) e instruções públicas (D). A regra admite candidatos com pelo menos metade dos lexemas distintos, ordena por ts_rank_cd e desempata pelo UUID. O limiar de cobertura foi selecionado nas 15 consultas de calibração. Nem o escore nem a cobertura são probabilidades. Filtros obrigatórios e vigência são aplicados no SQL antes da paginação. A existência de interno adequado em outra página impede substituir uma página vazia por referências externas. Favoritos pessoais nunca acionam catálogo externo.

**Imutabilidade.** A configuração regconfig é explícita e o search_path da função é fixo. A função polimórfica array_to_string tem volatilidade geral estável porque a representação de alguns tipos depende da sessão. Nesta assinatura os elementos são exclusivamente text, cuja saída não depende de fuso ou formato de datas. O separador é constante. A imutabilidade vale com a configuração e os arquivos de dicionário portugueses administrados como parte da instalação; alterações ao dicionário exigem reconstrução do índice. O catálogo confirmou a função com provolatile=i e o índice de expressão GIN com o predicado aprovado.

**Banco de ensaio.** O SQL reproduzido acima foi aplicado a uma base vazia após as nove migrações, com seed fictício. Em outra base foram recriados o histórico legado e os episódios de publicação, retirada, suspensão, derivação e encerramento de vínculo da suíte da biblioteca. As assinaturas de todas as linhas e contagens das 24 tabelas coincidiram antes e depois da décima migração. O comparador Prisma apresentou as quatro diferenças conhecidas de defaults de colunas geradas. Não se aplicou SQL do comparador. EXPLAIN e EXPLAIN ANALYZE, após ANALYZE na tabela legada de seis episódios, escolheram Seq Scan, com seis linhas filtradas e tempo de execução de 0,844 ms para o termo “cores”. Não foram desativados planos sequenciais. Este ensaio confirma o plano em corpus pequeno; não estima o ganho do GIN em produção.

## Experimento reproduzível

Execute `node scripts/avaliar-recuperacao.mjs` a partir de server, com DATABASE_URL apontando para banco local descartável terminado em _test e as dez migrações aplicadas. O script usa tabela temporária de sessão. O corpus contém 14 fichas internas sintéticas e três referências externas disponíveis. A ampliação incluiu materiais que atendem a dois objetivos (mapa narrativo, roteiro de tarefas e diagramas de porções), além de distratores de rimas e perímetro. Os rótulos técnicos e a divisão 15/30 foram fixados antes das medições. No JSON, cada alvo interno e os IDs em relacionados definem exatamente os relevantes por consulta. Os alvos M1, M2, P1, P2, E1 e E3 têm dois relevantes; M3, P3 e E2 têm um. Cada um aparece duas vezes no teste final. As outras 12 consultas têm zero relevantes internos; cinco têm referência externa esperada. A meta preliminar de P@3 de 0,80 excede o teto macro de 0,556 mesmo para um ranking ideal.

A comparação usa os mesmos documentos, textos e julgamentos. Literal procura a sequência inteira após tokenização; FTS usa cobertura e ranqueamento ponderado; TF-IDF usa frequência bruta, IDF suavizado e cosseno. Literal percorre o texto de cada ficha; TF-IDF pré-calcula os vetores e percorre o corpus por consulta; FTS pode usar listas invertidas e pontua os candidatos. Para cada método, a calibração maximiza nDCG + recuperação externa adequada − acionamento indevido, com desempate pelo maior limiar. P@3 usa denominador três; Recall@3 usa o total de relevantes, nDCG usa ganho binário e desconto logarítmico, MRR usa a primeira posição relevante e Hit indica qualquer acerto. As médias dessas cinco métricas usam as 18 consultas com relevantes internos. Indevido é a proporção dessas 18 encaminhadas ao catálogo. Adequado mede encontro da referência esperada nas cinco externas. Cobertura é a proporção das 30 com ao menos um resultado. Latência é a média local incluindo pré-processamento da consulta, pesquisa e transporte SQL quando usado; não inclui inicialização, carregamento do corpus ou renderização. Uma passagem por consulta, vetores TF-IDF em memória e base pequena limitam a comparação de tempos.

| Método | Limiar próprio | P@3 | R@3 | nDCG@3 | MRR@3 | Hit@3 | Externo indevido | Externo adequado | Cobertura | Média ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| literal | 1.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 2.837 |
| fts | 0.500 | 0.444 | 0.806 | 0.812 | 0.917 | 0.944 | 0.000 | 0.600 | 0.700 | 3.383 |
| tfidf | 0.150 | 0.426 | 0.750 | 0.764 | 0.861 | 0.889 | 0.000 | 0.400 | 0.733 | 1.857 |

Recomendação para o MVP: FTS. Nesta amostra teve maior nDCG, Hit e recuperação externa adequada. TF-IDF teve menor latência neste comparador em memória. O resultado externo de 3/5 e a fragilidade diante de erros de grafia merecem revisão com corpus maior e julgamentos independentes. A amostra não valida eficácia pedagógica. O eduCAPES acrescenta um guia de leitura da UENP aos dois materiais da OBMEP; autoria, condições e datas estão no manifesto. A cobertura externa de estratégias de aprendizagem permanece pendente. [Guia de leitura da UENP](https://educapes.capes.gov.br/bitstream/capes/1179618/2/Adriana%20Cristina%20dos%20Reis%20Silva.pdf)


## Regressão, acessibilidade e recuperação

19 testes unitários e de contratos, 39 HTTP/PostgreSQL e 11 Playwright aprovados (69 no total, incluindo dois novos testes de integração). O navegador também verificou reformulação, foco no link externo e política de referência. A execução de 46 varreduras axe-core teve zero violações automáticas. Inconclusivos por número de varreduras: label-content-name-mismatch 40, color-contrast 15 e aria-prohibited-attr 2. O cenário a 320 pixels e as preferências ampliadas permanecem na regressão; não equivale a homologação com tecnologia assistiva. Builds e tipos passaram. Prisma validate/generate passaram. Lint sem erros e três avisos preexistentes de Fast Refresh. Git diff --check e fsck concluídos.

O dump pós-regressão foi restaurado em instância PostgreSQL independente. As 24 tabelas coincidiram por contagem e assinatura do conteúdo ordenado. A restauração preservou a função imutável, a definição do índice parcial GIN, as 22 FKs compostas institucionais, as quatro exclusões temporais e as quatro colunas geradas. Nenhuma consulta de aplicação foi enviada a serviços externos.

As quatro auditorias npm detectaram cross-spawn na faixa 7.0.0–7.0.6 com gravidade crítica (GHSA-ghv9-86vm-4v8m) nas árvores completas do cliente e do servidor e na árvore de produção do servidor. O cliente de produção reportou zero vulnerabilidades. A ocorrência identifica exposição na árvore de dependências; a exploração na aplicação não foi avaliada. Os dois lockfiles permanecem certificados e a atualização depende de autorização.

## Arquivos e consolidação proposta

- client/src/pages/comum/BibliotecaPage.tsx
- client/tests/biblioteca.spec.ts
- docs/matriz-rastreabilidade-requisitos-tcc.md
- docs/recuperacao-inteligente-nlp-fase2.md
- server/prisma/migrations/202612010001_busca_pt/migration.sql
- server/scripts/avaliar-recuperacao.mjs
- server/src/modules/biblioteca/biblioteca.routes.ts
- server/src/modules/biblioteca/catalogo-externo.json
- server/src/modules/biblioteca/pesquisa.ts
- server/tests/biblioteca.integration.test.ts
- server/tests/fixtures/recuperacao-pt.json
- server/tsconfig.json

1. feat(db): indexar os campos pedagógicos públicos em português
2. feat(biblioteca): recuperar publicações relevantes e referências externas locais
3. test(nlp): comparar algoritmos e validar visibilidade e navegação
4. docs: registrar os ensaios e as limitações acadêmicas

## Encerramento da pendência de cross-spawn

A resolução transitiva 7.1.2 nos dois lockfiles eliminou as ocorrências reportadas pelas quatro auditorias após npm ci. A regressão repetiu os 69 testes e as 46 varreduras, e a reexecução experimental preservou as métricas de qualidade. A contraprova independente da substring e os resultados anteriores e posteriores estão no [relatório corretivo](seguranca-dependencias-nlp-fase2.md). A certificação independente da fase permanece pendente.
