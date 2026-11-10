# Arquitetura do Omnia

O backend é um monólito modular: um processo HTTP e um PostgreSQL, com módulos por domínio. O frontend continua uma aplicação independente. Cada módulo expõe rotas, valida entrada e executa regras antes de acessar o banco.

```mermaid
flowchart LR
    React[React / Vite] --> HTTP[Express: validação e autenticação]
    HTTP --> Auth[Auth e sessões]
    HTTP -. próxima entrega .-> Dominio[Turmas / atividades / curadoria / aplicações]
    Auth --> Prisma[Prisma + adaptador PostgreSQL]
    Dominio --> Prisma
    Prisma --> DB[(PostgreSQL)]
```

## Decisões deste marco

- Prisma schema + migrations SQL são a fonte executável do banco. O DBML anterior é uma proposta de domínio e precisará ser sincronizado nas próximas entregas.
- JWT identifica usuário e sessão; o servidor consulta usuário ativo e sessão válida a cada requisição. Perfis não são inferidos da URL nem confiados a partir do body.
- Cadastro público cria somente aluno. Contas profissionais precisam de provisionamento autorizado, ainda não exposto via HTTP.
- Refresh tokens são rotativos, com hash persistido. A sessão tem duração absoluta de sete dias e o token de acesso dura quinze minutos.
- Validação usa schemas estritos. Erros têm envelope estável e não incluem stack ou detalhes do banco.
- Endpoints reais usam `/api`; dados do usuário são retornados sem hash de senha.
- Testes HTTP com persistência simulada rodam localmente; testes com PostgreSQL rodam contra banco separado, incluindo migrations e revogação.

## Sequência de implementação

1. Validar este marco com PostgreSQL e executar o seed em desenvolvimento.
2. Login/contexto de sessão/rotas protegidas integrados: access token em memória e refresh em cookie HttpOnly com verificação de Origin. O frontend restaura a sessão via refresh ao recarregar.
3. Implementar turmas e matrículas, com autorização de propriedade e testes de acesso cruzado.
4. Versionar atividades com todo o conteúdo e status na versão; decisões de curadoria sempre referenciam uma versão específica.
5. Aplicar versões aprovadas e materializar os destinatários. Progresso, resposta e feedback usam a chave aplicação + aluno.
6. Integrar notificações e favoritos persistidos, concluir fluxo MVP e ampliar o contrato OpenAPI.

Antes de migrar os módulos de domínio, resolver a paginação (os serviços atuais esperam arrays), o identificador das rotas do aluno e os campos versionados. Isso exige ajustes pontuais nos serviços/tipos do frontend; o contrato inicial não garante integração sem alterações.

## Limites atuais

Sem endpoints de negócio, recuperação de senha ou convites nesta entrega. O Compose fornece apenas banco local. Logs contêm identificador da requisição e status; observabilidade de produção, armazenamento compartilhado do rate limit e configuração de proxy serão definidos junto à hospedagem. As telas de domínio ainda usam mocks compartilhados no navegador e mostram aviso de demonstração; não devem receber dados reais de alunos nessa etapa.
