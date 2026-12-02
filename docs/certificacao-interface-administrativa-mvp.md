# Certificação independente da interface administrativa do MVP

Branch local feat/omnia-mvp-completion. Origem certificada 394c62f5c9e2cd3c9e89c5edc0c936fbd0136013. O clone independente, sem hardlinks, ficou em HEAD destacado no commit bdbec2ecbac3d51eddd59c057ff504d144989e49. Este é o hash funcional exercitado. O ponto de recuperação é o commit que adiciona este relatório, identificado por `git log -1 --format=%H -- docs/certificacao-interface-administrativa-mvp.md`. Registrar o próprio hash dentro do arquivo alteraria o objeto identificado. Entre os dois pontos há somente documentação.

## Arquitetura e evidência de acesso

O painel React usa a API Express e a transação PostgreSQL existente. GET /api/gestao/versoes-pendentes lista somente a escola selecionada e as versões em análise, com identificação, título, número, estado, envio, revisor atual e estado esperado. GET /api/gestao/psicologos-elegiveis retorna vínculo e nome de psicólogos com conta ativa e vínculo confirmado e vigente. PUT /api/gestao/versoes/:id/designacao exige vínculo, motivo e o estado observado. A escrita confirma elegibilidade e versão dentro da transação, sob bloqueio institucional. O token distingue ausência inicial, designação vigente e anterior encerrada. A substituição encerra a linha anterior, cria outra e registra a operação. A fila descarta o formulário desatualizado e exige nova confirmação após HTTP 409.

| Perfil | Ação exercitada |
|---|---|
| Professor | Criar atividade, submeter a versão e distribuir após aprovação. |
| Administrador | Consultar a fila mínima de sua escola, designar e substituir. A projeção exclui parecer, respostas, feedbacks e corpo pedagógico. |
| Psicólogo | Consultar a versão atribuída, emitir parecer e aprovar. A substituição encerra a autorização do revisor anterior. |
| Aluno | Executar a distribuição recebida, concluir e enviar feedback opcional. |

A jornada usa controles de interface, inclusive para as duas operações administrativas. A fixture cria somente a identidade/vínculo fictício adicional. A leitura direta verifica persistência e limpeza ao final. Duas abas exercitam estado desatualizado com releitura da fila; dois administradores distintos disputam a escrita nos testes HTTP. Uma confirmação vence e a concorrente recebe 409. Há verificação de uma designação vigente e do histórico, de candidatos inelegíveis, encerramento concorrente, escola divergente e acesso revogado.

## Ambiente e preservação

Instalação limpa com npm ci em ambos os lockfiles. Prisma validate e generate, dez migrações sobre base vazia e seed fictício, compilação e tipos TypeScript nos dois projetos passaram. ESLint do frontend com zero erros e três avisos preexistentes de Fast Refresh. Quatro auditorias npm (completa e produção, em ambos os projetos) retornaram zero vulnerabilidades. Git diff --check e fsck no clone passaram; a verificação do clone usou a identidade que o criou devido à checagem de proprietário do Git no Windows. A revisão das mudanças encontrou apenas identidades de ensaio nos dados da aplicação. O histórico de autoria Git mantém a identidade autorizada.

A suíte cobre autenticação, isolamento institucional, curadoria, distribuição, execução, biblioteca entre escolas, favoritos, proveniência, recuperação interna em português e catálogo externo. Corpus, julgamentos, parâmetros, implementação da busca, schema e dez migrações coincidem com a base. A certificação funcional não recalcula métricas acadêmicas. O Chrome usa o frontend compilado, o backend do clone e proxy local de portas para evitar as instâncias de demonstração. Os lotes de navegador compartilham o banco descartável e reiniciam a API entre lotes para isolar o limitador de login.

## Recuperação PostgreSQL

Após a integração, pg_dump em formato custom e pg_restore em instância PostgreSQL 17 distinta. A comparação percorreu as 24 tabelas de aplicação no esquema public, excluindo a tabela de controle do Prisma. Cada linha foi serializada em JSONB, ordenada com collation C e incluída no MD5 para comparação de conteúdo. As duas instâncias coincidiram em todas as linhas do quadro. A medida atesta esse conjunto de dados fictícios; não define RPO nem RTO de produção.

| Tabela | Linhas em cada instância | Assinatura em ambas |
|---|---:|---|
| aplicacao_alunos | 1 | 8d522093298ae8bd8f95f9e4e153634c |
| aplicacoes | 1 | 1d2da7117d92820cb0a650bf9ab528d9 |
| atividade_versoes | 7 | b9606322029d222edec4577a27a04b1b |
| atividades | 7 | ab5f2a6b7312bdbde01f5ff14f06bc10 |
| biblioteca_favoritos | 1 | 8064582c45c8467afe0d90c4d422a0e2 |
| biblioteca_origens | 4 | 9dc924e765134b3f0f1d036e1f759f91 |
| biblioteca_publicacoes | 6 | d5bd62692513b1985726180b46544b72 |
| conciliacao_legado | 0 | d41d8cd98f00b204e9800998ecf8427e |
| curadorias | 4 | d231b79102ccc740822fadea72595e92 |
| designacoes_curadoria | 4 | a2022d391e41a0e4e501ada6e9744999 |
| eventos_gestao | 9 | 57d0e862162b91bf200579e888735073 |
| favoritos | 0 | d41d8cd98f00b204e9800998ecf8427e |
| feedbacks | 1 | 50fcc2db4ae17a0608601310e85161a0 |
| instituicoes | 3 | 1364b62fbe8773a70aefe911a1ecc00f |
| notificacoes | 1 | 92bf5a3035e72e458b396032360396b6 |
| periodos_matricula | 2 | 189bf27c24ca11c310d76fb9da6fa6f5 |
| progresso_atividades | 1 | cc85bb94009388bd33d44b9013700a9f |
| responsabilidades_docentes | 2 | 1388f59d33fb8348974c3ab7d8eb1716 |
| respostas | 1 | ffde2c5ec2bc38ddfc24d4ea81b7be44 |
| sessoes | 5 | fc071dedad6a1a2ae6449d028695cdaf |
| turma_alunos | 2 | 76b50dec375199acebbc28fe8d1ae05d |
| turmas | 2 | f46658cd394210ef8f0afc62f65621f5 |
| usuarios | 11 | d467dc3df3282300db77eda88ed92007 |
| vinculos_institucionais | 13 | 4dca91570d707616463d846c352cd88c |

A primeira asserção de catálogo esperava 22 FKs compostas no esquema inteiro. Nova restauração do mesmo backup e agrupamento por tabela confirmaram 22 institucionais, mais três de biblioteca_origens e duas de biblioteca_publicacoes. Origem e restauração apresentam 27 no total, quatro exclusões temporais, quatro colunas geradas, dois índices parciais de turmas, a função imutável biblioteca_vetor_pt e o índice GIN parcial biblioteca_busca_pt_gin. As dez migrações estão concluídas.

## Histórico local

A autoria dos commits é felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>. O commit documental final contém apenas este arquivo.

```
7ce3891c88ef122ec37e44ad7ac278739a07cc6f feat(gestao): proteger designacoes concorrentes e listar revisores elegiveis

server/src/modules/instituicoes/gestao.routes.ts
server/tests/instituicoes.integration.test.ts
d6e615de240af5075568f9fd113bcf6cb5b12017 feat(client): integrar fila administrativa e designacao acessivel

client/src/pages/administracao/PainelAdministrativoPage.tsx
d8b795e4dcecbe8bde21fcd153950f7dd20e3c9e test(gestao): validar jornada administrativa dos quatro perfis

client/tests/atividades.spec.ts
server/scripts/atividades-e2e.mjs
bdbec2ecbac3d51eddd59c057ff504d144989e49 docs: registrar validacao da interface administrativa

docs/interface-administrativa-mvp-fase3.md
docs/matriz-rastreabilidade-requisitos-tcc.md
93dc1153305aaf92cba7040179b7f4b7a0ff1363 docs: planejar materiais e anexos da fase 4

docs/plano-mvp-academico-final.md
docs/proposta-gerenciamento-anexos-fase4.md
```

## Resultado e limites

72/72 testes aprovados no clone (19 unidade e contratos, 42 HTTP/PostgreSQL e 11 Playwright). As 50 varreduras axe-core, incluindo quatro administrativas, registraram zero violações automáticas. O seletor com nome longo permaneceu dentro de 320 pixels CSS nos três temas, com fonte Muito grande e espaçamento ampliado. O navegador verificou foco inicial, cancelamento por teclado e retorno de foco, rótulo, conflito e confirmação. Resultados inconclusivos por regra e varredura: label-content-name-mismatch em 44, color-contrast em 16 e aria-prohibited-attr em duas. A mesma varredura pode constar em mais de uma contagem. Restam revisão humana, Firefox, saída falada do NVDA, voz e os 29 critérios WCAG anteriormente pendentes de verificação integral. A etapa não inclui auditoria jurídica nem avaliação clínica ou pedagógica.
