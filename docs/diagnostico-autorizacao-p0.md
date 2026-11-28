# Omnia | Diagnóstico de autorização e isolamento

**Referência:** `829e6360362b5441e0cd557319b6257399077d9a`, branch de trabalho `fix/p0-authorization-isolation`. Revisão estática de `server/src/app.ts`, de todos os roteadores e serviços de `server/src/modules`, dos DTOs e consultas, do schema Prisma, das quatro migrações versionadas, das rotas e consumidores do cliente e das suítes existentes. O Git passou em `fsck` antes da criação do worktree. Nenhuma requisição de teste, acesso ao banco ou migração foi necessária. As gravidades abaixo são estimativas de impacto para priorização. Os 38 testes são evidência da certificação anterior. Esta revisão não mediu incidentes nem demonstrou exploração.

## Inventário e matriz atual

Prefixo comum `/api`. Cada método e caminho na tabela representa uma operação. P = professor, Q = psicólogo, A = aluno, D = administrador. “Todos” inclui D. Nos recursos protegidos, `requireAuth` valida assinatura, emissor, audiência, expiração, associação entre sessão e usuário, revogação e conta ativa. O papel vem do banco em cada requisição. Sessão inválida recebe 401, papel incompatível recebe 403. Os quatro papéis têm acesso somente às operações indicadas. A ausência de uma operação inclui exclusão, validação e distribuição quando não indicadas.

| Recurso / operações atuais | Quem e sob qual condição |
|---|---|
| GET /health | Público. Estado do processo. |
| POST /auth/register | Público. Apenas cria aluno, com papel fixado no serviço. Não cria vínculo escolar. |
| POST /auth/login, POST /auth/refresh | Todos mediante credenciais próprias ou refresh válido. A renovação consome a sessão anterior. |
| GET /auth/me, POST /auth/logout | Todos com sessão válida. Dados próprios e encerramento apenas da sessão atual. |
| POST /auth/browser/login, POST /auth/browser/refresh, POST /auth/browser/logout | Origem configurada obrigatória. Login usa credenciais, renovação exige cookie válido e logout revoga pelo cookie apresentado e o limpa; logout sem cookie é idempotente. |
| GET /turmas, POST /turmas | P lista turmas próprias e cria como responsável. A lista inclui alunos ativos **na matrícula** e o indicador de acompanhamento. |
| GET /turmas/:id, PATCH /turmas/:id | P responsável. Edição limitada a nome, série e ano. Sem transferência ou exclusão de turma. |
| GET /turmas/:id/alunos/disponiveis, POST /turmas/:id/alunos | P responsável. Diretório paginado de alunos ativos, excluídos os já matriculados ativamente nessa turma. Matrícula aceita qualquer aluno ativo. |
| DELETE /turmas/:id/alunos/:alunoId, PATCH /turmas/:id/alunos/:alunoId/acompanhamento | P responsável, matrícula ativa da turma. Remoção desativa vínculo e acompanhamento. |
| GET /atividades, POST /atividades | P lista as próprias e cria como autor. |
| GET /atividades/:id, GET /atividades/:id/versoes | P autor. Q de qualquer escopo se a versão atual saiu de rascunho. A lista de versões oculta rascunhos de Q. |
| PATCH /atividades/:id, PATCH /atividades/:id/enviar-curadoria | P autor, versão atual. Edição cria nova versão a partir de rascunho, validada ou recusada. Envio exige rascunho. |
| GET /atividades/:id/ajustes-pendentes, POST /atividades/:id/reenviar | P autor. Reenvio exige versão atual em ajustes e resposta aos critérios pendentes. |
| GET /curadoria/fila, GET /curadoria/atividades/:id | Q. Fila global em análise. Detalhe admite a atividade submetida e o histórico. |
| GET /curadoria/historico | P somente pareceres sobre sua autoria. Q vê o histórico global, inclusive pareceres de colegas. Filtro opcional por atividade. |
| POST /curadoria/:id/aprovar, POST /curadoria/:id/recusar, POST /curadoria/:id/solicitar-ajustes | Q. Versão atual em análise, critérios coerentes e um parecer por versão. O serviço grava o Q da sessão. Não há atribuição prévia a ele. |
| POST /aplicacoes, GET /aplicacoes | P distribui versão aprovada própria para turma própria e destinatários com matrícula ativa no momento da seleção. Lista aplicações criadas por ele, com IDs de destinatários e observações. |
| GET /aluno/painel, GET /aluno/atividades/:id | A destinatário na janela da aplicação. O painel usa a primeira matrícula ativa para o nome da turma, mas seleciona as atividades pelos destinatários. Detalhe recebe ID da atividade. |
| POST /aluno/atividades/:id/iniciar, PATCH /aluno/atividades/:id/progresso, PATCH /aluno/atividades/:id/concluir | A destinatário na janela. Cria ou altera o progresso próprio. |
| GET /aluno/atividades/:id/resposta, PUT /aluno/atividades/:id/resposta, PATCH /aluno/atividades/:id/resposta/finalizar | A destinatário na janela. Chave aplicação + aluno da sessão. Gravação verifica se a resposta já foi finalizada. |
| GET /aluno/atividades/:id/feedback, POST /aluno/atividades/:id/feedback | A destinatário na janela. Próprio feedback. Envio após conclusão usa upsert e pode atualizar o registro. |
| GET /notificacoes, PATCH /notificacoes/:id/lida, PATCH /notificacoes/marcar-todas-lidas | Todos, destinatário da sessão; atualização individual inclui ID e usuário no mesmo filtro. A distribuição pode criar avisos pelo sistema. |
| GET /favoritos, PUT /favoritos/:atividadeId, DELETE /favoritos/:atividadeId | P. Lista própria, inclusão exige autoria da atividade, remoção só afeta a chave própria e retorna 204 inclusive se ausente. |
| Administração, instituições, vínculos de profissionais | Sem endpoints administrativos. D só usa autenticação, conta e notificações próprias. Painel administrativo é uma tela em construção. |

Consultas de detalhe de turma e atividade de outro professor normalmente resultam em 404. Coleções filtram ou ficam vazias. A distribuição atualmente usa 422 para versão ou destinatário inválido. Estado de versão superada resulta em 409. É importante preservar a distinção entre papel, visibilidade do objeto e validade da transição.

## Achados, evidência e consequência

| Prioridade e gravidade | Evidência estática | Impacto e alcance |
|---|---|---|
| 1 · Alta se a saída deve revogar imediatamente | `turmas.service.ts` em `remover` só desativa Matricula. `aplicacoes.routes.ts` em `obterAplicacao` e no painel filtra destinatário e datas, sem consultar matrícula vigente da aplicação. | O aluno removido ainda pode visualizar e executar sua distribuição anterior, salvar resposta e feedback dentro do prazo. O histórico pode ser preservado separadamente do direito de agir. A rematrícula hoje reutiliza a mesma chave. |
| 2 · Alta em operação segregada por escola | `turmas.service.ts` em `disponiveis` e `matricular` verifica turma própria e usuário aluno ativo. O diretório abrange toda a base. | P pode descobrir nomes e IDs e formar vínculos com alunos de fora da sua comunidade. O comentário do código assume MVP de instituição única. Mesmo nesse cenário, o grupo precisa definir quem autoriza a matrícula. |
| 3 · Alta se houver equipes de curadoria distintas | `atividades.service.ts` em `fila`, `buscar`, `historico`, `locked` e `decidir`. A autoria restringe P. Para Q a consulta e a decisão dependem essencialmente do papel e estado. | Q pode ler materiais submetidos, nomes, critérios e pareceres e decidir sobre versões de outros responsáveis. O bloqueio de linha impede duas decisões, mas não seleciona o revisor competente. Não há evidência de que Q leia respostas individuais de alunos. |
| 4 · Média, integridade | `aplicacoes.routes.ts` escolhe a aplicação mais recente por atividade, aluno e janela. `PainelAlunoPage.tsx` identifica o cartão por aplicação, mas navega por atividade. | Se um A recebe duas aplicações simultâneas da mesma atividade, a escolha do cartão pode ler ou gravar na outra aplicação do próprio A. Não implica acesso à resposta de outro aluno. |
| 5 · Média, concorrência | O POST de aplicações lê matrículas e versão antes da transação que materializa destinatários, progresso e avisos. As operações do aluno verificam elegibilidade antes da gravação. | Distribuição e saída podem se intercalar. A futura revogação requer uma regra atômica também na escrita. Adicionar um filtro apenas na tela ou no painel deixaria caminhos inconsistentes. |
| 6 · Média, privacidade em dispositivos compartilhados | `ErroSalvarAtividadePage.tsx` salva o payload que falhou. `rascunhoAplicacaoAtividade.ts` persiste em localStorage por atividade; `AplicarAtividadePage.tsx` restaura. | IDs de turma/destinatários e observações podem persistir após troca de usuário no mesmo navegador. A filtragem da API não apaga dados já gravados no dispositivo. |
| 7 · Baixa a média, minimização | `turmas.service.ts` usa o DTO com lista nominal e acompanhamento também no resumo paginado. GET de aplicações inclui todos os IDs. Notificação guarda título/mensagem e ID da atividade. | Confirmar quais telas precisam de nomes, acompanhamento, destinatários e conteúdo histórico após saída. O diretório já restringe a projeção a ID e nome. `usuarioSeguro` devolve e-mail só no contexto da conta. |
| 8 · Baixa, divergência de produto | `ProtectedRoute.tsx` exclui D de /notificacoes. O roteador da API exige apenas sessão e filtra por destinatário. | D pode ler e marcar suas próprias notificações pela API. Não há permissão administrativa geral nem leitura de caixas de terceiros nessa rota. |

**Limites da conclusão sobre IDOR/BOLA.** Nas rotas de turma e conteúdo de P, a propriedade é verificada no servidor. Resposta, progresso e feedback usam o aluno da sessão, e a caixa de notificações usa o destinatário. A revisão não encontrou uma permissão direta para um colega ler ou editar o registro pessoal de outro aluno. Os riscos concretos estão na definição de elegibilidade, na revogação e na seleção da aplicação certa. A confirmação dinâmica destes limites pertence ao plano abaixo.

**Desvinculação de professor.** O sistema pode desativar a conta em nível de dados, o que impede autenticação/renovação, mas isso vale para a conta inteira. Não há operação de desligamento de uma instituição ou encerramento de responsabilidade por uma turma. Com conta ativa, o professor continua autor e responsável até onde essas chaves o identificam. Transferir uma turma no futuro sem rever as consultas por `Aplicacao.professorId` deixaria acesso histórico pelo professor anterior.

**Cliente.** O guard distingue áreas por prefixo e restaura a conta da sessão. O servidor decide acesso direto. Os serviços do aluno e de notificações também contêm caminhos demonstrativos e armazenamento local; os testes de isolamento deverão usar o caminho real da API. Compartilhar justificativas, respostas e feedback livre entre perfis deve exigir decisão explícita de produto.

## DER atual e evolução proposta

| Conceito | Representação atual | Evolução a aprovar |
|---|---|---|
| Escola e profissionais | Usuario possui um perfil global. Não existem Instituicao, vínculo escolar ou escopo de psicólogo. | Instituicao 1:N VinculoInstitucional N:1 Usuario. Guardar papel, início, fim e responsável pela operação. Primeira entrega pode exigir que o papel do vínculo coincida com o global para manter os contratos. |
| Responsável e turmas | Turma N:1 Usuario por professorId obrigatório. Responsável único, sem período. | Turma N:1 Instituicao. ResponsabilidadeTurma aponta para turma e vínculo docente, com vigência; no máximo um responsável atual por turma. Preservar a autoria de registros históricos em eventual transferência. |
| Aluno e matrícula | Matricula é N:N entre turma e aluno. Chave composta, ativa, acompanhamento e timestamps. Reativação sobrescreve o estado e não distingue períodos sucessivos. | Associar cada período ao vínculo discente na escola; identificador estável por período, início e fim. Impedir sobreposição por turma/aluno. Rematrícula abre período novo. |
| Atividade, versões e parecer | Autor em Atividade; versões numeradas; Curadoria identifica quem decidiu só após o parecer. Sem escola, visibilidade explícita ou revisor designado. | Atividade pertence à escola e ao autor. Visibilidade derivada de estado e atribuição. DesignacaoCuradoria vincula versão a um vínculo de Q na mesma escola, com vigência. Preservar autor original do parecer. |
| Distribuição e trabalho individual | Aplicacao aponta para turma, versão e professor. AplicacaoAluno fixa os destinatários. Progresso, resposta e feedback têm PK aplicação/aluno, com FKs separadas. | Usar aplicação como identidade externa na jornada. Vincular destinatário ao período de matrícula. Usar a chave composta do destinatário como FK dos três registros individuais. FKs compostas ou garantias equivalentes devem impedir cruzar escolas em responsabilidade, atribuição e distribuição. |
| Avisos e favoritos | Notificacao pertence a Usuario; atividadeId opcional sem FK de atividade. Favorito pertence a Usuario e Atividade. | Aviso de distribuição associado à aplicação/destinação para reavaliar acesso após saída; definir retenção e conteúdo mínimo. Favoritos continuam pessoais, sujeitos à visibilidade atual. |

Índices candidatos: vínculos por usuário/escola e vigência, matrículas por aluno/turma e vigência, atribuições por revisor/versão e fila, aplicações por turma/janela. Aplicar unicidade de vínculos ativos conforme cardinalidades aprovadas, fim posterior ao início e prevenção de períodos sobrepostos. Validar planos com dados sintéticos antes de criar índices. A aplicação deve verificar o papel do vínculo e a coerência temporal, além das FKs. Um único campo escola em Usuario perderia histórico e impediria atuação em duas escolas.

**Dados legados.** Atribuir escola e responsabilidade por fonte aprovada, reconciliar destinatários existentes e registrar lacunas temporais. O schema atual não permite reconstruir todas as antigas desvinculações. Manter registros sem atribuição resolvida fora de filas e diretórios institucionais. Ensaiar contagens, integridade e recuperação antes de tornar as novas relações obrigatórias. Nenhuma migração foi preparada ou executada.

## Matriz proposta para aprovação

A é o aluno da sessão, P o autor ou responsável indicado, Q o revisor formalmente habilitado, D o administrador. Todos os acessos escolares exigem vínculo vigente na mesma escola. **—** significa operação indisponível para os quatro perfis. “Sistema” representa um efeito de uma operação já autorizada. Os recursos institucionais são opções para uma evolução futura.

| Recurso e vínculo necessário | Criar | Consultar | Editar / encerrar | Excluir | Validar | Distribuir |
|---|---|---|---|---|---|---|
| Conta e sessão própria | Cadastro público apenas A, login dos quatro | Titular | Titular renova/encerra sessão | — | — | — |
| Instituição | — na API do MVP | Membros, identificação mínima da própria escola | — | — | — | — |
| Vínculo escolar, responsabilidade e designação de Q | D escolar designado, se aprovado | Titular e D da escola, projeção mínima | D da escola encerra ou reatribui, com histórico | — | — | — |
| Turma | P com vínculo docente | P responsável atual; A vê apenas identificação da sua turma | P responsável atual, dados pedagógicos; transferência por D se aprovada | — | — | — |
| Matrícula e diretório elegível | P responsável, aluno elegível da escola | P responsável; A próprio vínculo | P responsável encerra vínculo e atualiza acompanhamento | — | — | — |
| Atividade e versão | P da escola | P autor; Q designado só material submetido; A só versão distribuída via aplicação | P autor conforme estado; submissão e reenvio próprios | — | — | — |
| Parecer e histórico | Q designado à versão | P autor e Q com atribuição vigente no escopo definido | — após decisão | — | Q designado, versão atual em análise | — |
| Aplicação e destinatários | P autor e responsável atual | P no escopo; A apenas sua aplicação vigente | — | — | — | P, versão aprovada, turma própria e períodos ativos |
| Progresso | Sistema ou A destinatário ativo | A próprio | A próprio na janela | — | — | — |
| Resposta | A destinatário ativo | A própria | A própria até finalizar | — | — | — |
| Feedback | A destinatário ativo após conclusão | A próprio | A próprio dentro da janela, preservando o upsert atual | — | — | — |
| Notificação | Sistema | Titular dos quatro perfis, conteúdo permitido | Titular marca a própria caixa | — | — | — |
| Favorito | P, atividade própria visível | P titular | — | P titular | — | — |

D não recebe leitura pedagógica implícita. Q não recebe lista nominal, respostas, progresso ou feedback dos alunos. Após revogação, proposta conservadora: manter trilha histórica, suspender novas operações, ocultar conteúdo revogado e seus títulos nas superfícies ativas, inclusive notificações. Nova matrícula não reabre distribuições de um período encerrado. Um sistema de histórico para ex-membros exigiria aprovação específica.

**Resposta proposta.** 401 para sessão ausente/inválida, 403 para operação vedada ao papel, 404 indistinguível de inexistente para recurso fora de escopo, listas e totais filtrados antes da paginação. Referência relacionada inelegível em distribuição pode manter 422 genérico sem confirmar existência. Para objetos autorizados, preservar 400 de formato, 409 de conflito e 422 de transição inválida conforme o contrato aplicável. Nenhuma operação recusada altera dados, contagens, avisos ou timestamps.

## Decisões necessárias e ordem de implementação

1. **Limite institucional.** Confirmar escolas independentes, possibilidade de usuário multiescola, papel único e seleção de contexto. Aprovar quem atesta vínculo discente e se P pode matricular diretamente dentre alunos elegíveis. Cadastro público por si só não concede elegibilidade.
2. **Curadoria.** Escolher entre equipe por escola e atribuição individual por versão. A matriz assume atribuição individual. Definir substituição, continuidade em reenvios e visibilidade do histórico após troca de Q.
3. **Revogação e retenção.** Aprovar bloqueio imediato nas leituras e escritas por matrícula, retenção administrativa e tratamento de avisos antigos, rematrícula e transferência docente. Definir destino de atividades de professor desligado e acesso do sucessor. Preservar conteúdo já produzido sem transferir autoria.
4. **Administração e privacidade.** Confirmar se D será gestor de vínculos da escola, quem o provisiona e se recebe avisos próprios. Aprovar campos mínimos de listas e política de rascunhos em dispositivo compartilhado.
5. **Contrato da aplicação.** Aprovar navegação por ID de aplicação e política de transição de links antigos. Um link legado ambíguo deve pedir escolha ou falhar de forma definida, sem escolher silenciosamente.

| Ordem proposta após aprovação | Entrega | Arquivos afetados |
|---|---|---|
| P0.1 | Caracterizar invariantes e acrescentar testes negativos de matrícula, caixa pessoal e perfis; corrigir revogação no painel e em todas as escritas com garantia transacional. | `server/src/modules/{aplicacoes/aplicacoes.routes,turmas/turmas.service,notificacoes/notificacoes.routes}.ts`, `server/tests/`, scripts de teste em `server/package.json`. |
| P0.2 | Preparar dados de vínculo, plano de migração aditiva e reconciliação. Fechar matrícula e curadoria por escola e atribuição no mesmo ciclo de implantação. | `server/prisma/schema.prisma`, futura migração, `server/prisma/seed.ts`, módulos `turmas`, `atividades`, `aplicacoes`, resolução de contexto junto a `auth.middleware.ts`, `docs/der.dbml`. |
| P0.3 | Identificar a aplicação inequivocamente de ponta a ponta, minimizar projeções e alinhar notificações e recuperação de rascunhos. | `client/src/pages/aluno/`, `routes/AppRoutes.tsx`, `routes/ProtectedRoute.tsx`, serviços e tipos do aluno/notificação/turma, `utils/rascunhoAplicacaoAtividade.ts`, telas de aplicação e erro do professor, handlers da API. |
| Certificação | Reinstalar pelos lockfiles, gerar Prisma, validação isolada, builds, tipos, lint e testes; revisar contratos e publicar evidências sob aprovação própria. | `server/tests/`, `client/tests/`, `server/scripts/*-e2e.mjs` se mudar a chave do recurso, `docs/api-contract.md`, `docs/architecture.md` e DER. |

Dependências de entrega: atribuição confiável da escola para registros anteriores, responsável pelo provisionamento, política para histórico e clientes que usem URLs antigas. Alterar só o banco ou o guard do cliente deixaria listas, operações em lote e escritas com permissões divergentes. Não liberar uso com múltiplas escolas antes de certificar o isolamento.

## Plano de testes de aceitação

Banco descartável de teste e portas próprias, contas e conteúdo sintéticos. Preparar escola E1 com P1/T1 e P2/T2, A1 e A2 em T1 e A3 em T2. Preparar Q1 e Q2 com designações distintas, D1 e sessões independentes. Após o DER aprovado, repetir com E2, P3, Q3, A4, D2 e um profissional multiescola se permitido. Antes dessa evolução, identificar os casos interinstitucionais como bloqueados pelo modelo. Usar dados preparados pela fixture e comparar o estado do banco antes e depois das operações. O teste deve chamar a API diretamente além de navegar na UI.

| Caso | Critério de aceite proposto |
|---|---|
| Sessão e papel | Em cada família protegida, sem sessão, com sessão revogada e com cada papel incompatível, verificar 401/403. Alterar perfil no cadastro não cria perfil privilegiado. Conta desativada perde acesso mesmo com sessão anteriormente válida. |
| P1 e P2 | Com dados fictícios de proprietários distintos, verificar que listagens, filtros, contagens, detalhe, alterações, matrícula, acompanhamento, versões, favoritos e distribuição seguem o dono e o escopo. Referências inconsistentes entre turma, aluno, atividade e versão não criam aplicação nem aviso. |
| A1, A2 e A3 | Atribuir uma aplicação a dois colegas e outra a apenas um. Cada um só vê sua resposta, progresso e feedback; consultas da mesma atividade retornam o registro do ator. Um não destinatário não executa nem grava. Conferir identidade, contagem e conteúdo persistido de todos. |
| Aplicações simultâneas | Duas distribuições da mesma atividade ao mesmo aluno, em turmas ou períodos distintos. Cada cartão retoma exatamente o registro selecionado, inclusive após recarga; nenhuma resposta ou notificação migra para a outra aplicação. |
| Revogação | Remover A1 após início, usando a sessão já aberta. Verificar painel, detalhe, todas as operações individuais, avisos e totais. Confirmar que trabalho anterior permanece armazenado, a rematrícula não reabre o período antigo e A2 mantém acesso. |
| Concorrência | Intercalar saída com distribuição e salvamento; após confirmação da revogação, nenhuma nova gravação autorizada pelo vínculo vencido. Validar resultado transacional e ausência de notificações órfãs. |
| Q1 e Q2 | Fila, detalhe, versões, histórico, filtros e decisões respeitam designação. Nenhum parecer ou mudança de status por revisor fora de escopo. Apenas uma decisão por versão em concorrência. |
| Transferência de P e Q | Após encerrar vínculo ou responsabilidade, sessão antiga perde acesso naquele escopo. Preservar autoria dos pareceres e respostas, e acesso válido à outra escola se houver. Conferir política de sucessão aprovada. |
| D e fronteira entre escolas | D não lê material pedagógico por privilégio implícito. Se houver gestão escolar, D1 administra apenas E1. Para cada coleção filtrar antes de contar/paginar; os DTOs e as respostas de erro não revelam nomes, títulos ou identificadores da outra escola. |
| Notificações e navegador compartilhado | Consultar e marcar a caixa, individualmente e em lote, sem mudar a de outro usuário. Alternar contas no mesmo navegador após falha de aplicação e verificar que dados de rascunho não reaparecem para outra pessoa. |
| Regressão | Exigir os 19 testes HTTP/contrato/log, 13 de integração e seis Playwright, mais os casos novos. Preservar criação → curadoria → distribuição → execução → resposta → feedback, persistência e limpeza; validar as quatro áreas do cliente. |

Critério para avançar: aprovar as cinco decisões, acordar responsáveis pela alocação e reconciliação e definir os resultados esperados para os casos hoje impossíveis de representar. O relatório é o único arquivo produzido nesta fase.
