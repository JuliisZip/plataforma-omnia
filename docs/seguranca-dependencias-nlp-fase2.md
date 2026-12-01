# Segurança das dependências de recuperação textual

## Diagnóstico e correção de 1º de dezembro de 2026

O npm identificou uma vulnerabilidade crítica de injeção de comando ao iniciar arquivos de lote no Windows com argumentos sujeitos a influência externa. O identificador é CVE-2026-137199 / GHSA-ghv9-86vm-4v8m (CWE-78). O aviso abrange versões anteriores a 6.0.7 e a faixa de 7.0.0 até antes de 7.1.0. As primeiras correções dessas linhas são 6.0.7 e 7.1.0. [Aviso oficial](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

| Árvore examinada | Caminho instalado antes da correção | Críticas antes → depois |
|---|---|---:|
| Frontend completo | ESLint 9.39.5 → cross-spawn 7.0.6 | 1 → 0 |
| Frontend de produção | Pacote presente apenas no desenvolvimento | 0 → 0 |
| Backend completo | Prisma 7.10.1 → @prisma/dev 0.24.17 → foreground-child 3.3.1 → cross-spawn 7.0.6 | 1 → 0 |
| Backend de produção | O cliente Prisma de produção declara prisma como peer opcional; a resolução registrada inclui a cadeia acima também em omit=dev | 1 → 0 |

A inspeção das árvores (npm ls --all e npm explain) mostrou o intervalo ^7.0.6 nos dois consumidores imediatos. A resolução 7.1.2 satisfaz ambos e exige Node >=8, atendido pelo projeto. O comando direcionado npm update cross-spawn --package-lock-only atualizou exatamente três valores em cada lockfile: versão, URL do tarball e integridade. Os manifests e as versões dos consumidores permaneceram idênticos. npm ci reinstalou ambas as árvores. npm ls confirmou 7.1.2 nos mesmos caminhos. As quatro auditorias JSON após a instalação reportaram zero em todas as severidades. [Metadados oficiais de 7.1.2](https://registry.npmjs.org/cross-spawn/7.1.2)

A superfície relevante é a execução de ferramentas Node no Windows, inclusive em desenvolvimento e automação. A busca nos diretórios de código da aplicação não identificou chamadas diretas a cross-spawn ou child_process. O processamento de termos usa PostgreSQL local e parâmetros vinculados. A presença do pacote no grafo de produção do servidor justificava corrigir a resolução; a análise estática não demonstrou uma rota HTTP explorável. A avaliação foi defensiva e não executou cargas de exploração.

## Interpretação do comparador literal

O comparador congelado verifica a substring correspondente à frase inteira após normalização NFC, minúsculas, tokenização e junção por um espaço. A consulta passa também pelo controle comum de informatividade. A ficha experimental combina título, palavras-chave externas, descrição, disciplina e nível. No endpoint cronológico certificado, a substring é aplicada diretamente após lower ao título, descrição, disciplina, nível e crédito, sem reordenar palavras; paginação por data e UUID e filtro de favoritos pertencem à experiência operacional. No experimento, todos os documentos internos sintéticos são elegíveis, não há filtro ativo e o desempate literal é por ID. O corpus não contém créditos, datas ou vínculos reais. Assim, o método publicado é uma linha de base de frase inteira, não uma reprodução integral do endpoint. A experiência com FTS não modificou o comparador nem seus julgamentos.

Para P@3, Recall@3, nDCG@3, MRR@3 e Hit@3 entram as 18 consultas finais com alvo interno. O acionamento externo indevido usa as mesmas 18. A recuperação externa adequada usa cinco consultas com referência esperada. As sete restantes são quatro casos de reformulação e três de ausência de material. Cobertura usa todas as 30. Calibração usa exclusivamente as 15 consultas reservadas. O teto macro de P@3 é 0,556, a meta preliminar é 0,80 e o FTS obteve 0,444. A escassez de documentos rotulados limita essa métrica.

## Pendências e ensaio futuro

O catálogo preserva as três referências verificadas. Pendem cobertura de estratégias de aprendizagem, ampliação editorial, avaliação humana e verificação periódica dos endereços. O processamento operacional continua local. O ensaio anterior de seis episódios registrou Seq Scan em 0,844 ms. O ganho do GIN em escala permanece em aberto. Propõe-se, exclusivamente em instância descartável, gerar lotes de 1 mil, 10 mil e 100 mil episódios sintéticos com frequência lexical e disponibilidade variadas. Após ANALYZE, medir termos raros e comuns com filtros, registrar EXPLAIN (ANALYZE, BUFFERS), p50/p95, tamanho do índice e custo de publicação/retirada. Comparar cópias equivalentes com e sem índice sob as mesmas condições de cache e concorrência, deixando o planejador escolher o acesso.

## Contraprova e reexecução do experimento

Em uma consulta independente ao PostgreSQL, aplicou-se o predicado histórico strpos(lower(concat_ws(...)), lower(consulta)) aos campos disponíveis das mesmas 14 fichas internas. Os campos ausentes foram tratados como nulos. Excluiu-se a consulta vazia, que na aplicação abre a listagem cronológica. Na calibração, seis consultas recuperaram uma ficha relevante cada, incluindo “frações equivalentes” e “reta numérica”. Na avaliação, nenhuma das 29 consultas não vazias correspondeu literalmente a uma ficha interna. O desempate não afetou o resultado. Assim, o zero decorre da exigência de frase contígua nesta amostra independente. Ele não demonstra desempenho nulo da busca literal em geral.

SHA-256 do corpus, consultas e julgamentos: 2dcc25c7ce6832141d2476de9f21cb29a9cf5e04418838c704f84cd6427a6d9e. A reexecução de server/scripts/avaliar-recuperacao.mjs reproduziu os limiares e todas as métricas de qualidade reportadas. Os tempos locais variaram, como esperado.

| Método | Limiar | P@3 | Recall@3 | nDCG@3 | MRR@3 | Hit@3 | Externo indevido | Externo adequado | Cobertura | Média ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| literal | 1.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 2.872 |
| fts | 0.500 | 0.444 | 0.806 | 0.812 | 0.917 | 0.944 | 0.000 | 0.600 | 0.700 | 4.011 |
| tfidf | 0.150 | 0.426 | 0.750 | 0.764 | 0.861 | 0.889 | 0.000 | 0.400 | 0.733 | 1.565 |

## Regressão após instalação limpa

Passaram 19 testes de unidade/contratos, 39 HTTP/PostgreSQL e 11 Playwright. Foram 46 varreduras axe-core e zero violações automáticas. Restaram resultados inconclusivos de nome acessível em 40 varreduras, contraste em 15 e atributos ARIA em duas. Builds e verificações TypeScript dos dois pacotes, Prisma validate/generate, aplicação das dez migrações e seed fictício passaram. O lint apresentou apenas os três avisos preexistentes de Fast Refresh. A restauração independente do banco descartável reproduziu as assinaturas das 24 tabelas. git diff --check e git fsck passaram. O banco principal ficou fora dos ensaios.

## Arquivos e proposta de consolidação

A etapa corretiva abrange client/package-lock.json, server/package-lock.json, este relatório e a atualização de docs/recuperacao-inteligente-nlp-fase2.md. Preservar os agrupamentos funcionais já propostos para a fase 2 e separar a correção em `fix(deps): atualizar cross-spawn nos dois lockfiles` e sua evidência em `docs: registrar regressão e revisão da busca literal`. A consolidação e a certificação independente dependem de autorização.
