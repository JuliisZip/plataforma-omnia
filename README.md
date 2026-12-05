# Omnia

Plataforma educacional com frontend React/Vite, API Express e PostgreSQL. O ciclo demonstrável começa com uma atividade criada pelo professor, passa pela curadoria do psicólogo e termina com a resposta e o feedback do aluno.

## Reproduzir a versão em Windows

Use o checkout da referência de entrega indicada pela equipe. Requisitos: Git, Node.js 22.16 ou posterior **da linha 22**, npm, Docker Desktop com Compose e Chrome instalado para os testes. Para uma validação independente, use uma máquina ou ambiente descartável com as portas 5432, 3000 e 5173 livres. O Compose deve criar um volume exclusivo desse ambiente. Execute os comandos abaixo no PowerShell, a partir da raiz do checkout.

```powershell
node server/scripts/setup-local.mjs
docker compose -p omnia-repro up -d --wait db
npm.cmd ci --prefix server
npm.cmd ci --prefix client
Set-Location server
npm.cmd run db:generate
node scripts/prepare-test-db.mjs
```

**Selecione o banco antes de aplicar as migrações.** Neste checkout descartável, ajuste apenas o nome do banco no arquivo local `server/.env`, mantendo host, porta e credencial gerada. O comando abaixo parte da pasta `server`, espera a URL padrão do gerador e grava somente essa configuração local.

```powershell
node -e "const fs=require('node:fs');const p='.env';const s=fs.readFileSync(p,'utf8');const u=new URL(require('node:util').parseEnv(s).DATABASE_URL);if(u.hostname!=='localhost'||u.pathname!=='/omnia')throw Error('Confira a URL do checkout isolado');const old=u.href;u.pathname='/omnia_test';const result=s.replace(old,u.href);if(result===s)throw Error('URL nao localizada');fs.writeFileSync(p,result)"
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:integration
npm.cmd start
```

A API utiliza o banco migrado e fica em execução nesse terminal. Use uma sessão sem variáveis `DATABASE_URL`, `SEED_PASSWORD` ou `JWT_SECRET` herdadas de outros projetos. O seed cria contas fictícias e uma turma demonstrativa. Cada ambiente novo recebe sua própria senha. Consulte-a localmente em `server/.env` quando precisar fazer login manual.

Em outro terminal aberto na raiz do mesmo checkout:

```powershell
Set-Location client
npm.cmd run build
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

Em um terceiro terminal, também a partir da raiz:

```powershell
Set-Location client
node --env-file=../server/.env node_modules/@playwright/test/cli.js test
```

O resultado de referência é de 11 testes de unidade/HTTP, 13 de integração e 6 de navegador. O cliente usa por padrão `http://localhost:3000/api`. Abra `http://localhost:5173` para explorar as telas. Use Ctrl+C nos terminais dos serviços e `docker compose -p omnia-repro stop db` para encerrar a sessão preservando o volume. Para desenvolvimento comum, siga as instruções do servidor e do cliente.

[Arquitetura](docs/architecture.md) · [Contrato HTTP](docs/api-contract.md) · [DER](docs/der.dbml) · [Backend](server/README.md) · [Frontend e regressão](client/README.md) · [Auditoria](docs/auditoria-tecnica.md)
