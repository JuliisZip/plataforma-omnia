# Arquitetura do Omnia

O cliente React 18 com TypeScript e Vite se comunica por HTTP com uma API Express 5. O backend é um monólito modular em Node.js 22. A persistência usa Prisma 7, o adaptador PostgreSQL e PostgreSQL 17. O Compose local inicia apenas o banco. A API e o Vite rodam em processos independentes.

```mermaid
flowchart LR
  UI[React e React Router] -->|Axios e JSON| API[Express]
  API --> Auth[Autenticação e sessões]
  API --> Prof[Turmas, atividades e curadoria]
  API --> Aluno[Aplicações, execução e feedback]
  API --> Pessoal[Notificações e favoritos]
  Auth --> DB[(PostgreSQL via Prisma)]
  Prof --> DB
  Aluno --> DB
  Pessoal --> DB
```

## Limites dos módulos

| Área | Responsabilidade e dados |
|---|---|
| Identidade | A sessão liga o usuário ao JWT. A API resolve o perfil atual no banco. O navegador mantém o token em memória e renova por cookie HttpOnly. |
| Turmas | Uma turma pertence a um professor. A matrícula identifica o par turma e aluno. Remoção desativa o vínculo e limpa o acompanhamento. |
| Atividades e curadoria | A atividade pertence ao autor. Cada edição cria uma versão. O parecer referencia uma versão e o psicólogo responsável. Edição, envio e decisão usam bloqueio transacional. |
| Distribuição | Uma aplicação referencia a versão validada, a turma, o professor e o período. Na publicação, a API grava destinatários, progresso inicial e, quando habilitadas, notificações em uma transação. |
| Execução | Progresso, resposta textual e feedback têm chave por aplicação e aluno. Nas URLs da área do aluno, o identificador é o da atividade. A API seleciona a aplicação ativa mais recente para o destinatário. |
| Dados pessoais da interface | Favoritos e notificações persistem por usuário no servidor. Preferências de acessibilidade e rascunhos de distribuição ficam no navegador. |

O modelo atual pressupõe um diretório compartilhado de alunos e uma equipe de curadoria comum. A separação entre escolas exige uma decisão de produto e autorização adicional. A limpeza de notificações associadas a atividades requer atenção porque a coluna de referência à atividade não tem chave estrangeira.

## Operação e evidência

O host local usa as portas 5173 para o cliente, 3000 para a API e 5432 em loopback para o banco. O endpoint de saúde informa se o processo HTTP responde. A inicialização da API conecta ao banco. Os testes de integração usam um banco separado e os testes de navegador usam contas fictícias.

O esquema executável está em [schema.prisma](../server/prisma/schema.prisma) e nas [migrações](../server/prisma/migrations). Consulte o [DER](der.dbml), o [contrato HTTP](api-contract.md) e a [auditoria com matriz e plano de ação](auditoria-tecnica.md).
