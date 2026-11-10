# Omnia — contrato inicial da API

Status: proposta consolidada a partir de `client/src/types` e `client/src/services`.

Marco de implementação: apenas autenticação está implementada em `server/`. Consulte `../server/README.md` para o contrato executável. Cadastro público foi restringido a `aluno`; professor, psicólogo e admin exigem provisionamento autorizado. Login também retorna `refreshToken` e `expiresIn`; foram adicionados `POST /auth/refresh` e `POST /auth/logout`.

Integração do navegador: `POST /auth/browser/login`, `POST /auth/browser/refresh` e `POST /auth/browser/logout` usam cookie HttpOnly para refresh e exigem Origin igual a `CORS_ORIGIN`. Login e refresh retornam apenas access token (`token`) e `expiresIn`; login inclui `usuario`. Frontend integrado: veja `frontend-auth.md`.

Pendências antes dos demais módulos: paginação desta proposta exige adaptar serviços que hoje esperam arrays diretamente em `data`; execução/progresso/resposta/feedback devem identificar `aplicacaoId` em todas as operações para permitir reaplicações; `feedback-enviado` deverá ser derivado do feedback persistido, nunca uma flag livre do cliente. A implementação de atividades deve guardar todos os campos de conteúdo e o status na versão, preservando a aprovação e o conteúdo aplicado. O DER inicial ainda não representa essas correções e não deve ser aplicado como migration integral.

## Convenções

- Base URL: `/api` (o frontend usa `VITE_API_URL`).
- Autenticação: `Authorization: Bearer <JWT>`.
- Resposta de sucesso: `{ success: true, data, message? }`.
- Resposta de erro: `{ success: false, message, code, details? }`.
- Datas: ISO-8601 UTC. IDs: UUID.
- O usuário, autor, professor, aluno e psicólogo são obtidos do JWT; nunca do body.
- Listagens aceitam `page` e `pageSize` e retornam `{ items, page, pageSize, total }` em `data`.

## Perfis

`professor`, `psicologo`, `aluno`, `admin`. Cadastro público só pode criar `professor` ou `aluno` conforme política definida; `psicologo` e `admin` exigem convite/operação administrativa.

## Autenticação e perfil

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| POST | `/auth/register` | público | `{ nome, email, senha, perfil? }` | `UsuarioSeguro` |
| POST | `/auth/login` | público | `{ email, senha }` | `{ token, usuario }` |
| GET | `/auth/me` | autenticado | — | `UsuarioSeguro` |
| GET | `/perfil` | autenticado | — | `UsuarioSeguro` |
| PATCH | `/perfil` | autenticado | `{ nome?, email? }` | `UsuarioSeguro` |

## Turmas e alunos

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| GET | `/turmas` | professor | `page`, `pageSize`, `anoLetivo?` | `Turma[]` |
| POST | `/turmas` | professor | `{ nome, serie, anoLetivo }` | `Turma` |
| GET | `/turmas/:turmaId` | professor autorizado | — | `Turma` |
| PATCH | `/turmas/:turmaId` | professor proprietário | `{ nome?, serie?, anoLetivo? }` | `Turma` |
| GET | `/turmas/:turmaId/alunos/disponiveis` | professor autorizado | busca/paginação | `AlunoResumo[]` |
| POST | `/turmas/:turmaId/alunos` | professor autorizado | `{ alunoId }` | `Matricula` |
| DELETE | `/turmas/:turmaId/alunos/:alunoId` | professor proprietário | — | `204` |
| PATCH | `/alunos/:alunoId/acompanhamento` | professor de uma turma do aluno | `{ emAcompanhamento }` | `{ aluno, turma }` |

## Atividades

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| GET | `/atividades` | professor | `status?`, `busca?`, paginação | `Atividade[]` |
| POST | `/atividades` | professor | `{ titulo, disciplina, nivelEnsino, tempoEstimadoMinutos, atipicidade, descricao, objetivosAprendizagem, instrucoesAplicacao, anexos? }` | `AtividadeDetalhada` |
| GET | `/atividades/:id` | autor/psicólogo autorizado | — | `AtividadeDetalhada` |
| PATCH | `/atividades/:id` | professor autor | campos editáveis da versão | `AtividadeDetalhada` |
| PATCH | `/atividades/:id/enviar-curadoria` | professor autor | `{}` | `AtividadeDetalhada` |
| GET | `/atividades/:id/ajustes-pendentes` | professor autor | — | `SolicitacaoAjustesProfessor` |
| POST | `/atividades/:id/reenviar` | professor autor | `{ respostasAjustes, conteudoAtualizado }` | `AtividadeDetalhada` |

Estados: `rascunho → em_analise → validada | ajustes_solicitados | recusada`. Alteração após aprovação cria nova `atividade_versao`; versões já aplicadas são imutáveis.

## Curadoria

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| GET | `/curadoria/fila` | psicologo | `atipicidade?`, paginação | `ItemFilaCuradoria[]` |
| GET | `/curadoria/atividades/:atividadeId` | psicologo autorizado | — | `AtividadeRevisaoCuradoria` |
| POST | `/curadoria/:atividadeId/aprovar` | psicologo | `{ avaliacoesCriterios }` | `RegistroValidacaoCuradoria` |
| POST | `/curadoria/:atividadeId/solicitar-ajustes` | psicologo | `{ avaliacoesCriterios }` | `RegistroValidacaoCuradoria` |
| POST | `/curadoria/:atividadeId/recusar` | psicologo | `{ avaliacoesCriterios }` | `RegistroValidacaoCuradoria` |
| GET | `/curadoria/historico` | psicologo/admin | `atividadeId?`, paginação | `RegistroValidacaoCuradoria[]` |

## Aplicação pelo professor

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| POST | `/atividades/:atividadeId/aplicacoes` | professor autor | `{ turmaId, tipoDestinatario, alunosIds, dataInicio, dataEncerramento, observacoes?, enviarNotificacao }` | `AplicacaoAtividade` |
| GET | `/aplicacoes` | professor | `turmaId?`, `atividadeId?`, paginação | aplicações e destinatários |

Regra: a versão referenciada deve estar `validada`; `turmaId` pertence ao professor; para `turma_completa`, o servidor materializa todos os alunos em `aplicacao_alunos`.

## Área do aluno

| Método | Rota | Entrada | Saída |
|---|---|---|---|
| GET | `/aluno/painel` | filtros opcionais | `PainelAluno` |
| POST | `/aluno/atividades/:atividadeId/iniciar` | `{ aplicacaoId }` | `RegistroProgressoAluno` |
| PATCH | `/aluno/atividades/:atividadeId/progresso` | `{ passoAtual }` | `RegistroProgressoAluno` |
| PATCH | `/aluno/atividades/:atividadeId/concluir` | — | `RegistroProgressoAluno` |
| GET | `/aluno/atividades/:atividadeId/resposta` | — | `RespostaAtividadeAluno|null` |
| PUT | `/aluno/atividades/:atividadeId/resposta` | `{ texto, anexos[] }` | `RespostaAtividadeAluno` |
| PATCH | `/aluno/atividades/:atividadeId/resposta/finalizar` | — | `RespostaAtividadeAluno` |
| GET | `/aluno/atividades/:atividadeId/feedback` | — | `FeedbackAtividadeAluno|null` |
| POST | `/aluno/atividades/:atividadeId/feedback` | `{ sentimento, nivelAjuda, recursosAjudaram, comentario? }` | `FeedbackAtividadeAluno` |
| PATCH | `/aluno/atividades/:atividadeId/feedback-enviado` | — | `RegistroProgressoAluno` |

## Notificações

`GET /notificacoes` (autenticado, filtros `lida?`, paginação), `PATCH /notificacoes/:id/lida` e `PATCH /notificacoes/marcar-todas-lidas`. O servidor filtra sempre pelo destinatário autenticado.

## Erros e regras transversais

`400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`, `422 INVALID_STATE`. Transições de curadoria e aplicação são transacionais; concorrência deve usar controle otimista por `updatedAt`.

