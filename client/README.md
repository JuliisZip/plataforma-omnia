# Omnia — frontend

Aplicação React, React Router e TypeScript. O Vite serve o cliente em desenvolvimento. Para o fluxo demonstrativo, use a API e o banco locais configurados conforme o [README do servidor](../server/README.md).

## Desenvolvimento

Na pasta `client`, use a mesma linha 22.x do Node.js indicada pelo backend. Execute `npm ci` em uma instalação nova e `npm run dev` para iniciar. Acesse `http://localhost:5173`. A variável pública `VITE_API_URL` aponta para `http://localhost:3000/api`. Qualquer valor de configuração Vite exposto ao cliente deve ser público.

## Verificação

`npm run build` executa a verificação de tipos da aplicação e da configuração Vite antes de gerar `dist`. `npm run lint` executa o ESLint.

Para repetir a regressão, mantenha a API, o banco demonstrativo e o frontend ativos. A suíte usa Chrome instalado, as contas do seed e uma turma chamada **Turma demonstração** com apenas **Demo aluno**. Na pasta `client`, execute em PowerShell:

```powershell
node --env-file=../server/.env node_modules/@playwright/test/cli.js test
```

Para repetir apenas o ciclo da atividade, acrescente `tests/atividades.spec.ts` ao comando. O teste usa um título único, confere a gravação no PostgreSQL e verifica a limpeza por ID. O arquivo de configuração mantém trace, vídeo e capturas desativados para proteger as credenciais. Consulte a [matriz de validação](../docs/auditoria-tecnica.md).
