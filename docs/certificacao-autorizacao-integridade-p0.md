# Certificação de autorização, integridade e privacidade do Omnia

O código examinado no clone independente é o do commit `d574f4229f6b1c3985c64bf4cd7bf664bbe3fdf1`. O commit deste relatório acrescenta somente documentação. A autoria da fase 3 é felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>. A autorização de publicação continua pendente.

## Entrega das três fases

1. A saída da turma passou a revogar a destinação individual na mesma transação. O histórico foi preservado. A rematrícula exige nova distribuição.
2. A instituição e os vínculos confirmados com vigência passaram a limitar as consultas. A responsabilidade docente, o período de matrícula, a designação por versão e o parecer preservam o contexto histórico. A conciliação mantém dados legados sem classificação confiável fora do acesso operacional.
3. Respostas, progresso e feedback passaram a seguir a aplicação escolhida. A conclusão atômica evita respostas parcialmente finalizadas. A interface isola rascunhos em memória, invalida retornos assíncronos do contexto anterior e limita os dados enviados a cada tela.

### Matriz operacional

| Perfil | Escopo e ações |
|---|---|
| Professor | Turmas sob responsabilidade vigente, matrícula de aluno elegível, acompanhamento, autoria de atividades e versões, envio à curadoria e distribuição de versão aprovada. Consulta apenas suas notificações. |
| Psicólogo | Consulta e decisão sobre versões designadas no vínculo vigente. Substituição encerra a atuação da designação anterior. Sem acesso geral a respostas de alunos. |
| Aluno | Painel, resposta, progresso e feedback próprios para a distribuição, escola e período autorizados. Revogação bloqueia leitura e escrita inclusive em sessão aberta. |
| Administrador | Vínculos, responsabilidade docente, matrículas administrativas, designações e lotes da própria instituição. A caixa pessoal é limitada ao destinatário. A administração não concede leitura pedagógica geral. |

O backend revalida identidade e vínculo por requisição. Falhas de sessão retornam 401, perfis ou contextos vedados recebem 403 e recursos privados fora do escopo são ocultados com 404. A integridade relacional protege as referências entre escolas. O DER e suas regras de vigência estão detalhados em [Certificação institucional](certificacao-institucional-p0.md).

## Contratos e minimização

| Operação ou consumidor | Antes | Depois |
|---|---|---|
| Lista de turmas | Resumo acompanhado de alunos de cada turma | Apenas `id`, `nome`, `serie`, `anoLetivo` e `quantidadeAlunos`, com contagem no banco |
| Acompanhamento docente | Dashboard e lista percorriam turmas nominativas | Dashboard recebe `quantidade`. Lista paginada recebe ID e nome do aluno acompanhado e ID e nome da turma |
| Matrícula e distribuição | O seletor dependia do DTO de detalhe com matrícula e categoria; a distribuição podia carregar turmas completas | Alunos elegíveis e destinatários da turma selecionada trazem ID e nome. A pesquisa do modal usa nome. O detalhe autorizado da turma conserva seu contrato |
| Atividades do professor | Lista recebia DTO de detalhe, inclusive instruções, objetivos, adaptações e metadados de parecer | Dez campos de resumo: IDs de atividade e versão, número da versão, título, disciplina, nível, duração, categoria, situação e data de envio. O detalhe permanece sob demanda |
| Distribuições do professor | Listagem incluía detalhe e destinatários | Sem filtro, IDs distintos de atividades distribuídas. Para a atividade selecionada, consulta detalhada pelo parâmetro `atividadeId` |
| Painel do aluno | Leitura de relações ampliadas para montar os cartões | Projeções da versão, professor, progresso e indicador de feedback para o próprio aluno. Resposta escrita e comentário ficam fora do painel |
| Fila do psicólogo | Versões com dados de detalhe | Resumo da versão designada e atual. A leitura do material e do parecer exige a operação específica |
| Notificações | O sino carregava uma coleção para obter o total. Um aviso de distribuição podia carregar conteúdo histórico | Contagem dedicada; mensagem genérica também para avisos legados de distribuição; consulta e marcação limitadas a escola e destinatário. O link revalida o acesso ao abri-lo |
| Gestão, sessão e erros | Projeções próprias da gestão, DTO da própria conta e erros padronizados | Contratos mantidos. Mutações administrativas de matrícula não devolvem respostas de alunos. O perfil administrativo consulta sua própria caixa |

### Inventário HTTP

As 59 operações da fase 2 passam a 62. A resolução de links antigos e a conclusão atômica substituem o fluxo anterior de resolução implícita e a chamada separada de finalização da resposta. Somam-se três consultas para acompanhamento, destinatários e quantidade de avisos. A tabela indica método e caminho relativo ao prefixo. A rota de saúde é apresentada pelo caminho completo na primeira coluna. Autenticação, favoritos e gestão conservam as operações de referência da fase 2.

| Prefixo | Operações |
|---|---|
| `/api/health` | `GET /` |
| `/api/aplicacoes` | `POST /`, `GET /` |
| `/api/aluno` | `GET /painel`, `GET /atividades/:id/aplicacoes`, `GET /aplicacoes/:id`, `POST /aplicacoes/:id/iniciar`, `PATCH /aplicacoes/:id/progresso`, `PATCH /aplicacoes/:id/concluir`, `GET /aplicacoes/:id/resposta`, `PUT /aplicacoes/:id/resposta`, `GET /aplicacoes/:id/feedback`, `POST /aplicacoes/:id/feedback` |
| `/api/atividades` | `GET /`, `POST /`, `GET /:id`, `GET /:id/versoes`, `PATCH /:id`, `PATCH /:id/enviar-curadoria`, `GET /:id/ajustes-pendentes`, `POST /:id/reenviar` |
| `/api/curadoria` | `GET /historico`, `GET /fila`, `GET /atividades/:id`, `POST /:id/aprovar`, `POST /:id/recusar`, `POST /:id/solicitar-ajustes` |
| `/api/auth` | `POST /register`, `POST /login`, `POST /refresh`, `GET /instituicoes`, `GET /me`, `POST /logout` |
| `/api/auth/browser` | `POST /login`, `POST /refresh`, `POST /logout` |
| `/api/favoritos` | `GET /`, `PUT /:atividadeId`, `DELETE /:atividadeId` |
| `/api/gestao` | `GET /vinculos`, `PATCH /vinculos/:id/confirmar`, `PATCH /vinculos/:id/encerrar`, `PUT /turmas/:id/responsabilidade`, `GET /versoes-pendentes`, `PUT /versoes/:id/designacao`, `PUT /turmas/:id/matriculas/:aluno`, `DELETE /turmas/:id/matriculas/:aluno`, `POST /lotes/:id/aprovar` |
| `/api/notificacoes` | `GET /nao-lidas/quantidade`, `GET /`, `PATCH /:id/lida`, `PATCH /marcar-todas-lidas` |
| `/api/turmas` | `GET /`, `POST /`, `GET /acompanhamento`, `GET /:id/destinatarios`, `GET /:id`, `PATCH /:id`, `GET /:id/alunos/disponiveis`, `POST /:id/alunos`, `DELETE /:id/alunos/:alunoId`, `PATCH /:id/alunos/:alunoId/acompanhamento` |

## Certificação independente

Clone local sem hardlinks, Windows, Node 22.23.4, npm 10.9.9, Chrome headless e PostgreSQL 17 Alpine. O Playwright usou encaminhamento restrito ao loopback para manter as origens esperadas pelos testes e reservar portas exclusivas para a API e o frontend. O banco descartável usou armazenamento temporário. A revisão dos 40 caminhos incluiu os diffs, os arquivos novos e busca por sinais de segredos. Os dados do ensaio são fictícios.

| Verificação | Resultado independente |
|---|---|
| Instalações | npm ci concluiu pelos dois lockfiles |
| Unidade e contratos | 19/19 |
| Integração HTTP/PostgreSQL | 31/31 |
| Playwright Chrome com um worker | 9/9 em 55,5 segundos |
| Builds e tipos | Frontend e backend aprovados |
| Prisma | validate, generate, migrate deploy e seed aprovados |
| ESLint do frontend | Zero erros e três avisos conhecidos de Fast Refresh |
| npm audit | Zero vulnerabilidades conhecidas no frontend e backend, tanto na árvore completa quanto em produção |
| Git | fsck aprovado no repositório e no clone. Os três worktrees estavam limpos após a consolidação |

A suíte confirmou o fluxo completo dos três perfis e consultou o PostgreSQL após o envio do feedback. Exercitou duas distribuições da mesma atividade, rollback após falha intermediária, reenvio idêntico concorrente, revogação durante a execução e proteção de conclusões legadas. A integração verificou transferência docente, substituição de revisor, segregação por escola, rematrícula e restrição da caixa administrativa. Os testes de navegador verificaram seleção de links antigos ambíguos, retorno ao link único, rascunho e resposta tardia durante troca de escola, logout em outra aba e troca de conta no mesmo navegador.

**Ensaio específico de cache.** O Chrome foi iniciado permitindo BFCache. A resposta autenticada de `GET /api/auth/me` apresentou `Cache-Control: no-store`. O perfil do professor ficou visível antes de sair da página. Em outra aba o professor encerrou a sessão. Ao voltar à página protegida pelo histórico, foi observado `pageshow.persisted=true`, seguido de redirecionamento ao login, sem a identidade anterior no DOM ao concluir. Isso distingue uma restauração efetiva do simples recarregamento da URL. O teste não mediu cada quadro da composição visual nem combinou BFCache com uma troca de escola mantendo a sessão válida. A troca de escola foi verificada separadamente pela suíte.

### Migração e recuperação

O banco vazio recebeu as oito migrações. Outra base recebeu as migrações históricas, a fixture legada e a evolução institucional. O ensaio comparou as colunas originais das 14 tabelas legadas e confirmou a destinação revogada e sem instituição inferida. Um dump em formato customizado dessa base foi restaurado em outro contêiner PostgreSQL. As 21 tabelas apresentaram igualdade de contagens e assinaturas do conteúdo ordenado, incluindo respostas, feedback e revogações.

O catálogo apresentou 21 tabelas do modelo, 22 FKs compostas validadas, quatro exclusões GiST e dois índices UNIQUE parciais de turma. As quatro colunas geradas tinham default nulo. As expressões de atividade e responsabilidade geram professor, a de período gera aluno e a de designação gera psicólogo. O comparador Prisma sugeriu apenas as quatro remoções de default já documentadas. Nenhuma dessas sugestões foi aplicada.

### Histórico desde a baseline de segurança

```text
ba9b31255c8b0449c05eae5724e13f533d301e0d fix(authorization): revogar aplicacoes apos encerramento da matricula
28159c4109a09d787b9e3666e8c1c9b94ef65e3a test(authorization): cobrir revogacao rematricula e concorrencia
ba94d2d8cb5b1e92b8a8cbae5dc35ddbe7fc672f docs: registrar diagnostico e planejamento institucional
7aea5015020ff5ed6f0a855739c71564ef5e6eb7 feat(database): modelar vinculos e vigencias institucionais
4cbfdb3c8d7e2d1a4ee2906eef91803e8689c25d feat(instituicoes): preparar contexto e conciliacao do legado
0ba07d06c56f87b0912b62af5ac0e9c4eceec005 feat(authorization): integrar isolamento escolar a API e ao cliente
aac13cca05b075d3c8685e8c058040c97f843b7e test(authorization): certificar o isolamento entre instituicoes
ff2b613e6a1d8cdf4a1676076ab355ff53d40244 docs: registrar certificacao e revisao de migracoes institucionais
ef9de8512ece952a0b25453350b595c1548b2d10 fix(aluno): isolar distribuicoes e concluir respostas em transacao
d3a31cbc6ac6cc7b7ccd4947305c2a775631de47 fix(privacidade): isolar rascunhos e invalidar respostas de sessoes antigas
688211be4bdbff37497e77d3a880d391c88c14da fix(api): minimizar colecoes e alinhar notificacoes institucionais
8303f28c1a3eca47f748df150929f483899e7d33 test(e2e): validar o fluxo institucional e os contratos da fase 3
d574f4229f6b1c3985c64bf4cd7bf664bbe3fdf1 docs: registrar integridade e privacidade da fase 3
```

### Arquivos em cada commit da fase 3

```text
ef9de8512ece952a0b25453350b595c1548b2d10 fix(aluno): isolar distribuicoes e concluir respostas em transacao

client/src/pages/aluno/AplicacoesLegadasPage.tsx
client/src/pages/aluno/ExecutarAtividadePage.tsx
client/src/pages/aluno/FeedbackAtividadePage.tsx
client/src/pages/aluno/PainelAlunoPage.tsx
client/src/routes/AppRoutes.tsx
client/src/services/alunoService.ts
client/src/services/atividadeAlunoDemoService.ts
client/src/services/feedbackAlunoService.ts
client/src/services/progressoAlunoService.ts
client/src/services/respostaAlunoService.ts
client/src/types/aluno.types.ts
server/src/modules/aplicacoes/aplicacoes.routes.ts
server/tests/revogacao.integration.test.ts
d3a31cbc6ac6cc7b7ccd4947305c2a775631de47 fix(privacidade): isolar rascunhos e invalidar respostas de sessoes antigas

client/src/contexts/AuthContext.tsx
client/src/pages/professor/AplicarAtividadePage.tsx
client/src/pages/professor/ConfirmacaoEnvioPage.tsx
client/src/pages/professor/ErroSalvarAtividadePage.tsx
client/src/routes/ProtectedRoute.tsx
client/src/services/api.ts
client/src/utils/rascunhoAplicacaoAtividade.ts
client/tests/privacidade.spec.ts
688211be4bdbff37497e77d3a880d391c88c14da fix(api): minimizar colecoes e alinhar notificacoes institucionais

client/src/components/shared/HeaderSistema.tsx
client/src/pages/comum/CentralNotificacoesPage.tsx
client/src/pages/professor/AlunosAcompanhamentoPage.tsx
client/src/pages/professor/DashboardProfessorPage.tsx
client/src/pages/professor/DetalhesTurmaPage.tsx
client/src/services/atividadeService.ts
client/src/services/notificacaoService.ts
client/src/services/turmaService.ts
client/src/services/vinculoAlunoTurmaService.ts
client/src/types/notificacao.types.ts
client/src/types/turma.types.ts
server/src/modules/atividades/atividades.service.ts
server/src/modules/notificacoes/notificacoes.routes.ts
server/src/modules/turmas/turmas.routes.ts
server/src/modules/turmas/turmas.service.ts
server/tests/instituicoes.integration.test.ts
8303f28c1a3eca47f748df150929f483899e7d33 test(e2e): validar o fluxo institucional e os contratos da fase 3

client/tests/atividades.spec.ts
server/scripts/turmas-e2e.mjs
d574f4229f6b1c3985c64bf4cd7bf664bbe3fdf1 docs: registrar integridade e privacidade da fase 3

docs/integridade-privacidade-fase3.md
```

## Limites e homologação

O ensaio mede consistência com uma base pequena, sem demonstrar RPO, RTO ou desempenho sob carga real. A cobertura de navegador concentra-se em Chrome no Windows. A auditoria npm reflete os avisos conhecidos na data de execução. Homologar os clientes HTTP junto com a API, verificar os vínculos com fonte institucional autorizada e ensaiar restauração e contenção com volume representativo. Submeter a publicação da branch a aprovação separada.

Na próxima etapa, priorizar o fluxo professor–psicólogo–aluno e a seleção institucional com teclado, leitor de tela, ampliação e alto contraste. Verificar foco em mudanças de rota, mensagens de falha e seleção entre distribuições. Registrar os problemas por impacto e testar as correções em mais de um motor de navegador antes da apresentação final.
