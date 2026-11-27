# Proposta de consolidação do Omnia

A base é a branch `feat/concluir-area-aluno`, em `c535c8558691`. A referência local de `origin/feat/concluir-area-aluno` aponta para o mesmo commit. O remoto configurado é `github.com/JuliisZip/plataforma-omnia.git`. O estado do servidor remoto não foi consultado. A proposta cria a branch local **`release/omnia-baseline-validada`** nesse ponto, com os quatro commits abaixo.

| Ordem | Mensagem | Conteúdo |
|---|---|---|
| 1 | `feat(api): consolidar persistência e serviços do Omnia` | API, schema, migrações existentes, seed, dependências declaradas, Compose e geração de configuração privada. |
| 2 | `feat(web): integrar perfis e fluxo de atividades à API` | Cliente, serviços, telas e configuração pública. Retirar somente do índice o ambiente local do cliente. |
| 3 | `test(regression): preservar suítes de API e navegador` | Suítes, helpers, configuração Playwright e CI de backend. |
| 4 | `docs: documentar reprodução e auditoria da entrega` | Guia de instalação, arquitetura, contrato, DER, regressão e auditoria. |

## Estado e segurança

O log da extensão Git do VS Code registrava instalação ausente. O terminal também não encontrava o executável. O Git for Windows 2.56.1 foi instalado pelo WinGet, com hash do instalador verificado. O comando responde por `C:\Program Files\Git\cmd\git.exe` e a pasta consta do PATH de máquina. Reabra o VS Code se um terminal que já estava aberto ainda usar o PATH anterior. A extensão Git embutida está presente. As configurações de usuário verificadas não desativam o Git nem definem caminho alternativo. A autoria dos commits precisa ser definida para este repositório.

Os três commits de referência mais recentes são `c535c85` (Omnia 2.9.1), `8ce0a02` (área do aluno) e `64f9479` (curadoria, histórico e notificações). A proposta preserva essa sequência. O destino é uma branch nova local e o índice estava vazio na preparação.

O Compose passou a ler a senha do ambiente. O exemplo de conexão contém marcador, e o gerador cria senhas aleatórias para instalações novas. No ambiente existente, o gerador preservou a configuração do servidor e criou um arquivo privado na raiz para o Compose com a credencial já utilizada pelo volume. A senha efetiva do banco existente não foi rotacionada. A varredura comparou os arquivos propostos com os segredos efetivos locais e procurou assinaturas comuns de chaves e tokens. Nenhuma correspondência nesses arquivos nem nos blobs alcançáveis pelas branches locais e pelas referências locais do remoto. Os dois objetos internos citados na auditoria anterior ficam fora desse último recorte. Exemplos de testes e credenciais fictícias do PostgreSQL efêmero de CI foram revisados separadamente.

## Excluídos

| Classe | Arquivos e tratamento |
|---|---|
| Credenciais e ambiente privado | `.env` da raiz, `server/.env`, `client/.env`, demais `.env.*` privados, chaves e certificados privados. Os exemplos públicos são incluídos. A retirada de `client/.env` do índice aguarda aprovação e preservará o arquivo local. |
| Dependências instaladas | `client/node_modules/` e `server/node_modules/`. Ambos os manifests e lockfiles entram. |
| Builds e temporários | `dist/`, `dist-ssr/`, `*.tsbuildinfo`, logs, cobertura, relatórios e `client/test-results/`. |
| Editor | `server/workspace.code-workspace` vazio e configurações pessoais ignoradas. |

## Evidência antes do commit

Na árvore de trabalho, os builds e os tipos passaram, assim como os 11 testes de autenticação, os 13 de integração com PostgreSQL em `omnia_test` e os seis Playwright em 37,4 s com as contas fictícias locais. A atividade temporária foi removida e a verificação encontrou zero registros de domínio vinculados. O Compose validou a configuração silenciosamente. O próximo aceite é repetir instalação pelas versões dos lockfiles, migrações em banco novo, seed, builds e os mesmos testes a partir do HEAD da branch aprovada. O [guia para outro integrante](../README.md) descreve o ensaio.

## Manifesto dos commits propostos

Os caminhos abaixo representam inclusões ou atualizações em relação ao commit de origem. Arquivos já rastreados e sem alteração são herdados desse commit.

### Commit 1

| Estado | Classe | Caminho |
|---|---|---|
| Modificado | configuração | `.gitignore` |
| Novo | configuração | `docker-compose.yml` |
| Novo | configuração | `server/.env.example` |
| Novo | configuração | `server/prisma.config.ts` |
| Novo | configuração | `server/scripts/setup-local.mjs` |
| Novo | configuração | `server/src/config.ts` |
| Novo | configuração | `server/tsconfig.json` |
| Novo | configuração | `server/tsconfig.test.json` |
| Novo | código-fonte | `server/prisma/schema.prisma` |
| Novo | código-fonte | `server/prisma/seed.ts` |
| Novo | código-fonte | `server/src/app.ts` |
| Novo | código-fonte | `server/src/main.ts` |
| Novo | código-fonte | `server/src/modules/aplicacoes/aplicacoes.routes.ts` |
| Novo | código-fonte | `server/src/modules/atividades/atividades.routes.ts` |
| Novo | código-fonte | `server/src/modules/atividades/atividades.schemas.ts` |
| Novo | código-fonte | `server/src/modules/atividades/atividades.service.ts` |
| Novo | código-fonte | `server/src/modules/auth/auth.middleware.ts` |
| Novo | código-fonte | `server/src/modules/auth/auth.routes.ts` |
| Novo | código-fonte | `server/src/modules/auth/auth.service.ts` |
| Novo | código-fonte | `server/src/modules/favoritos/favoritos.routes.ts` |
| Novo | código-fonte | `server/src/modules/notificacoes/notificacoes.routes.ts` |
| Novo | código-fonte | `server/src/modules/turmas/turmas.routes.ts` |
| Novo | código-fonte | `server/src/modules/turmas/turmas.service.ts` |
| Novo | código-fonte | `server/src/shared/database.ts` |
| Novo | código-fonte | `server/src/shared/errors.ts` |
| Novo | código-fonte | `server/src/shared/logger.ts` |
| Novo | dependências declaradas | `server/package-lock.json` |
| Novo | dependências declaradas | `server/package.json` |
| Novo | migração | `server/prisma/migrations/202610180001_auth/migration.sql` |
| Novo | migração | `server/prisma/migrations/202611020001_turmas/migration.sql` |
| Novo | migração | `server/prisma/migrations/202611230001_atividades/migration.sql` |
| Novo | migração | `server/prisma/migrations/202611260001_aplicacoes/migration.sql` |
| Novo | migração | `server/prisma/migrations/migration_lock.toml` |

### Commit 2

| Estado | Classe | Caminho |
|---|---|---|
| Modificado | configuração | `client/.env.example` |
| Modificado | configuração | `client/vite.config.ts` |
| Modificado | código-fonte | `client/src/components/shared/HeaderSistema.tsx` |
| Modificado | código-fonte | `client/src/components/shared/SistemaLayout.tsx` |
| Modificado | código-fonte | `client/src/main.tsx` |
| Modificado | código-fonte | `client/src/pages/aluno/ExecutarAtividadePage.tsx` |
| Modificado | código-fonte | `client/src/pages/aluno/FeedbackAtividadePage.tsx` |
| Modificado | código-fonte | `client/src/pages/aluno/PainelAlunoPage.tsx` |
| Modificado | código-fonte | `client/src/pages/comum/CentralNotificacoesPage.tsx` |
| Modificado | código-fonte | `client/src/pages/comum/PerfilContaPage.tsx` |
| Modificado | código-fonte | `client/src/pages/professor/AjustarAtividadePage.tsx` |
| Modificado | código-fonte | `client/src/pages/professor/DashboardProfessorPage.tsx` |
| Modificado | código-fonte | `client/src/pages/professor/DetalhesAlunoPage.tsx` |
| Modificado | código-fonte | `client/src/pages/professor/DetalhesAtividadePage.tsx` |
| Modificado | código-fonte | `client/src/pages/professor/DetalhesTurmaPage.tsx` |
| Modificado | código-fonte | `client/src/pages/professor/MinhasAtividadesPage.tsx` |
| Modificado | código-fonte | `client/src/pages/professor/MinhasTurmasPage.tsx` |
| Modificado | código-fonte | `client/src/routes/AppRoutes.tsx` |
| Modificado | código-fonte | `client/src/services/alunoService.ts` |
| Modificado | código-fonte | `client/src/services/api.ts` |
| Modificado | código-fonte | `client/src/services/atividadeService.ts` |
| Modificado | código-fonte | `client/src/services/curadoriaService.ts` |
| Modificado | código-fonte | `client/src/services/feedbackAlunoService.ts` |
| Modificado | código-fonte | `client/src/services/historicoValidacoesService.ts` |
| Modificado | código-fonte | `client/src/services/notificacaoService.ts` |
| Modificado | código-fonte | `client/src/services/progressoAlunoService.ts` |
| Modificado | código-fonte | `client/src/services/respostaAlunoService.ts` |
| Modificado | código-fonte | `client/src/services/turmaService.ts` |
| Modificado | código-fonte | `client/src/services/vinculoAlunoTurmaService.ts` |
| Modificado | código-fonte | `client/src/types/atividade.types.ts` |
| Modificado | código-fonte | `client/src/types/curadoria.types.ts` |
| Modificado | código-fonte | `client/src/utils/favoritosAtividade.ts` |
| Modificado | dependências declaradas | `client/package-lock.json` |
| Modificado | dependências declaradas | `client/package.json` |
| Novo | código-fonte | `client/src/components/professor/TurmaForm.tsx` |
| Novo | código-fonte | `client/src/components/professor/VersoesAtividade.tsx` |
| Novo | código-fonte | `client/src/contexts/AuthContext.tsx` |
| Novo | código-fonte | `client/src/pages/comum/LoginPage.tsx` |
| Novo | código-fonte | `client/src/pages/professor/EditarAtividadePage.tsx` |
| Novo | código-fonte | `client/src/routes/ProtectedRoute.tsx` |
| Novo | código-fonte | `client/src/services/atividadeAlunoDemoService.ts` |

### Commit 3

| Estado | Classe | Caminho |
|---|---|---|
| Novo | configuração de testes | `.github/workflows/backend.yml` |
| Novo | configuração de testes | `client/playwright.config.ts` |
| Novo | teste ou suporte | `client/tests/atividades.spec.ts` |
| Novo | teste ou suporte | `client/tests/auth.spec.ts` |
| Novo | teste ou suporte | `client/tests/turmas.spec.ts` |
| Novo | teste ou suporte | `server/scripts/atividades-e2e.mjs` |
| Novo | teste ou suporte | `server/scripts/prepare-test-db.mjs` |
| Novo | teste ou suporte | `server/scripts/smoke-auth.mjs` |
| Novo | teste ou suporte | `server/scripts/turmas-e2e.mjs` |
| Novo | teste ou suporte | `server/tests/atividades.integration.test.ts` |
| Novo | teste ou suporte | `server/tests/auth.integration.test.ts` |
| Novo | teste ou suporte | `server/tests/auth.test.ts` |
| Novo | teste ou suporte | `server/tests/turmas.integration.test.ts` |

### Commit 4

| Estado | Classe | Caminho |
|---|---|---|
| Modificado | documentação | `client/README.md` |
| Novo | documentação | `README.md` |
| Novo | documentação | `docs/api-contract.md` |
| Novo | documentação | `docs/architecture.md` |
| Novo | documentação | `docs/auditoria-tecnica.md` |
| Novo | documentação | `docs/consolidacao-p0.md` |
| Novo | documentação | `docs/der.dbml` |
| Novo | documentação | `docs/frontend-auth.md` |
| Novo | documentação | `server/README.md` |
