# Recuperação de materiais em português

**Decisão preliminar:** implementar e avaliar recuperação lexical local antes de considerar um provedor ou modelo semântico. Nesta proposta, “externo” descreve a procedência do material. A busca consulta metadados revisados no próprio Omnia. O navegador só visita o site de origem quando o docente escolhe abrir um resultado. A adequação dessa definição ao objetivo acadêmico depende do memorial.

## Pipeline e contrato

1. Professor autenticado escolhe a escola e informa termos pedagógicos e, opcionalmente, disciplina e nível. Orientar a pesquisar o objetivo, por exemplo “comparar frações”, sem nomes, turmas ou informações clínicas. Limitar tamanho, número de termos e paginação. Normalizar Unicode, caixa e espaços de forma idêntica no documento e na consulta. Não exigir remoção de acentos na primeira versão: medir explicitamente a grafia sem acentos. Conservar o texto pedagógico original em exibição.
2. Selecionar somente versões próprias validadas ou compartilhamentos ativos da escola autorizada, deduplicando por versão. Filtrar elegibilidade antes de computar resultados, totais, sugestões ou estatísticas de corpus. Indexar título, objetivos, disciplina e descritores revisados; excluir campos de alunos, notas privadas e pareceres. Tokenização e redução a lexemas conforme configuração portuguesa. Avaliar o efeito das stopwords sobre frases como “sem leitura em voz alta”; restrições críticas podem exigir filtro explícito, pois termos frequentes ou negações podem se perder.
3. Primeira candidata: PostgreSQL 17 com campos ponderados (título e objetivos acima da descrição), consulta parametrizada por plainto_tsquery e ranking ts_rank_cd. A busca conjuntiva é conservadora; comparar com geração de candidatos por termos significativos seguida de exigência de cobertura. Fixar critério de desempate por ID da versão e paginação estável. Usar índice GIN para o vetor e índice institucional para a elegibilidade. A configuração textual deve ser explícita tanto na construção do vetor quanto na consulta. [Controles de busca, PostgreSQL 17](https://www.postgresql.org/docs/17/textsearch-controls.html) · [Índices de busca, PostgreSQL 17](https://www.postgresql.org/docs/17/textsearch-indexes.html)
4. Definir cobertura como a fração dos lexemas distintos da consulta encontrados nos campos indexados. Para documentos que passam os filtros obrigatórios, aceitar como interno adequado apenas se cobertura ≥ C e pontuação ≥ T. Fixar C/T com o conjunto de calibração e a configuração versionada do ranking; a pontuação não é uma probabilidade. Se houver ao menos um interno adequado, retornar os internos adequados. Se nenhum atender, consultar o catálogo externo local com seus próprios critérios calibrados. Se nada atender, retornar estado vazio com opção de reformular. Consulta vazia/apenas stopwords pede reformulação sem fallback. Falha de banco ou autorização apresenta erro próprio; não equivale a ausência de material.
5. POST /api/recuperacao/consultas recebe texto e filtros no corpo. Não grava histórico. Resposta proposta: estado interno, referencia_externa, sem_resultados ou reformular; itens paginados com ID, título, tipo, crédito, origem e explicação breve dos campos relevantes. Na UI docente, distinguir “Atividade validada” e “Referência externa revisada”. A referência não pode ser distribuída diretamente ao aluno. Um docente pode produzir atividade própria respeitando a licença e submetê-la à curadoria normal. Resultados e motivo do fallback acessíveis por teclado e status textual; preservar foco e descartar resposta tardia após troca de contexto.

## Escolha do método

| Alternativa | Hipótese a testar e custo |
|---|---|
| Filtro por campo e correspondência literal | Linha de base reproduzível, fácil de explicar; tende a perder flexões e inversões de ordem. Usar o mesmo corpus e filtros da busca candidata. |
| Full-text search em português | Usa a infraestrutura existente, sem API paga. Trata variações morfológicas segundo o dicionário. Não resolve automaticamente sinônimos, negações ou diferenças conceituais. Examinar lexemas das consultas de referência. |
| TF-IDF e similaridade de cosseno | Comparador offline. Tokenizar e normalizar; peso proposto tf × (1 + log((N+1)/(df+1))); ordenar pelo produto escalar de vetores normalizados. Vetor vazio pede reformulação. Calcular IDF em corpus autorizado e congelado para evitar dependência de dados de outra instituição. Maior custo de atualização e explicação. |
| Sinônimos pedagógicos ou representação semântica local | Avaliar somente se análise de erros revelar perda recorrente. Vocabulário revisado por especialistas é menor e rastreável; embeddings exigem modelo, licença, recursos e nova certificação. Não há evidência atual que justifique esse custo. |

## Catálogo, indexação e privacidade

Proposta de dados para revisão posterior: fontes_externas (UUID, organização, domínio HTTPS permitido, política de uso, estado, responsável e data de revisão) e materiais_externos (UUID, fonte FK, URL canônica única por fonte, autoria creditada, título, resumo editorial, nível, língua, disciplina, condição de uso, data da verificação, revisor e estado). Um registro sem autoria atribuível, revisão ou condição de uso esclarecida fica fora do índice operacional. Manter distinção entre permissão para referenciar e permissão para copiar/adaptar. Proposta mínima: manifesto versionado revisado pela equipe e importação controlada. Sem CRUD público do catálogo. Separar dados públicos editoriais de qualquer conteúdo escolar; se houver seleção editorial específica por escola no futuro, exigir relação explícita de visibilidade.

O eduCAPES é candidato multidisciplinar para o catálogo. A CAPES descreve um acervo com diferentes condições de disponibilização. Para cada item candidato, conferir a ficha de origem, autoria, licença ou autorização específica, URL final e pertinência ao nível escolar. Registrar separadamente o direito de referenciar e o de adaptar. Nenhum item foi importado ou homologado nesta fase. [Descrição oficial do eduCAPES](https://educapes.capes.gov.br/redirect?action=about)

O Portal da OBMEP, mantido no domínio do IMPA, é **uma fonte candidata para matemática**, sujeita à homologação de cada URL, autoria, faixa escolar, acessibilidade, exigência de login e termos. Nenhum material desse portal foi incluído, rotulado ou avaliado nesta entrega. A equipe deverá indicar fonte complementar se o corpus precisar abranger outras disciplinas. [Portal da OBMEP](https://portaldaobmep.impa.br/)

Índice interno por versão autorizável, atualizado ao aprovar, publicar ou retirar. Se usar projeção materializada, atualizar na mesma transação ou revalidar o registro operacional antes de cada retorno; índice atrasado nunca concede visibilidade. Índice externo inclui somente registros ativos e revisados. Mudança de URL ou licença suspende a ficha até nova revisão. Ao iniciar, conferir manualmente os links e registrar data e resultado. Evitar scraping e downloads externos no caminho da consulta. Os custos iniciais são curadoria, armazenamento local e tempo de avaliação; nenhuma chave de API prevista.

O servidor não encaminha o texto a terceiros, não o inclui em URLs ou logs, não produz perfil de aluno e não apresenta consultas de outros usuários. Retornar somente URL editorial cadastrada, sem anexar termos ou identificadores. Abrir link por ação explícita com política sem referrer. Explicar que o navegador então estabelece conexão com o domínio externo. Não registrar histórico de cliques individuais. O conjunto de avaliação usa somente consultas fictícias.

## Protocolo de qualidade antes da implementação definitiva

Exemplos de consultas **de referência propostas**, sem materiais ou julgamentos pré-atribuídos:

| Consulta ou par | Fenômeno a investigar |
|---|---|
| “comparar frações com desenhos” / “comparação de frações com desenho” | Flexão, derivações e correspondência de objetivo |
| “fracoes equivalentes” / “frações equivalentes” | Perda por acentuação |
| “ordenar acontecimentos de uma narrativa” / “sequência de eventos de uma história” | Paráfrase e vocabulário |
| “sequência de figuras”, com filtros de nível diferentes | Adequação ao nível e filtros obrigatórios |
| “atividade sem leitura em voz alta” | Negação e risco de candidato lexicalmente parecido, mas inadequado |
| “de e para”, consulta vazia | Reformulação sem exibir recomendação arbitrária |
| “comparar perímetros de polígonos” | Repetir com corpus controlado contendo interno relevante, somente externo relevante e nenhum relevante |
| Mesma consulta em escolas A e B | Isolamento de itens, totais, explicações e decisão de fallback |

Congelar snapshot de corpus, julgamentos e configuração. Dois avaliadores pedagógicos classificam os candidatos independentemente (0 irrelevante, 1 parcialmente útil, 2 atende ao objetivo); resolver divergências e guardar justificativa. Em corpus pequeno, julgar todos os itens elegíveis para que o denominador de recall seja conhecido. Separar calibração de teste por intenção: paráfrases do mesmo objetivo permanecem na mesma partição. Comparar literal, FTS e TF-IDF no mesmo teste. Registrar tamanho da amostra, versão, pesos, limiares, empates e latência; não otimizar no conjunto de teste.

Medir precisão nos três primeiros (posições faltantes contam zero), recall@3 entre os documentos julgados relevantes, e nDCG@3 para qualidade da ordem graduada. Definir relevante como nota 2 para precisão/recall. Informar separadamente consultas sem relevantes, em que recall ou nDCG podem ser indefinidos. Medir **fallback indevido** entre consultas com interno relevante e **retenção indevida no interno** entre consultas sem interno relevante. Avaliar também a qualidade do resultado externo no subconjunto acionado e a capacidade de retornar vazio. Apresentar contagens e denominadores; amostras pequenas não sustentam generalização. Fixar metas com a orientação antes de medir; não há resultados experimentais nesta fase.

## Critérios de entrega e dependências

Exigir ausência de itens fora do escopo em toda resposta, prioridade dos internos adequados, distinção da fonte, reprodução da ordem e do fallback em snapshot fixo, nenhuma requisição externa durante a busca e recuperação acessível de falhas. Testar consulta sem lexemas, caracteres acentuados, empates, fonte retirada, troca de escola com requisição pendente e indisponibilidade do banco. Validar teclado e reflow, preservando os 60 testes e as 40 varreduras. Sequência: homologar corpus, termos e métrica → estabelecer linha de base → calibrar FTS → comparar no conjunto reservado → integrar endpoint e UI → certificar. Complexidade média para corpus/FTS e alta para avaliação editorial e expansão semântica. Nenhuma fonte, dependência ou serviço foi contratado.
