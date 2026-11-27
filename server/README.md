# Omnia API

API em Express 5 e TypeScript com PostgreSQL e Prisma 7.10. Os módulos de autenticação, turmas, atividades, curadoria, aplicações, aluno, notificações e favoritos estão montados em `src/app.ts`. O [contrato HTTP](../docs/api-contract.md) descreve as rotas e os perfis.

## Executar localmente

Pré-requisitos: Node.js 22.16 ou posterior da linha 22 e Docker Compose. Também é possível usar um PostgreSQL existente.

Em um novo ambiente local, execute na raiz. O gerador cria os arquivos de ambiente ignorados e preserva configurações existentes.

```sh
node server/scripts/setup-local.mjs
docker compose up -d db
cd server
npm ci
npm run db:generate
npm run db:validate
npm run db:migrate
npm run db:seed
npm run dev
```

API: `http://localhost:3000/api`. Health: `GET /api/health` (verifica processo; inicialização conecta ao banco). Credenciais demonstrativas: `aluno@omnia.example`, `professor@omnia.example`, `psicologo@omnia.example`, `admin@omnia.example`, com a senha definida em `SEED_PASSWORD`. O seed não altera contas existentes e é bloqueado com `NODE_ENV=production`.

As credenciais do Compose são apenas locais; o PostgreSQL fica publicado no loopback. Não utilizar essas credenciais em hospedagem.

## Contrato implementado

Todos os caminhos abaixo têm prefixo `/api`. Envelope: `{ success: true, data }`; falhas: `{ success: false, code, message, details? }`.

| Método/caminho | Entrada | Saída em `data` / status |
|---|---|---|
| POST `/auth/register` | `{ nome, email, senha, perfil?: "aluno" }` | usuário seguro / 201 |
| POST `/auth/login` | `{ email, senha }` | `{ token, refreshToken, expiresIn: 900, usuario }` / 200 |
| GET `/auth/me` | Bearer token | usuário seguro / 200 |
| POST `/auth/refresh` | `{ refreshToken }` | `{ token, refreshToken, expiresIn: 900 }` / 200 |
| POST `/auth/logout` | Bearer token | `null` / 200 |

Usuário seguro: `{ id, nome, email, perfil }`. E-mail é normalizado para minúsculas. Cadastro público é restrito a aluno; contas profissionais são provisionadas por operação administrativa futura e, em desenvolvimento, pelo seed. Campos desconhecidos são rejeitados.

Exemplo de login:

```http
POST /api/auth/login
Content-Type: application/json

{"email":"aluno@omnia.example","senha":"sua-senha-de-demonstracao"}
```

Senhas usam bcrypt com custo 12 e limite de 72 bytes; cadastro exige pelo menos 12 caracteres. JWT dura 15 minutos, possui emissor e destinatário verificados e referencia uma sessão persistida. Refresh é opaco, armazenado como SHA-256, rotativo e expira em 7 dias sem extensão automática. Rotação revoga o access token anterior; logout revoga a sessão atual. Cada requisição consulta a sessão e o perfil atual do banco.

Erros: 400 entrada inválida; 401 credencial/token inválido, sessão expirada/revogada ou conta inativa; 403 perfil sem permissão; 409 e-mail duplicado; 413 corpo excessivo; 429 limite de tentativas; 500 erro interno. Login/cadastro/refresh compartilham limite de 20 tentativas por IP a cada 15 minutos, em memória por processo. Antes de múltiplas instâncias, configurar store compartilhado e proxy confiável explicitamente.

## Organização

`app.ts` configura HTTP; `main.ts` conecta banco e inicia servidor; `modules/auth` contém rotas, validação, middleware e regras de sessão; `shared` reúne infraestrutura. As rotas de domínio verificam também o proprietário, o destinatário ou o escopo da curadoria. Prisma concentra persistência; introduzir repositórios específicos quando houver consultas/regras que justifiquem essa separação.

## Verificação

Scripts auxiliares (executar na pasta `server`):

- `node scripts/setup-local.mjs`: cria `.env` com segredos aleatórios se o arquivo ainda não existir. Não imprime segredos nem substitui configurações existentes.
- `node scripts/prepare-test-db.mjs`: cria `omnia_test` no PostgreSQL local configurado, caso ainda não exista. Não remove bancos ou tabelas. Depois, configure `DATABASE_URL` para `omnia_test` na sessão do terminal e aplique as migrations antes do teste de integração.
- `node scripts/smoke-auth.mjs`: com a API local iniciada e o seed aplicado, valida login, identidade e logout das quatro contas. Usa `SEED_PASSWORD` do `.env` e encerra as sessões que cria.

```sh
npm run db:generate
npm run typecheck
npm run build
npm test
```

`npm test` usa banco simulado para testar contrato HTTP e regras de autenticação. Para integração, crie um PostgreSQL separado chamado `omnia_test`, configure `DATABASE_URL` para ele, `NODE_ENV=test`, `JWT_SECRET` e `CORS_ORIGIN`, aplique migrations e execute:

```sh
npm run db:migrate
npm run test:integration
```

O teste recusa bancos cujo nome não termine em `_test` e usa identificadores de fixture para limpar as contas e os registros ligados aos testes. O workflow `backend.yml` executa essas verificações com PostgreSQL real no GitHub Actions quando o repositório for enviado.

## Integração com o cliente

O frontend usa a API real. Configure `VITE_API_URL=http://localhost:3000/api` e abra `http://localhost:5173`, a origem configurada em `CORS_ORIGIN`.

Rotas adicionais para navegador: `POST /auth/browser/login`, `/auth/browser/refresh` e `/auth/browser/logout`. Exigem cabeçalho Origin correspondente a `CORS_ORIGIN`; refresh é armazenado em cookie HttpOnly, SameSite=Strict, restrito ao caminho `/api/auth/browser`, com Secure em produção. O corpo nunca expõe o refresh; access token fica em memória no frontend. A duração absoluta de sete dias continua validada pelo banco, mesmo que o cookie seja renovado. Em hospedagem, frontend e API precisam ser same-site e usar HTTPS para esse desenho de cookie.

Login inválido, API indisponível e sessão expirada têm tratamento na interface. Logout só é apresentado como concluído após resposta do servidor. Rotas HTTP anteriores continuam disponíveis para clientes não-browser. Renovação browser tem limite de 120 por IP/15 minutos; login mantém 20. Cada aba mantém seu access token, mas compartilha o cookie; uma rotação pode invalidar o access token de outra aba, que precisará renová-lo.

O histórico de migrações inclui autenticação, turmas, atividades com curadoria e aplicações com execução do aluno. Recuperação de senha, convites, edição de perfil e anexos estão pendentes. Consulte a [auditoria](../docs/auditoria-tecnica.md) antes de planejar hospedagem.

Referências de compatibilidade: [Express 5](https://expressjs.com/en/guide/migrating-5.html), [configuração Prisma](https://www.prisma.io/docs/orm/reference/prisma-config-reference).
