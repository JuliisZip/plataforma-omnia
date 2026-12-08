# Omnia — integração da área pública

Integração da área pública à estrutura existente da plataforma, com preservação das funcionalidades internas e atualização dos recursos de acessibilidade.

## Telas

| Caminho | Acesso |
|---|---|
| `/` | Landing page pública (usuário autenticado segue para seu painel) |
| `/login` | Login visual original, integrado à sessão segura existente |
| `/cadastro` | Cadastro de aluno ou solicitação de professor/psicólogo |
| `/recuperar-senha` | Solicitação de link |
| `/redefinir-senha` | Tela pública; token válido necessário para alterar a senha |
| `/onboarding` | Prévia pública da personalização; após o primeiro login, segue ao painel do perfil |

As configurações visuais, tamanho de fonte, espaçamento, redução de animações e leitura de página estão disponíveis pela acessibilidade. As preferências permanecem locais ao navegador, separadas por conta. O CSS global de tema escuro foi mantido. A autorização das áreas internas continua exigindo sessão, perfil e vínculo institucional conforme a main.

## Alterações no backend

- Cadastro de aluno usa o endpoint existente. O cadastro de profissionais cria conta inativa e solicitação vinculada à instituição indicada. O campo adicional usa `codigo_origem` ou UUID da instituição. O administrador confirmado daquela instituição decide pelo painel administrativo; aprovação ativa a conta e cria vínculo, recusa mantém a conta inativa. A decisão é auditada. Reavaliação de recusas exige processo administrativo futuro; não há autocadastro de administrador.
- Recuperação de senha: token aleatório de 32 bytes, hash SHA-256 persistido, validade de 30 minutos, uso único; redefinição com bcrypt e revogação das sessões anteriores. Login/refresh e redefinição usam bloqueio do usuário para evitar corrida. Resposta genérica para solicitações de recuperação sem revelar existência de conta. Falhas de envio registradas no log sem endereço/token. O e-mail não é enviado enquanto o modo de envio não for configurado.
- Novas rotas: `POST /api/auth/solicitacoes-acesso`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/gestao/solicitacoes-acesso`, `PATCH /api/gestao/solicitacoes-acesso/:id`.
- Nova migração: `202612080001_publico`. Não apagar o banco existente; aplicar a migração em banco local de testes antes de homologar.

## Abrir no Windows (PowerShell)

Extraia o ZIP em uma pasta nova. Abra `plataforma-omnia-main` no VS Code. Use Node 22 e Docker Desktop. Se já tem a main rodando, aproveite a configuração local do grupo sem substituir o banco nem os segredos. Em ambiente novo, siga os passos do README principal, que provisiona banco de testes e contas de demonstração, ou o trecho abaixo.

Na raiz:

```powershell
node server/scripts/setup-local.mjs
docker compose -p omnia-publico up -d --wait db
npm.cmd ci --prefix server
npm.cmd ci --prefix client
cd server
npm.cmd run db:generate
```

**Para usar as contas fictícias com vínculos institucionais**, siga a parte de seleção do banco `_test` no README principal (o seed institucional só é executado em banco vazio de teste). O comando `node scripts/prepare-test-db.mjs` cria o banco descartável. Ajuste `NODE_ENV=test` e `DATABASE_URL` para o banco `_test` em `server/.env` antes de migrar. Não use banco real para testes. Para recuperar senha localmente, adicione `OMNIA_EMAIL_DEV=true` ao `server/.env` (somente ambiente não produtivo). Depois:

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

Abra um segundo terminal, na raiz do projeto:

```powershell
cd client
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

Abra `http://localhost:5173`. Não é necessário entrar para visualizar as páginas públicas. A senha das contas fictícias está em `SEED_PASSWORD` de `server/.env`; o código da escola demonstrativa é `seed-ficticio` quando o seed institucional foi realizado. Não compartilhe o `.env`.

## E-mail de recuperação

- Desenvolvimento: `OMNIA_EMAIL_DEV=true` escreve o link em um arquivo de e-mail privado numa pasta temporária do servidor, cujo caminho aparece no log. Não envia para uma caixa postal real. Abra o arquivo somente na máquina de desenvolvimento e remova-o após testar.
- Produção: configure `BREVO_API_KEY` e `OMNIA_EMAIL_FROM` (somente endereço verificado, sem nome ou sinais de menor/maior; para o Omnia: `omnia.plataforma@gmail.com`), além do `CORS_ORIGIN` HTTPS correto. Não há credenciais no ZIP. A entrega real depende dessa configuração externa e da autorização de envio transacional da conta Brevo. Não é necessário configurar SMTP ou um modelo de marketing. O modo arquivo é bloqueado em produção.

## Validação

Verificação realizada neste ambiente: TypeScript do cliente com dependências recuperadas do ZIP anterior; sintaxe do CSS com PostCSS. Ambas passaram. Não foi possível executar Vite (dependências nativas do ZIP antigo eram Windows), gerar o Prisma (download do engine bloqueado), instalar as versões exatas da main nem iniciar PostgreSQL. Portanto, o build final e o fluxo real com banco/e-mail não foram homologados.

Depois de instalar dependências e migrar um banco de teste, execute `npm.cmd run build` no client e no server, `npm.cmd test` e `npm.cmd run test:integration:publico` no server. Com o frontend rodando, execute no client `npx playwright test publico.spec.ts`. Os testes existentes de login foram adaptados ao primeiro acesso via onboarding. Também rode as demais suítes do README para detectar regressões.

A atualização inclui código-fonte, migração e testes. Revise as alterações e os resultados da integração contínua antes de integrar à branch principal.
