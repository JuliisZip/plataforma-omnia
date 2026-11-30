# Auditoria funcional do MVP

**Referência:** 2d2a586439f14972c44cdeee76103334996c1ab2. A jornada demonstrável já atravessa autoria, revisão humana designada, distribuição de uma versão aprovada, execução textual e feedback. As maiores lacunas para defender uma proposta de colaboração e recuperação de materiais são a ausência de reutilização entre autores e de uma alternativa curada quando a busca interna não encontra resultados. A prioridade acadêmica dessas lacunas depende do memorial do TCC.

## Validação nesta auditoria

No clone independente da origem certificada, reutilizamos os pacotes dos lockfiles já instalados e recompilamos frontend e backend. Prisma validate/generate e oito migrações existentes em banco PostgreSQL vazio e descartável passaram, assim como o seed fictício e o ensaio de catálogo. Resultado: 19/19 unitários e contratos, 31/31 HTTP/PostgreSQL e 10/10 Playwright. As 40 varreduras axe produziram zero violações automáticas. Login, contexto, curadoria, execução, persistência e logout foram exercitados; o teste de admin no navegador cobre acesso e navegação, enquanto gestão efetiva é coberta no backend. Os dados de ensaio foram isolados e o contêiner foi encerrado.

Persistem 29 critérios WCAG sem verificação integral, homologação com Firefox, NVDA e comandos por voz, revisão de aria-prohibited-attr, color-contrast e label-content-name-mismatch, e protocolo com usuários sujeito a autorização. Não há certificação global de WCAG ou LGPD.

## Inventário por operação

A tabela associa a interface ao módulo da API. O catálogo abaixo discrimina verbos, caminhos, arquivos e modelos. **Validada** significa exercitada no recorte descrito. **Parcial** indica uma parte ausente. **Integrada** indica implementação com cobertura funcional incompleta. Em operações ausentes, não há endpoint, persistência ou teste positivo.

| Operação e perfil | Página, módulo e persistência | Autorização e evidência | Estado e pendência |
|---|---|---|---|
| Cadastro público | auth/register → auth.service → Usuario | Schema aceita aluno, autenticação testada em auth.integration. Criar conta não concede matrícula. | Somente backend. Sem fluxo público de inscrição na UI. |
| Entrar, renovar, sair e consultar identidade, quatro perfis | LoginPage, AuthContext, auth/browser, auth/me → Usuario e Sessao | Perfil lido no servidor, rotação de sessão, cookie HttpOnly; auth.spec e privacidade.spec verificam recarga e logout entre abas. | Validada. Clientes fora do navegador dispõem das rotas de token. |
| Perfil, edição e ciclo de conta | PerfilContaPage lê nome, e-mail e papel da sessão | Consulta individual; bloqueio de conta desativada testado no backend. | Consulta validada. Edição, troca/reset de senha, desativação por interface, gestão de papéis e convites ausentes. Encerrar vínculo tem efeito diferente de desativar identidade. |
| Google e correio | Nenhum provedor OAuth, SMTP, callback ou fluxo de recuperação encontrado | Login por credencial local; seed para demonstração. | Ausentes; dependem de decisão de identidade, domínio e entrega de mensagens. |
| Contexto escolar, profissionais | HeaderSistema, ProtectedRoute, auth/instituicoes, contexto.ts → vinculos_institucionais | Escola selecionada é conferida pelo backend. instituicoes.spec e privacidade.spec cobrem troca e descarte. | Validada. |
| Painel docente e acompanhamento | DashboardProfessorPage, AlunosAcompanhamentoPage, DetalhesTurmaPage → turmas e atividades | Consulta restrita pela escola e responsabilidade vigente; turmas.spec exercita acompanhamento. | Integrada. Sem certificação de todos os totais, filtros e estados sem dados. |
| Turma, elegibilidade, matrícula e remoção | turmaService, vinculoAlunoTurmaService → turmas.service → Turma, Matricula, periodos_matricula, responsabilidades_docentes | Professor responsável e aluno elegível na escola. Fim de período revoga destinatários; rematrícula exige redistribuição. turmas e revogacao.integration. | Validada na amostra. |
| Criação, edição, versões, envio e ajustes | NovaAtividadeModal, EditarAtividadePage, detalhes → atividades.service → Atividade, AtividadeVersao, Curadoria | Autor e vínculo da escola; versão aprovada preservada. atividades.integration e atividades.spec. | Validada no fluxo principal. Homologar cada estado de edição/reenvio no navegador. |
| Favoritos, busca e filtros do professor | MinhasAtividadesPage, favoritosAtividade, atividades e favoritos → Favorito | Escola, autor e usuário. Busca e status da própria coleção. | Integrada. Falta E2E específico para favoritamento e combinação de filtros. |
| Distribuição, datas e destinatários | AplicarAtividadePage, atividadeService → aplicacoes.routes → Aplicacao e AplicacaoAluno | Versão autorizada e turma do professor; datas/períodos controlam operações. E2E valida turma completa, integração cobre independência e concorrência. | Validada na amostra; testar todas as variantes de subconjunto e sem aviso na UI. |
| Curadoria, fila, parecer, histórico e substituição | Fila e RevisaoAtividadePage, HistoricoValidacoesPage → curadoria/atividades.service → designacoes_curadoria, Curadoria, AtividadeVersao | Psicólogo designado no escopo da versão. Histórico respeita vínculo; administrador pode substituir. Sem acesso operacional do psicólogo a respostas individuais. instituicoes.integration e atividades.spec. | Validada na amostra. Parecer é comunicação estruturada. A página separada de ajustes exige distinguir o caminho funcional pela revisão. |
| Painel e histórico do aluno | PainelAlunoPage, AplicacoesLegadasPage → aluno/painel e atividades/:id/aplicacoes → aplicações, progresso | Próprio destinatário; links antigos resolvem pela distribuição autorizada. Histórico observável por registros do painel. | Validada na amostra; sem afirmação de relatório histórico independente. |
| Executar, pausar, retomar e concluir | ExecutarAtividadePage, serviços de resposta e progresso → aluno/aplicacoes → ProgressoAtividade e RespostaAtividade | Sessão, escola, período e destinatário ativo. PUT confirmado, conclusão atômica, repetição segura; testes de revogação, rollback e tentativas concorrentes. | Validada. Rascunho em memória pode se perder se a aba fechar antes da confirmação. |
| Feedback opcional | FeedbackAtividadePage, feedbackAlunoService → aluno/aplicacoes/:id/feedback → FeedbackAtividade | Próprio destinatário concluído. E2E envia, recarrega e verifica persistência. | Validada. Retorno sem envio verificado na certificação anterior. |
| Preferências, leitura e estado cognitivo | ConfiguracoesAcessibilidadeModal, contexto de preferências, execução e feedback | Preferências locais por usuário, fala dependente do navegador; testes a 320 px, três temas, fonte e espaçamento, troca de conta. | Validada na amostra. Homologação humana e em outras tecnologias pendente. |
| Gestão administrativa | PainelAdministrativoPage usa PaginaEmConstrucao. gestao.routes implementa consultas, confirmação/encerramento, transferência docente, matrícula, designação e aprovação de lote → vínculos, períodos, designações, eventos_gestao e conciliacao_legado | Admin da escola; alvo elegível e motivo nas operações auditáveis. Não pode confirmar seu próprio vínculo nem promover admin. Integração institucional. | Operações somente backend; painel somente frontend. Criar escola, primeiro admin e vínculos iniciais requer seed/importação controlada. Sem CRUD geral de identidades. |
| Notificações pessoais e profissionais | Central, notificacaoService → notificacoes.routes → Notificacao | Destinatário e contexto; leitura e aviso de distribuição no E2E. | Integrada; leitura em massa e todos os filtros carecem de E2E. Não inferir emissão em cada decisão ou substituição pela existência de uma central. |
| Biblioteca colaborativa | Minhas atividades, curadoria e favoritos | Autoria e versão existem. Publicar para alunos não autoriza outro professor a pesquisar, copiar ou redistribuir o material. | Parcial. Ausentes catálogo compartilhado, licença, atribuição derivada e política de retirada. |
| Recomendações, recuperação externa, painel inteligente | RecomendacaoInteligentePage e páginas informativas | Sem módulo de busca externa, fonte catalogada, índice, NLP, similaridade, modelo, chave ou custo de provedor identificado. | Interface informativa. Busca sem resultado não aciona recuperação externa. Sem validação de fontes, bibliografia ou tratamento de indisponibilidade de provedor. |
| Conversas e mensagens | ConversasPage | Sem endpoint ou modelo de mensagens. Os pareceres da curadoria têm finalidade específica. | Somente frontend. Retenção, destinatários, moderação e consentimento precisam de decisão antes de qualquer integração. |
| Anexos, uploads, materiais complementares | NovaAtividadeModal e execução; resposta da API limita anexos a lista vazia | Controles e conversão de demonstração não constituem armazenamento autorizado. Sem download autenticado, expurgo ou backup de objetos. | Parcial/simulada. Formato, tamanho e permissões teriam de ser verificados no servidor. |
| Concentração, guia de leitura, pré-ajustes | Propostas do plano cognitivo | Sem autorização de implementação nem evidência humana de benefício. | Fora do escopo atual. |

## Infraestrutura e evidências operacionais

Monólito modular Express com TypeScript, Prisma e PostgreSQL 17. React usa Axios e React Router, com build estático por Vite. Compose sobe apenas o banco em loopback com volume e healthcheck; API e frontend têm processos próprios. A rota health verifica vida do processo. As chaves de configuração incluem DATABASE_URL, JWT_SECRET, CORS_ORIGIN, PORT, NODE_ENV, POSTGRES_PASSWORD e SEED_PASSWORD no ensaio. Valores privados não são necessários para ler este inventário. O fluxo depende de Node 22, npm, Docker e Chrome para Playwright. Não foi identificado deploy versionado nem hospedagem provisionada pelo projeto. GitHub Actions cobre o backend quando seus caminhos mudam, com PostgreSQL descartável, tipos, build e testes. Não executa nessa configuração a jornada completa frontend/axe. A certificação institucional registra backup e restauração em instâncias separadas; seus tempos com fixture pequena não constituem garantia operacional. O README conserva contagem histórica de testes que precisa ser atualizada na futura documentação. Comparação com arquitetura acadêmica original depende do memorial.

**Limites.** Inventário estático e jornadas automatizadas, sem uso de produção. Código com nome Demo ou Mock pode chamar a API real, como atividadeAlunoDemoService e atividadeService. A presença de fixtures em src/mocks não comprova uso em execução. Os indícios mais relevantes de incompletude são páginas de construção, operações administrativas sem formulário e o contrato de anexos; a procura literal por TODO/FIXME não é um teste funcional de todos os botões. Estados individuais de interface fora das jornadas seguem sem homologação integral.

### Versões efetivas pelos lockfiles

client — react 18.3.1, react-router-dom 7.18.7, vite 6.4.6, typescript 5.6.3, @playwright/test 1.64.1, axe-core 4.14.1.

server — express 5.3.0, prisma 7.10.1, @prisma/client 7.10.1, pg 8.23.1, typescript 5.9.3, zod 4.6.7.

## Catálogo de recursos HTTP

Cada grupo usa o arquivo indicado como implementação ou delega ao serviço do mesmo módulo. Prefixo comum /api.

### server/src/modules/aplicacoes/aplicacoes.routes.ts

- POST /api/aplicacoes
- GET /api/aplicacoes
- GET /api/aluno/painel
- GET /api/aluno/atividades/:id/aplicacoes
- GET /api/aluno/aplicacoes/:id
- POST /api/aluno/aplicacoes/:id/iniciar
- PATCH /api/aluno/aplicacoes/:id/progresso
- PATCH /api/aluno/aplicacoes/:id/concluir
- GET /api/aluno/aplicacoes/:id/resposta
- PUT /api/aluno/aplicacoes/:id/resposta
- GET /api/aluno/aplicacoes/:id/feedback
- POST /api/aluno/aplicacoes/:id/feedback

### server/src/modules/atividades/atividades.routes.ts

- GET /api/atividades
- POST /api/atividades
- GET /api/atividades/:id
- GET /api/atividades/:id/versoes
- PATCH /api/atividades/:id
- PATCH /api/atividades/:id/enviar-curadoria
- GET /api/atividades/:id/ajustes-pendentes
- POST /api/atividades/:id/reenviar
- GET /api/curadoria/historico
- GET /api/curadoria/fila
- GET /api/curadoria/atividades/:id
- POST /api/curadoria/:id/{aprovar,recusar,solicitar-ajustes} (três handlers gerados em laço)

### server/src/modules/auth/auth.routes.ts

- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/refresh
- GET /api/auth/instituicoes
- GET /api/auth/me
- POST /api/auth/logout
- POST /api/auth/browser/login
- POST /api/auth/browser/refresh
- POST /api/auth/browser/logout

### server/src/modules/favoritos/favoritos.routes.ts

- GET /api/favoritos
- PUT /api/favoritos/:atividadeId
- DELETE /api/favoritos/:atividadeId

### server/src/modules/instituicoes/gestao.routes.ts

- GET /api/gestao/vinculos
- PATCH /api/gestao/vinculos/:id/confirmar
- PATCH /api/gestao/vinculos/:id/encerrar
- PUT /api/gestao/turmas/:id/responsabilidade
- GET /api/gestao/versoes-pendentes
- PUT /api/gestao/versoes/:id/designacao
- PUT /api/gestao/turmas/:id/matriculas/:aluno
- DELETE /api/gestao/turmas/:id/matriculas/:aluno
- POST /api/gestao/lotes/:id/aprovar

### server/src/modules/notificacoes/notificacoes.routes.ts

- GET /api/notificacoes/nao-lidas/quantidade
- GET /api/notificacoes
- PATCH /api/notificacoes/:id/lida
- PATCH /api/notificacoes/marcar-todas-lidas

### server/src/modules/turmas/turmas.routes.ts

- GET /api/turmas
- POST /api/turmas
- GET /api/turmas/acompanhamento
- GET /api/turmas/:id/destinatarios
- GET /api/turmas/:id
- PATCH /api/turmas/:id
- GET /api/turmas/:id/alunos/disponiveis
- POST /api/turmas/:id/alunos
- DELETE /api/turmas/:id/alunos/:alunoId
- PATCH /api/turmas/:id/alunos/:alunoId/acompanhamento

- GET /api/health — app.ts, público.

## Rotas montadas e componentes de entrada

- /login → LoginPage
- / → HomeRedirect
- /painel → HomeRedirect
- /professor/painel → DashboardProfessorPage
- /professor/turmas → MinhasTurmasPage
- /professor/turmas/:id → DetalhesTurmaPage
- /professor/turmas/:id/alunos/:alunoId → DetalhesAlunoPage
- /professor/acompanhamento → AlunosAcompanhamentoPage
- /professor/atividades → MinhasAtividadesPage
- /professor/atividades/:id → DetalhesAtividadePage
- /professor/atividades/:id/editar → EditarAtividadePage
- /professor/atividades/:id/ajustes → AjustarAtividadePage
- /professor/atividades/:id/aplicar → AplicarAtividadePage
- /professor/atividades/:id/aplicar/sucesso → ConfirmacaoEnvioPage
- /professor/atividades/:id/aplicar/erro → ErroSalvarAtividadePage
- /psicologo/curadoria → FilaDeCuradoriaPage
- /psicologo/curadoria/:id → RevisaoAtividadePage
- /psicologo/curadoria/:id/ajustes → SolicitarAjustesPage
- /psicologo/historico → HistoricoValidacoesPage
- /aluno/painel → PainelAlunoPage
- /aluno/atividades/:id/executar → AplicacoesLegadasPage
- /aluno/aplicacoes/:id/executar → ExecutarAtividadePage
- /aluno/atividades/:id/feedback → AplicacoesLegadasPage
- /aluno/aplicacoes/:id/feedback → FeedbackAtividadePage
- /recomendacoes → RecomendacaoInteligentePage
- /administracao → PainelAdministrativoPage
- /perfil → PerfilContaPage
- /notificacoes → CentralNotificacoesPage
- /conversas → ConversasPage
- * → PaginaNaoEncontrada

### Páginas e componentes presentes no código (inclui componentes auxiliares e legados)

- client/src/components/professor/NovaAtividadeModal.tsx
- client/src/components/professor/TurmaForm.tsx
- client/src/components/professor/VersoesAtividade.tsx
- client/src/components/shared/AtipicidadeBadge.tsx
- client/src/components/shared/AtividadeCard.tsx
- client/src/components/shared/AtividadeFavoritaCard.tsx
- client/src/components/shared/ConfiguracoesAcessibilidadeModal.tsx
- client/src/components/shared/DialogoModal.tsx
- client/src/components/shared/FilaDeCuradoriaCard.tsx
- client/src/components/shared/FooterSistema.tsx
- client/src/components/shared/HeaderSistema.tsx
- client/src/components/shared/PaginaEmConstrucao.tsx
- client/src/components/shared/SistemaLayout.tsx
- client/src/components/shared/StatusAtividadeBadge.tsx
- client/src/pages/administracao/PainelAdministrativoPage.tsx
- client/src/pages/aluno/AplicacoesLegadasPage.tsx
- client/src/pages/aluno/ExecutarAtividadePage.tsx
- client/src/pages/aluno/FeedbackAtividadePage.tsx
- client/src/pages/aluno/PainelAlunoPage.tsx
- client/src/pages/aluno/RecomendacaoInteligentePage.tsx
- client/src/pages/comum/CentralNotificacoesPage.tsx
- client/src/pages/comum/ConversasPage.tsx
- client/src/pages/comum/LoginPage.tsx
- client/src/pages/comum/PaginaNaoEncontrada.tsx
- client/src/pages/comum/PainelInteligentePage.tsx
- client/src/pages/comum/PerfilContaPage.tsx
- client/src/pages/comum/RecomendacaoInteligentePage.tsx
- client/src/pages/professor/AjustarAtividadePage.tsx
- client/src/pages/professor/AlunosAcompanhamentoPage.tsx
- client/src/pages/professor/AplicarAtividadePage.tsx
- client/src/pages/professor/ConfirmacaoEnvioPage.tsx
- client/src/pages/professor/ConversasPage.tsx
- client/src/pages/professor/DashboardProfessorPage.tsx
- client/src/pages/professor/DetalhesAlunoPage.tsx
- client/src/pages/professor/DetalhesAtividadePage.tsx
- client/src/pages/professor/DetalhesTurmaPage.tsx
- client/src/pages/professor/EditarAtividadePage.tsx
- client/src/pages/professor/ErroSalvarAtividadePage.tsx
- client/src/pages/professor/HistoricoCuradoriaAtividadePage.tsx
- client/src/pages/professor/MinhasAtividadesPage.tsx
- client/src/pages/professor/MinhasTurmasPage.tsx
- client/src/pages/psicologo/FilaDeCuradoriaPage.tsx
- client/src/pages/psicologo/HistoricoValidacoesPage.tsx
- client/src/pages/psicologo/RevisaoAtividadePage.tsx
- client/src/pages/psicologo/SolicitarAjustesPage.tsx

### Serviços de cliente e módulos de servidor

- client/src/services/alunoService.ts
- client/src/services/api.ts
- client/src/services/atividadeAlunoDemoService.ts
- client/src/services/atividadeService.ts
- client/src/services/curadoriaService.ts
- client/src/services/feedbackAlunoService.ts
- client/src/services/historicoValidacoesService.ts
- client/src/services/notificacaoService.ts
- client/src/services/progressoAlunoService.ts
- client/src/services/respostaAlunoService.ts
- client/src/services/turmaService.ts
- client/src/services/vinculoAlunoTurmaService.ts
- server/src/modules/aplicacoes/aplicacoes.routes.ts
- server/src/modules/atividades/atividades.routes.ts
- server/src/modules/atividades/atividades.schemas.ts
- server/src/modules/atividades/atividades.service.ts
- server/src/modules/auth/auth.middleware.ts
- server/src/modules/auth/auth.routes.ts
- server/src/modules/auth/auth.service.ts
- server/src/modules/favoritos/favoritos.routes.ts
- server/src/modules/instituicoes/contexto.ts
- server/src/modules/instituicoes/gestao.routes.ts
- server/src/modules/instituicoes/legado.ts
- server/src/modules/notificacoes/notificacoes.routes.ts
- server/src/modules/turmas/turmas.routes.ts
- server/src/modules/turmas/turmas.service.ts

### Fontes documentais localizadas

- README.md
- client/README.md
- docs/acessibilidade-cognitiva-sensorial-fase2.md
- docs/acessibilidade-tecnica-correcoes-complementares.md
- docs/acessibilidade-tecnica-fase1.md
- docs/api-contract.md
- docs/architecture.md
- docs/auditoria-tecnica.md
- docs/certificacao-acessibilidade-inclusao.md
- docs/certificacao-acessibilidade-tecnica-complementar.md
- docs/certificacao-acessibilidade-tecnica-fase1.md
- docs/certificacao-autorizacao-integridade-p0.md
- docs/certificacao-institucional-p0.md
- docs/consolidacao-p0.md
- docs/der-institucional-revisao.md
- docs/der.dbml
- docs/diagnostico-acessibilidade-wcag21.md
- docs/diagnostico-autorizacao-p0.md
- docs/frontend-auth.md
- docs/integridade-privacidade-fase3.md
- docs/plano-acessibilidade-cognitiva-sensorial.md
- docs/plano-institucional-p0.md
- docs/seguranca-p0.md
- server/README.md

### Testes e ensaios disponíveis

- client/tests/acessibilidade.spec.ts
- client/tests/atividades.spec.ts
- client/tests/auditarAxe.ts
- client/tests/auth.spec.ts
- client/tests/instituicoes.spec.ts
- client/tests/privacidade.spec.ts
- client/tests/turmas.spec.ts
- server/tests/atividades.integration.test.ts
- server/tests/auth.integration.test.ts
- server/tests/auth.test.ts
- server/tests/ensaio-legado-institucional.sql
- server/tests/escola.fixture.ts
- server/tests/instituicoes.integration.test.ts
- server/tests/integridade-institucional.sql
- server/tests/revogacao-legado.integration.test.ts
- server/tests/revogacao.integration.test.ts
- server/tests/turmas.integration.test.ts
- server/tests/validation.test.ts

### Modelos de persistência

Usuario, Turma, Matricula, Sessao, Atividade, AtividadeVersao, Curadoria, Aplicacao, AplicacaoAluno, ProgressoAtividade, RespostaAtividade, FeedbackAtividade, Notificacao, Favorito, conciliacao_legado, designacoes_curadoria, eventos_gestao, instituicoes, periodos_matricula, responsabilidades_docentes, vinculos_institucionais.
