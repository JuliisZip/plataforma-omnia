# Omnia · Fase 3 de integridade e privacidade

**Estado da entrega.** Implementação e regressão local no worktree `omnia-p0-authorization`, branch `fix/p0-authorization-isolation`, sobre `ff2b613e6a1d8cdf4a1676076ab355ff53d40244`. A consolidação e a certificação em checkout independente dependem de aprovação.

## Distribuições, links e conclusão

A unidade de trabalho do aluno é a distribuição recebida. Uma atividade pode ter duas distribuições da mesma versão, inclusive na mesma turma. O painel, a execução, o feedback e os links das notificações carregam o identificador da aplicação. A API deriva a atividade e a versão a partir dessa aplicação. Verifica instituição, aluno autenticado, destinatário, matrícula e período vigentes, janela da distribuição e revogação. O identificador da atividade continua presente como metadado.

Os endereços antigos da interface `/aluno/atividades/:id/executar` e `/aluno/atividades/:id/feedback` consultam as opções elegíveis. Com uma opção o navegador substitui a entrada do histórico pelo endereço canônico. Com várias, o aluno escolhe por turma, período, instante de distribuição e identificador. Com zero, vê “Atividade indisponível”. A API responde 404 também quando não há destinatário autorizado. Clientes HTTP antigos precisam atualizar os endpoints operacionais em conjunto com a interface.

A conclusão usa `PATCH /api/aluno/aplicacoes/:id/concluir` com `{ texto }`. O texto deve ter conteúdo e comporta até 10.000 caracteres. A transação escolar bloqueia a matrícula, relê a elegibilidade, grava a resposta final e o progresso de conclusão. O mesmo texto pode ser reenviado com sucesso sem alterar o instante da conclusão. Uma tentativa de substituir o conteúdo finalizado recebe 409. Texto composto apenas por espaços recebe 422. O feedback permanece opcional. Um registro histórico marcado como concluído com resposta faltante fica preservado e protegido contra preenchimento retroativo.

**Evidência no PostgreSQL.** O teste criou duas distribuições, salvou um rascunho em B, concluiu A com duas requisições concorrentes e registrou feedback em A. Leu as duas respostas, conferiu o instante da primeira conclusão e verificou que B continuava sem feedback. Em outro cenário, uma linha de progresso legada impediu a segunda gravação. Após o rollback, o banco conservava o rascunho parcial e o progresso pendente. No teste com barreira de concorrência, a saída da turma terminou com 204, a nova distribuição com destinatário inválido retornou 422 e tanto o salvamento como a conclusão em espera retornaram 404. A rematrícula continuou exigindo nova distribuição.

## Privacidade no navegador

O rascunho de **distribuição do professor** fica em memória enquanto usuário e instituição continuam os mesmos, indexado pela atividade. O resumo de confirmação retém turma, quantidade, modalidade e período. Recarregar a página descarta esse rascunho. O **rascunho de resposta do aluno**, salvo pela interface durante a edição, permanece no PostgreSQL e requer autorização a cada leitura.

Ao abrir a aplicação, a interface remove de ambos os armazenamentos do navegador as chaves legadas de token, respostas, progresso, feedback, notificações, curadoria e aplicações, além dos rascunhos antigos por prefixo. A preferência de acessibilidade permanece. Dados de distribuição deixaram de circular no estado de navegação. A limpeza de entradas antigas ocorre na entrada atual e ao voltar pelo histórico. Para páginas retomadas pelo cache de navegação, a interface oculta o documento suspenso e recarrega a sessão.

Login e logout publicam entre abas um identificador aleatório de mudança, sem identidade, token ou conteúdo pedagógico. Cada requisição escolar fica vinculada à geração de sessão e escola em que começou. Respostas ou falhas tardias não podem repovoar o contexto seguinte. A API envia `Cache-Control: no-store` e o log HTTP registra identificador de requisição e status. O fluxo de erro preserva a política de mensagens sanitizadas.

**Evidência no Chrome.** O teste induziu falha de envio e recuperou a observação no mesmo contexto. Verificou sua ausência em `history.state`, `localStorage` e `sessionStorage`, mudou a escola durante outro envio, liberou a resposta atrasada e voltou à escola inicial. O campo estava vazio. Em outro cenário, o professor saiu em uma segunda aba, o administrador entrou no mesmo perfil de navegador e a primeira aba navegou pelo histórico e abriu o perfil. A identidade exibida passou a ser a do administrador. A central administrativa abriu pela interface.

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

## Verificação técnica

| Verificação | Resultado desta execução |
|---|---|
| Unidade e contratos | 19 aprovados em 2 arquivos |
| Integração HTTP e PostgreSQL | 31 aprovados em 6 arquivos, com matrícula, revogação, instituição, concorrência, rollback e legado |
| Playwright em Chrome headless | 9 aprovados em 59,1 s, um worker, sem retentativa. Fluxo professor–psicólogo–aluno, turmas, acesso por perfil e dispositivo compartilhado aprovados |
| Total | 59 aprovados. Os 53 cenários anteriores foram mantidos com as adaptações de contrato. Foram acrescentados quatro casos de integração e dois de navegador |
| Compilação e tipos | Frontend e backend aprovados. Frontend com TypeScript em modo de build e Vite 6.4.6; backend com build e verificação específica que inclui testes |
| Lint | ESLint do frontend terminou com zero erros e três avisos preexistentes de Fast Refresh nos contextos de autenticação e acessibilidade. O backend não define script de lint |
| Prisma | Validação, geração do cliente, deploy das oito migrações e seed fictício aprovados |
| Auditorias npm | Zero vulnerabilidades conhecidas nas quatro consultas: frontend completo, frontend produção, backend completo e backend produção |
| Git | `git diff --check` aprovado. Índice vazio, HEAD no ponto de recuperação da fase 2 |

No catálogo do PostgreSQL 17 descartável foram confirmadas as oito migrações, 22 FKs compostas validadas, quatro exclusões temporais, os índices parciais `turmas_nome_classificado` e `turmas_nome_legado` e as quatro colunas de papel geradas. As expressões geram professor para atividade e responsabilidade, aluno para matrícula e psicólogo para designação. O ensaio SQL conferiu os predicados e a ordem das colunas dos índices. O comparador Prisma apontou apenas as quatro sugestões conhecidas de remoção de default. O SQL sugerido não foi aplicado. Schema, migrações e seed não mudaram em relação à fase 2.

O primeiro ensaio de navegador retomado identificou um timeout no modal de matrícula. A tela ainda procurava matrícula e categoria no resultado reduzido. A seleção foi adaptada ao nome. Na última revisão do resumo de atividades, o TypeScript identificou que uma versão poderia estar ausente. A projeção passou a percorrer somente as versões existentes e atuais.

## Arquivos desta entrega

```text
client/src/components/shared/HeaderSistema.tsx
client/src/contexts/AuthContext.tsx
client/src/pages/aluno/AplicacoesLegadasPage.tsx
client/src/pages/aluno/ExecutarAtividadePage.tsx
client/src/pages/aluno/FeedbackAtividadePage.tsx
client/src/pages/aluno/PainelAlunoPage.tsx
client/src/pages/comum/CentralNotificacoesPage.tsx
client/src/pages/professor/AlunosAcompanhamentoPage.tsx
client/src/pages/professor/AplicarAtividadePage.tsx
client/src/pages/professor/ConfirmacaoEnvioPage.tsx
client/src/pages/professor/DashboardProfessorPage.tsx
client/src/pages/professor/DetalhesTurmaPage.tsx
client/src/pages/professor/ErroSalvarAtividadePage.tsx
client/src/routes/AppRoutes.tsx
client/src/routes/ProtectedRoute.tsx
client/src/services/alunoService.ts
client/src/services/api.ts
client/src/services/atividadeAlunoDemoService.ts
client/src/services/atividadeService.ts
client/src/services/feedbackAlunoService.ts
client/src/services/notificacaoService.ts
client/src/services/progressoAlunoService.ts
client/src/services/respostaAlunoService.ts
client/src/services/turmaService.ts
client/src/services/vinculoAlunoTurmaService.ts
client/src/types/aluno.types.ts
client/src/types/notificacao.types.ts
client/src/types/turma.types.ts
client/src/utils/rascunhoAplicacaoAtividade.ts
client/tests/atividades.spec.ts
client/tests/privacidade.spec.ts
docs/integridade-privacidade-fase3.md
server/scripts/turmas-e2e.mjs
server/src/modules/aplicacoes/aplicacoes.routes.ts
server/src/modules/atividades/atividades.service.ts
server/src/modules/notificacoes/notificacoes.routes.ts
server/src/modules/turmas/turmas.routes.ts
server/src/modules/turmas/turmas.service.ts
server/tests/instituicoes.integration.test.ts
server/tests/revogacao.integration.test.ts
```

## Limites, consolidação e certificação

Os ensaios usaram dados fictícios, PostgreSQL local e Chrome em um único sistema. A navegação pelo histórico foi exercitada. A retenção efetiva de páginas em BFCache depende do navegador e não foi medida separadamente. A limpeza da aplicação não cobre capturas de tela, extensões ou cópias externas. A regressão concorrente verifica as ordens de execução descritas e não mede capacidade sob carga. As auditorias npm refletem os avisos conhecidos no momento da consulta.

As referências locais permaneceram em `ae708bce7594f8ccb75b4d9b8eb2656065042144` (main), `c4d6904fba4cd950903ee5cf96685d057c5f2dce` (baseline funcional) e `829e6360362b5441e0cd557319b6257399077d9a` (baseline de segurança).

O contêiner principal foi observado apenas pelo estado do Docker. A validação não leu tabelas nem calculou checksums dos dados principais. O banco de cada ensaio foi criado em armazenamento temporário independente e o contêiner da execução foi encerrado no final. Para produção, consumidores da API e interface precisam adotar os novos caminhos e DTOs na mesma implantação.

### Proposta de commits locais

1. `fix(aluno): isolar distribuicoes e concluir respostas em transacao` — rotas operacionais, resolver de links, consumidores do aluno e testes de independência, rollback e revogação.
2. `fix(privacidade): isolar rascunhos e invalidar respostas de sessoes antigas` — sessão, abas, navegação, envio, recuperação e testes de privacidade.
3. `fix(api): minimizar colecoes e alinhar notificacoes institucionais` — projeções, contratos docentes, painéis, modal, sino e acesso do administrador. Separar por trechos os arquivos compartilhados com o primeiro commit.
4. `test(e2e): validar o fluxo institucional e os contratos da fase 3` — cenários de ponta a ponta e auxiliares que dependem das três mudanças.
5. `docs: registrar integridade e privacidade da fase 3` — este relatório e evidências da regressão local.

### Certificação independente proposta

Após aprovação, revisar o diff e os arquivos novos, verificar autoria e segredos, consolidar a série e registrar o hash final. Abrir checkout limpo desse hash, instalar os dois lockfiles com `npm ci`, gerar o cliente Prisma, aplicar as oito migrações a um PostgreSQL descartável e carregar o seed fictício. Repetir o ensaio de catálogo, a comparação Prisma, os 59 cenários, builds, tipos, lint e quatro auditorias. Executar o fluxo de navegador com API, interface e banco exclusivos do ensaio. O Playwright versionado espera a interface em `localhost:5173` e os testes usam a API em `localhost:3000`. Reservar essas origens no ambiente separado ou encaminhá-las exclusivamente para os serviços de teste. Nesta execução as portas reais foram 15183 para a interface, 13010 para a API e 15433 para o PostgreSQL. Conferir a limpeza do checkout e comparar as referências certificadas antes de solicitar aprovação da publicação.
