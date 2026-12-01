# Certificação independente da recuperação inteligente de materiais

## Escopo e pontos de recuperação

A certificação abrange a busca da Biblioteca Colaborativa Global, o catálogo local, a correção transitiva de segurança e o protocolo experimental congelado. O clone independente, criado sem compartilhamento local de objetos Git por hardlink, partiu de **fc64875a76457fb788ad3817c069bd5df85324fa** em feat/omnia-mvp-completion. A recuperação anterior é 8c724d757ee9d5b7abcfa476cb8ba9b728b12fad. O ponto de recuperação final é o commit documental que adiciona este arquivo; seu pai direto identifica o conteúdo efetivamente ensaiado.

## Arquitetura e controles

Professor e aluno autenticados pesquisam publicações globais de qualquer escola por POST /api/biblioteca/pesquisa. A API verifica a disponibilidade e a vigência do vínculo na consulta SQL parametrizada, antes de ordenar e paginar. O índice parcial seleciona candidatos; a autorização permanece obrigatória. A projeção contém os dados pedagógicos publicados, crédito e indicadores pessoais. Retirada e suspensão interrompem novas descobertas. Rascunhos e registros escolares privados ficam fora da fonte indexada. A consulta vazia na interface mantém o GET cronológico; filtros de disciplina, nível e favoritos pessoais são preservados. Favoritos não acionam referências externas.

A décima migração acrescenta a função biblioteca_vetor_pt e o índice de expressão GIN biblioteca_busca_pt_gin onde retirada_em IS NULL. A função fixa a configuração portuguesa e o search_path; a conversão de arrays limita-se a elementos text. Alterar o dicionário exige reavaliar o índice. Título e objetivos recebem peso A, disciplina e nível B, descrição C e instruções públicas D. A busca aplica cobertura mínima de metade dos lexemas distintos, ordena por ts_rank_cd e desempata por UUID. O fallback pesquisa metadados no próprio servidor quando não há interno elegível suficientemente relevante. A busca não transmite os termos a serviços externos. A navegação à fonte externa depende de ação explícita e usa política no-referrer.

## Segurança das dependências

O clone instalou cross-spawn 7.1.2 pelo npm ci nos dois lockfiles. ESLint 9.39.5 no frontend e foreground-child 3.3.1 (via Prisma 7.10.1 e @prisma/dev 0.24.17) no backend aceitam ^7.0.6. O commit de correção alterou apenas versão, URL e integridade de cross-spawn em cada lockfile. O aviso crítico de injeção de comandos em arquivos de lote no Windows inclui a versão anterior 7.0.6 e documenta a correção na linha 7 a partir de 7.1.0. A revisão não demonstrou um caminho explorável pela API. [Aviso GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Diagnóstico e auditorias anteriores](seguranca-dependencias-nlp-fase2.md)

## Regressão do clone

As instalações por npm ci, os builds de produção, as verificações TypeScript, Prisma validate e generate passaram. O lint do frontend apresentou três avisos preexistentes de Fast Refresh e zero erros. As auditorias npm completa e de produção do frontend e do backend reportaram zero vulnerabilidades nas quatro consultas. Os 19 testes unitários e de contratos, 39 HTTP/PostgreSQL e 11 Playwright passaram, totalizando 69. Chromium executou os percursos em três lotes contra a API de teste através de proxy local. Git fsck e a verificação de espaços do diff foram executados.

As 46 varreduras axe-core registraram zero violações automáticas. Foram inconclusivos label-content-name-mismatch em 40 varreduras, color-contrast em 15 e aria-prohibited-attr em duas. Os grupos se sobrepõem. O navegador exercitou foco e teclado no estudo e nos favoritos, acesso e foco no link externo, mensagem de reformulação, 320 pixels CSS, aumento de fonte, espaçamento e os três temas. A interface oferece rótulos, carregamento e saída vazia em regiões de estado. A percepção dos anúncios, contraste em todos os estados e as interações por fala requerem verificação humana. Permanecem pendentes Firefox, saída falada do NVDA, comandos por voz e os critérios WCAG sem verificação integral.

## Reprodução experimental

O protocolo preservou os 14 materiais internos sintéticos, as três referências externas, julgamentos técnicos, 15 consultas de calibração e 30 de avaliação. O catálogo mantém as fichas da OBMEP sobre razões e porcentagem e o guia de formação de leitores da UENP no eduCAPES. O manifesto versionado registra créditos, URL e condições por material. [Catálogo](../server/src/modules/biblioteca/catalogo-externo.json) · [Corpus e consultas](../server/tests/fixtures/recuperacao-pt.json)

| Método | Limiar | P@3 | Recall@3 | nDCG@3 | MRR@3 | Hit@3 | Indevido | Externo adequado | Cobertura | Média ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| literal | 1.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 2.167 |
| fts | 0.500 | 0.444 | 0.806 | 0.812 | 0.917 | 0.944 | 0.000 | 0.600 | 0.700 | 2.976 |
| tfidf | 0.150 | 0.426 | 0.750 | 0.764 | 0.861 | 0.889 | 0.000 | 0.400 | 0.733 | 1.080 |

FTS reproduziu a maior ordenação nDCG e a melhor recuperação externa. Acionou o catálogo indevidamente em 0/18 consultas com material interno relevante e recuperou a referência esperada em 3/5 externas. As sete restantes avaliaram reformulação ou ausência de material. Cobertura usa todas as 30. Com um ou dois positivos por consulta interna, o teto médio de Precision@3 é 0,556, inferior à meta preliminar de 0,80. As consultas finais não continham uma frase integral contígua recuperável no comparador literal; a contraprova anterior encontrou seis correspondências na calibração. Não há julgamento pedagógico de especialistas. Permanecem pendentes ampliação editorial, referências para estratégias de aprendizagem, revisão periódica das fontes e ensaio de escala.

## Migração e restauração

As dez migrações aplicaram-se a banco vazio com seed fictício. Em outro banco, nove migrações e dados legados representativos antecederam a décima. Esta preservou contagens e assinaturas das 24 tabelas, sem publicação retroativa. O plano natural em seis episódios escolheu Seq Scan (0,820 ms nesta execução). O comparador Prisma reportou as quatro diferenças conhecidas nos defaults de colunas geradas. Nenhuma sugestão foi aplicada.

Ainda no ensaio independente, pg_dump e pg_restore em instâncias distintas reproduziram as contagens e assinaturas após as regressões. Confirmaram-se a função imutável, o GIN parcial, 22 FKs compostas anteriores, quatro exclusões temporais, índices parciais de turmas e quatro colunas de papel geradas. Uma comparação suplementar do esquema antes e depois do restore examinou 1.392 linhas de definições de funções, índices, restrições e expressões geradas por lado. Duas CHECKs preexistentes apresentaram representação textual diferente. Em atividade_versoes.atipicidade e curadorias.decisao, o PostgreSQL expressou a conversão para text em cada literal varchar do array em lugar da conversão do array para text[]. As listas de valores, a coluna e o operador ANY são os mesmos. As demais definições comparadas coincidiram. Estes ensaios não medem tempo de recuperação operacional.

Cada par na tabela corresponde a contagem e MD5 agregado do JSONB ordenado. A coluna legado coincide antes/depois da migração; a coluna restauração coincide entre origem e destino do dump posterior aos testes.

| Tabela | Legado: linhas / assinatura | Restauração: linhas / assinatura |
|---|---|---|
| aplicacao_alunos | 2 / 0981cacf0bee0716fbce235e65c19134 | 1 / 596f2d8c7a4b5e40dbfffa5d94cf2b43 |
| aplicacoes | 2 / a5d663f64ec9047616a59a919f6cd727 | 1 / 4ca4a39935bd23f86853ff5bdbdc5fbf |
| atividade_versoes | 8 / 36064b3e270a22741afd086c7c62d889 | 9 / 21ce09ebc3778bb7c7ef704d44e5233c |
| atividades | 8 / 8aca8b81774621dae2e8600aca32b1d8 | 9 / c58157ffd277a6882e06e7d8c4823029 |
| biblioteca_favoritos | 1 / 5ddcf340441fbfb186ada9e59fe4c0c2 | 3 / 709fb1ab9f600543d5fa83c1fbc129e1 |
| biblioteca_origens | 4 / 8a5dc710604ebacddeaa4b4eb5ac3f5d | 5 / ccb45ce5c2c73f87bdebc9aabbe8a6c6 |
| biblioteca_publicacoes | 6 / 4470003bc013a7aab398c54082eadc67 | 7 / bd3b153f1c6728c55f89d6a2333de5ef |
| conciliacao_legado | 0 / d41d8cd98f00b204e9800998ecf8427e | 0 / d41d8cd98f00b204e9800998ecf8427e |
| curadorias | 5 / 6640df81b95f5713c82c841d0904dfd8 | 5 / af3f409240b70767c1bd54282b486335 |
| designacoes_curadoria | 4 / f98b1ebeb0c040d02f60dddf8e4d3020 | 5 / 9da4681138742ebbc850f6b6936a0317 |
| eventos_gestao | 8 / 14301600dfc6b8dc197493e0c64c4e60 | 10 / ae57d3e86954ddbcc3485170b9349367 |
| favoritos | 0 / d41d8cd98f00b204e9800998ecf8427e | 0 / d41d8cd98f00b204e9800998ecf8427e |
| feedbacks | 2 / dc1fa0352e953cba7f6571d95c592e46 | 1 / 864e590958edf15ce51b4044fb9aaa4f |
| instituicoes | 2 / 41e616291a1a595aa399de542cda11d4 | 4 / 1aba7e36ec2e0c910dd86f501a8f59b9 |
| notificacoes | 1 / b060e96b509e4a01311a5e1999ed7083 | 1 / c5c45446451df0ad0e54f7b47651c2f0 |
| periodos_matricula | 1 / 5ae037d0908997e799f4e41ccfd6523d | 2 / 0c2a75b05fa5c5d554fbc36392ff5b1b |
| progresso_atividades | 2 / f6d651c5ecaf89d80beeda41d57930a4 | 1 / 1a78caef894344622b6439024efd3a7e |
| responsabilidades_docentes | 1 / fd3ceb4a6b8f831ab163710e0f1ce351 | 2 / 9274006b28920fc45d067c9f49845af1 |
| respostas | 2 / 0035f9ae5a0e27b872beabb3a6b59a6a | 1 / d8b082110ef6c7fd6ac07e0fa0e8897d |
| sessoes | 5 / bc3b5cf9fd680bfa27c94cc31fcfb306 | 48 / 510ae45acd73f7b86c8ffd108925ba32 |
| turma_alunos | 2 / 752f93fe09d95c3c2231b72387785714 | 2 / f1fbdd382378258cfe0200d1b3feac73 |
| turmas | 2 / 48972d0a8fcea35eabb1fd608c8db6d1 | 2 / b2ff108c3388365d5488312462b927c1 |
| usuarios | 10 / 143638d481ce1c4db96fe2a0f8b099f3 | 14 / 04c3c3b3b266e49dbaed828feaddd7db |
| vinculos_institucionais | 9 / 60332823a1ec3c258bce62f07801a7ba | 16 / ed39594127bfc091dbd8ce835ef25aab |

## Diagnóstico para a Fase 3

O backend já concentra os atos de gestão em /api/gestao, protegido por autenticação, papel administrativo e contexto institucional. Falta integrar a jornada mínima na interface.

| Ação | Contrato existente | Critério de aceite proposto |
|---|---|---|
| Listar versões | GET /versoes-pendentes retorna as versões em análise da escola, inclusive as que já têm designação vigente | Separar na tela as que precisam de revisor das que permitem substituição. Mostrar versão reconhecível e estado vazio. Avaliar a inclusão do título na projeção mínima, que hoje fornece identificadores, número e data. |
| Selecionar psicólogo | GET /vinculos retorna papel, datas, confirmação e identificadores | Exibir profissionais elegíveis na escola selecionada, com rótulo humano. Revisar a projeção mínima para obter nome profissional sem expor cadastro pessoal. A API revalida o vínculo no envio. |
| Designar ou substituir | PUT /versoes/:id/designacao recebe vinculoId e motivo. Encerra a designação anterior, cria a vigente e grava evento | Confirmar escola, versão, revisor e motivo; mostrar sucesso somente após resposta e recarregar a fila. Preservar o histórico e retirar a versão da fila operacional do antigo revisor. |
| Concorrência e isolamento | A escrita não recebe a identidade da designação esperada pelo administrador | Exercitar dois administradores partindo do mesmo estado. Decidir antes de implementar se uma escrita obsoleta deve retornar conflito por precondição. Garantir uma única designação vigente, histórico correto e impossibilidade de atribuir revisor de outra escola. |
| Acessibilidade | Reutilizar preferências, controles e componentes existentes | Demonstrar navegação por teclado, foco previsível após confirmação, rótulos distintos, estados de carregamento, erros e conflito anunciados. Verificar 320 pixels e os três temas. |

O escopo proposto restringe-se à fila e à atribuição de revisores. A implementação depende de autorização explícita.

## Histórico dos commits locais


```text
bd009cbf54329f4780d512cd2e9ce6df9932b638 feat(db): indexar campos pedagógicos públicos em português
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

server/prisma/migrations/202612010001_busca_pt/migration.sql
0c482580ad2eade6aadf89f7cb2dfac29ee8194d feat(biblioteca): recuperar materiais em português e referências externas locais
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

client/src/pages/comum/BibliotecaPage.tsx
server/src/modules/biblioteca/biblioteca.routes.ts
server/src/modules/biblioteca/catalogo-externo.json
server/src/modules/biblioteca/pesquisa.ts
server/tsconfig.json
a994ff8dd8c193a45d30d96d74932a105171075c test(nlp): comparar rankings e validar busca e visibilidade
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

client/tests/biblioteca.spec.ts
server/scripts/avaliar-recuperacao.mjs
server/tests/biblioteca.integration.test.ts
server/tests/fixtures/recuperacao-pt.json
8d3e52bc4436b6013643c5076965139c9d2d1401 fix(deps): atualizar cross-spawn nos dois lockfiles
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

client/package-lock.json
server/package-lock.json
fc64875a76457fb788ad3817c069bd5df85324fa docs: registrar avaliação da recuperação e revisão de segurança
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

docs/matriz-rastreabilidade-requisitos-tcc.md
docs/recuperacao-inteligente-nlp-fase2.md
docs/seguranca-dependencias-nlp-fase2.md
```
