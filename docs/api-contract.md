# Omnia — contrato da API

Status: contrato alinhado aos módulos e migrations existentes. Respostas do aluno aceitam texto; upload de anexos continua pendente.

Autenticação, turmas, atividades, curadoria, aplicações, execução do aluno, notificações e favoritos estão implementados em `server/`. Cadastro público cria apenas aluno; professor, psicólogo e admin exigem provisionamento autorizado.

Integração do navegador: `POST /auth/browser/login`, `POST /auth/browser/refresh` e `POST /auth/browser/logout` usam cookie HttpOnly para refresh e exigem Origin igual a `CORS_ORIGIN`. Login e refresh retornam apenas access token (`token`) e `expiresIn`; login inclui `usuario`. Frontend integrado: veja `frontend-auth.md`.

Listagens de atividades, curadoria, notificações e favoritos retornam arrays em `data`. Rotas do aluno resolvem a aplicação ativa para o usuário autenticado; o servidor obtém a identidade da sessão. Na distribuição, o professor pode indicar alunos específicos e a API confere as matrículas ativas.

## Convenções

- Base URL: `/api` (o frontend usa `VITE_API_URL`).
- Autenticação: `Authorization: Bearer <JWT>`.
- Resposta de sucesso: `{ success: true, data, message? }`.
- Resposta de erro: `{ success: false, message, code, details? }`.
- Datas: ISO-8601 UTC. IDs: UUID.
- O usuário, autor, professor, aluno e psicólogo são obtidos do JWT; nunca do body.
- Turmas e alunos disponíveis aceitam `page` e `pageSize`. O resultado contém `data` como array e `meta` com `page`, `pageSize` e `total`. As demais listas de domínio retornam `data` sem paginação.

## Perfis

`professor`, `psicologo`, `aluno`, `admin`. Cadastro público só cria `aluno`; profissionais exigem provisionamento autorizado.

## Autenticação e perfil

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| POST | `/auth/register` | público | `{ nome, email, senha, perfil? }` | `UsuarioSeguro` |
| POST | `/auth/login` | público | `{ email, senha }` | `{ token, refreshToken, expiresIn, usuario }` |
| GET | `/auth/me` | autenticado | — | `UsuarioSeguro` |
| POST | `/auth/refresh` | sessão renovável | `{ refreshToken }` | novo par de tokens e `expiresIn` |
| POST | `/auth/logout` | autenticado | — | `null` |

`GET /health` é público. A página `/perfil` lê a identidade de `/auth/me`. Edição de perfil está pendente.

## Turmas e alunos

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| GET | `/turmas` | professor | `page`, `pageSize` | `Turma[]` |
| POST | `/turmas` | professor | `{ nome, serie, anoLetivo }` | `Turma` |
| GET | `/turmas/:turmaId` | professor autorizado | — | `Turma` |
| PATCH | `/turmas/:turmaId` | professor proprietário | `{ nome?, serie?, anoLetivo? }` | `Turma` |
| GET | `/turmas/:turmaId/alunos/disponiveis` | professor autorizado | `page`, `pageSize` | `AlunoResumo[]` |
| POST | `/turmas/:turmaId/alunos` | professor autorizado | `{ alunoId }` | turma atualizada com alunos |
| DELETE | `/turmas/:turmaId/alunos/:alunoId` | professor proprietário | — | `204` |
| PATCH | `/turmas/:turmaId/alunos/:alunoId/acompanhamento` | professor de uma turma do aluno | `{ emAcompanhamento }` | `{ aluno, turma }` |

## Atividades

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| GET | `/atividades` | professor proprietário | `status?`, `busca?` | `Atividade[]` |
| POST | `/atividades` | professor | conteúdo completo | `AtividadeDetalhada` (201) |
| GET | `/atividades/:id` | autor; psicólogo se não for rascunho | — | versão atual |
| GET | `/atividades/:id/versoes` | autor; psicólogo sem rascunhos | — | versões imutáveis |
| PATCH | `/atividades/:id` | professor autor | conteúdo completo + `versaoId` atual | nova versão em rascunho |
| PATCH | `/atividades/:id/enviar-curadoria` | professor autor | `{ versaoId }` | versão enviada |
| GET | `/atividades/:id/ajustes-pendentes` | professor autor | — | critérios pendentes ou `null` |
| POST | `/atividades/:id/reenviar` | professor autor | `{ versaoId, respostasAjustes, conteudoAtualizado }` | nova versão em análise |

`conteudo` requer `titulo`, `disciplina`, `nivelEnsino`, `tempoEstimadoMinutos`, `atipicidade`, `descricao`, `objetivosAprendizagem`, `instrucoesAplicacao` e `adaptacoesPropostas` (padrão vazio). `versaoId` obrigatório em edição, envio e decisão impede agir sobre versão desatualizada. Edição é permitida em rascunho, versão validada ou recusada; reenvio após ajustes deve responder exatamente aos critérios pendentes. Aprovação requer cinco critérios atendidos; recusa, cinco não atendidos; solicitação de ajustes, combinação dos dois. O status está na versão. Alterar uma proposta aprovada ou recusada cria novo rascunho e preserva versões e pareceres anteriores.

## Curadoria

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| GET | `/curadoria/fila` | psicólogo | `atipicidade?` | `ItemFilaCuradoria[]` |
| GET | `/curadoria/atividades/:id` | psicólogo, versão atual fora de rascunho | — | conteúdo, respostas ao ajuste e histórico |
| POST | `/curadoria/:id/aprovar` | psicólogo | `{ versaoId, avaliacoesCriterios[5] }` | parecer gravado |
| POST | `/curadoria/:id/solicitar-ajustes` | psicólogo | `{ versaoId, avaliacoesCriterios[5] }` | parecer gravado |
| POST | `/curadoria/:id/recusar` | psicólogo | `{ versaoId, avaliacoesCriterios[5] }` | parecer gravado |
| GET | `/curadoria/historico` | professor (próprio) ou psicólogo | `atividadeId?` | pareceres registrados |

## Aplicação pelo professor

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| POST | `/aplicacoes` | professor autor | `{ atividadeId, versaoId, turmaId, tipoDestinatario, alunosIds, dataInicio, dataEncerramento, observacoes?, enviarNotificacao? }` | `AplicacaoAtividade` (201) |
| GET | `/aplicacoes` | professor | — | aplicações e destinatários próprios |

Versão validada, autoria, turma e matrículas são verificadas na criação. Turma completa materializa somente matrículas ativas. A opção `enviarNotificacao` assume `true` quando omitida. A aplicação, o progresso inicial e as notificações habilitadas são gravados em uma transação. A versão distribuída permanece fixa.

A mesma atividade validada pode ser distribuída mais de uma vez, para outra turma, outros alunos ou outro período. Cada `POST` cria uma aplicação independente, e `GET /aplicacoes?atividadeId=` devolve todas, da mais recente para a mais antiga. A rota não verifica sobreposição de período na mesma turma e não tem chave de idempotência: um reenvio cria outra aplicação.

## Área do aluno

| Método | Rota | Entrada | Saída |
|---|---|---|---|
| GET | `/aluno/painel` | — | `PainelAluno` com aplicações ativas |
| GET | `/aluno/atividades/:id` | — | snapshot da versão aplicada |
| POST | `/aluno/atividades/:atividadeId/iniciar` | — | `RegistroProgressoAluno` |
| PATCH | `/aluno/atividades/:atividadeId/progresso` | `{ passoAtual, totalPassos }` | `RegistroProgressoAluno` |
| PATCH | `/aluno/atividades/:atividadeId/concluir` | — | `RegistroProgressoAluno` |
| GET | `/aluno/atividades/:atividadeId/resposta` | — | `RespostaAtividadeAluno|null` |
| PUT | `/aluno/atividades/:atividadeId/resposta` | `{ texto, anexos?: [] }` | `RespostaAtividadeAluno` |
| PATCH | `/aluno/atividades/:atividadeId/resposta/finalizar` | — | `RespostaAtividadeAluno` |
| GET | `/aluno/atividades/:atividadeId/feedback` | — | `FeedbackAtividadeAluno|null` |
| POST | `/aluno/atividades/:atividadeId/feedback` | `{ sentimento, nivelAjuda, recursosAjudaram, comentario? }` | `FeedbackAtividadeAluno` |
Painel e endpoints verificam destinatário e período ativo. A flag de feedback é derivada do registro salvo e não pode ser alterada separadamente.

## Notificações

`GET /notificacoes` (autenticado, filtro `lida?`), `PATCH /notificacoes/:id/lida` e `PATCH /notificacoes/marcar-todas-lidas`. O servidor filtra pelo usuário autenticado.

## Favoritos

O módulo exige professor. `GET /favoritos` lista os IDs favoritos próprios; `PUT /favoritos/:atividadeId` salva idempotentemente atividade própria; `DELETE /favoritos/:atividadeId` remove o favorito autenticado (204).

## Biblioteca: assistente de pesquisa

Este documento não lista as demais rotas de `/biblioteca` (incluída `POST /biblioteca/pesquisa`, que não mudou); aqui consta só a rota nova.

| Método | Rota | Perfis | Entrada | Saída |
|---|---|---|---|---|
| POST | `/biblioteca/assistente/pesquisa` | professor, aluno | `{ busca, disciplina?, nivel?, pagina?, semFiltrosInferidos? }` (estrito: campo extra é 400; `busca` de 1 a `ASSISTENTE_CONSULTA_MAX_CARACTERES` caracteres, padrão 200). Cabeçalho opcional `X-Instituicao-Id` | `{ estado, internos, externos, assistente }`, com `estado` em `interno`, `externo`, `vazio`, `reformular` ou `recusada` (200). `assistente`: `textoUsado`, `filtrosInferidos`, `filtrosRelaxados`, `termosNaoEncontrados`, `dadosPessoais { recusa, avisoNomeProvavel }`, `sinonimos { versao, termosAcrescentados, truncado }`, `limite { minuto, dia }` |

Erros desta rota: 400 `VALIDATION_ERROR` (não é auditado); 401 e 403 como nas demais rotas da biblioteca (psicólogo e administrador recebem 403); **404 `NOT_FOUND` quando `ASSISTENTE_ATIVO` está desligada**, idêntico ao de uma rota inexistente; 429 `RATE_LIMITED` com o cabeçalho `Retry-After` (segundos inteiros) e, no corpo, `janela` (`minuto` ou `dia`) e `retryAfter`; 500 `INTERNAL_ERROR` genérico. Todas as respostas levam `Cache-Control: no-store`.

## Administração institucional

Rotas em `/gestao`, exclusivas do perfil administrador com vínculo confirmado e vigente na escola indicada em `X-Instituicao-Id`. O cabeçalho é contexto, não autorização: cada chamada revalida o vínculo.

| Método | Rota | Entrada | Saída |
|---|---|---|---|
| GET | `/gestao/versoes-pendentes` | — | versões em análise da escola: `id`, `atividadeId`, `numero`, `titulo`, `status`, `enviadaEm`, `esperada` e `revisor` atual (`{ id, nome }` ou `null`) |
| GET | `/gestao/psicologos-elegiveis` | — | `[{ id, nome }]` com o vínculo e o nome dos psicólogos ativos, confirmados e vigentes na escola |
| PUT | `/gestao/versoes/:id/designacao` | `{ vinculoId, motivo, esperada }` | `204` sem corpo |

`esperada` é o estado da designação observado pela interface (`null` quando não há designação). A designação só é gravada se o estado atual ainda coincidir com ele; caso contrário a resposta é `409 CONFLICT` e a interface deve atualizar a fila e pedir nova confirmação, sem substituição automática. Destino inelegível ou versão que não está em análise respondem `404`. A substituição de revisor preserva o histórico: a designação anterior é encerrada com o motivo informado e uma nova é aberta.

As demais rotas de `/gestao` (vínculos, responsabilidade docente por turma, matrículas e aprovação de lotes de conciliação) respondem `204` sem corpo, exceto as listagens e a aprovação de lote, que retornam dados em `data`. Seus detalhes não fazem parte deste contrato.

## Erros e regras transversais

`400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 INVALID_STATE` ou `ANSWER_FINALIZED`, `422 INVALID_DECISION`, `INVALID_VERSION`, `INVALID_RECIPIENT` ou `NOT_COMPLETED`. Concorrência de edição, envio e decisão é serializada por bloqueio transacional da atividade; apenas uma decisão pode ser gravada por versão.
