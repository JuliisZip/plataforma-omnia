# Omnia · Revisão definitiva do DER institucional para aprovação

**Ponto de recuperação da fase 1:** `ba94d2d8cb5b1e92b8a8cbae5dc35ddbe7fc672f` na branch `fix/p0-authorization-isolation`. O desenho abaixo define o destino da evolução. O schema executável continua sendo o desse commit. O plano anterior e o diagnóstico permanecem versionados como fundamento desta revisão.

## Fronteira e relacionamentos

A sessão identifica a pessoa. O vínculo identifica em que escola e papel ela pode atuar naquele momento. O período identifica **qual** matrícula autorizou um destinatário. Uma revogação registrada é terminal para aquele destinatário, mesmo que a pessoa volte à mesma escola e turma.

```mermaid
erDiagram
    INSTITUICOES ||--o{ VINCULOS_INSTITUCIONAIS : confirma
    USUARIOS ||--o{ VINCULOS_INSTITUCIONAIS : possui
    INSTITUICOES ||--o{ TURMAS : organiza
    TURMAS ||--o{ RESPONSABILIDADES_DOCENTES : historico
    VINCULOS_INSTITUCIONAIS ||--o{ RESPONSABILIDADES_DOCENTES : exerce
    TURMAS ||--o{ PERIODOS_MATRICULA : recebe
    VINCULOS_INSTITUCIONAIS ||--o{ PERIODOS_MATRICULA : estuda
    VINCULOS_INSTITUCIONAIS ||--o{ ATIVIDADES : autoria
    ATIVIDADES ||--|{ ATIVIDADE_VERSOES : versiona
    ATIVIDADE_VERSOES ||--o{ DESIGNACOES_CURADORIA : historico
    VINCULOS_INSTITUCIONAIS ||--o{ DESIGNACOES_CURADORIA : revisa
    DESIGNACOES_CURADORIA ||--o| CURADORIAS : fundamenta
    ATIVIDADE_VERSOES ||--o{ APLICACOES : distribui
    RESPONSABILIDADES_DOCENTES ||--o{ APLICACOES : autoriza
    APLICACOES ||--o{ APLICACAO_ALUNOS : destina
    PERIODOS_MATRICULA ||--o{ APLICACAO_ALUNOS : habilita
```

### Dicionário das tabelas existentes

Campos físicos da fase 1 que permanecem no destino ou no legado preservado. O sufixo `?` indica nulo. Na última coluna, os nomes entre colchetes são os atributos Prisma correspondentes às colunas físicas da linha. A tabela seguinte especifica as extensões e relações institucionais que completam este dicionário.

| Tabela | Campos físicos e tipos | Chaves e índices adicionais existentes |
|---|---|---|
| `usuarios` | `id uuid PK`, `nome varchar(160)`, `email varchar(320) UQ`, `senha_hash text`, `perfil perfil`, `ativo boolean`, `criado_em timestamptz(3)`, `atualizado_em timestamptz(3)` | PK/UQ da coluna |
| `turmas` | `id uuid PK`, `professor_id uuid`, `nome varchar(120)`, `serie varchar(80)`, `ano_letivo integer`, `criado_em timestamptz(3)`, `atualizado_em timestamptz(3)` | `@@unique([professorId, nome, anoLetivo])`, `@@index([professorId, anoLetivo])` |
| `turma_alunos` | `turma_id uuid`, `aluno_id uuid`, `ativa boolean`, `em_acompanhamento boolean`, `criado_em timestamptz(3)`, `atualizado_em timestamptz(3)` | `@@id([turmaId, alunoId])`, `@@index([alunoId, ativa])` |
| `sessoes` | `id uuid PK`, `usuario_id uuid`, `token_hash text UQ`, `expira_em timestamptz(3)`, `revogada_em timestamptz(3)?`, `criado_em timestamptz(3)` | `@@index([usuarioId])`, `@@index([expiraEm])` |
| `atividades` | `id uuid PK`, `autor_id uuid`, `ultima_versao integer`, `criado_em timestamptz(3)` | `@@index([autorId])` |
| `atividade_versoes` | `id uuid PK`, `atividade_id uuid`, `numero integer`, `titulo varchar(200)`, `disciplina varchar(100)`, `nivel_ensino varchar(80)`, `tempo_estimado_minutos integer`, `atipicidade varchar(20)`, `descricao text`, `objetivos_aprendizagem text[]`, `instrucoes_aplicacao text[]`, `adaptacoes_propostas text[]`, `respostas_ajustes jsonb`, `status StatusAtividade`, `enviada_em timestamptz(3)?`, `criado_em timestamptz(3)` | `@@unique([atividadeId, numero])`, `@@index([status, enviadaEm])` |
| `curadorias` | `id uuid PK`, `versao_id uuid UQ`, `psicologo_id uuid`, `decisao varchar(30)`, `avaliacoes_criterios jsonb`, `criado_em timestamptz(3)` | `@@index([psicologoId, criadoEm])` |
| `aplicacoes` | `id uuid PK`, `versao_id uuid`, `turma_id uuid`, `professor_id uuid`, `tipo_destinatario TipoDestinatario`, `data_inicio timestamptz(3)`, `data_encerramento timestamptz(3)`, `observacoes text?`, `aplicada_em timestamptz(3)` | `@@index([professorId, aplicadaEm])`, `@@index([turmaId, dataInicio, dataEncerramento])` |
| `aplicacao_alunos` | `revogado_em timestamptz(3)?`, `aplicacao_id uuid`, `aluno_id uuid` | `@@id([aplicacaoId, alunoId])`, `@@index([alunoId])` |
| `progresso_atividades` | `aplicacao_id uuid`, `aluno_id uuid`, `passo_atual integer`, `status StatusProgresso`, `concluida_em timestamptz(3)?`, `atualizado_em timestamptz(3)` | `@@id([aplicacaoId, alunoId])` |
| `respostas` | `aplicacao_id uuid`, `aluno_id uuid`, `texto text`, `finalizada boolean`, `atualizado_em timestamptz(3)` | `@@id([aplicacaoId, alunoId])` |
| `feedbacks` | `aplicacao_id uuid`, `aluno_id uuid`, `sentimento varchar(30)`, `nivel_ajuda varchar(30)`, `recursos_ajudaram text[]`, `comentario text?`, `enviado_em timestamptz(3)` | `@@id([aplicacaoId, alunoId])` |
| `notificacoes` | `id uuid PK`, `usuario_id uuid`, `tipo varchar(50)`, `titulo varchar(200)`, `mensagem text`, `atividade_id uuid?`, `lida boolean`, `criada_em timestamptz(3)` | `@@index([usuarioId, lida, criadaEm])` |
| `favoritos` | `usuario_id uuid`, `atividade_id uuid`, `criado_em timestamptz(3)` | `@@id([usuarioId, atividadeId])` |

### Novas entidades e regras de vigência

Nesta seção, `E` abrevia a coluna física `instituicao_id uuid` com FK para `instituicoes.id`. Todo `id` novo é UUID, PK. Instantes são `timestamptz(3)`; períodos são semiabertos, com início obrigatório e fim opcional estritamente posterior. Cada linha escolar com id simples oferece também a chave única (E,id) para as FKs compostas. Encerramento é atualização temporal; relações históricas têm exclusão restrita. Uma linha conciliada é operacional apenas se toda a cadeia de vínculos e períodos for válida no instante da ação.

| Tabela | Colunas além da PK | Relações, unicidade, índices e encerramento |
|---|---|---|
| `instituicoes` | nome text, codigo_origem text?, ativa boolean, criada_em T, encerrada_em T? | Uma escola para muitas turmas e vínculos. UQ codigo_origem quando presente, atribuído por fonte validada. Encerrada impede novas ações; manter referências. |
| `vinculos_institucionais` | E, usuario_id uuid, papel perfil, inicio_em T, fim_em T?, confirmado_em T?, confirmado_por uuid?, encerrado_por uuid? | N:1 usuário e escola; atores referenciam usuarios e são registrados com o vínculo administrativo de origem no evento. Conta ativa e confirmação obrigatórias para atuar. Impedir sobreposição de períodos confirmados por (E,usuario_id,papel); índice (usuario_id,E,papel,fim_em). Professores e psicólogos têm linhas distintas por escola. Admin é um papel escolar, sem permissão pedagógica implícita. Saída encerra as atribuições abertas nesse escopo. |
| `responsabilidades_docentes` | E, turma_id uuid, vinculo_docente_id uuid, inicio_em T, fim_em T? | N:1 turma e vínculo de professor da mesma escola. Impedir sobreposição por (E,turma_id). Índice (E,vinculo_docente_id,fim_em). Uma transferência fecha a linha anterior e abre outra. A autoria das distribuições passadas continua íntegra. |
| `periodos_matricula` | E, turma_id uuid, aluno_id uuid, vinculo_discente_id uuid, inicio_em T, fim_em T?, em_acompanhamento boolean, motivo_fim text? | N:1 turma e vínculo discente correspondente ao aluno. Impedir sobreposição por (E,turma_id,aluno_id). Índices (E,aluno_id,fim_em) e (E,turma_id,fim_em). Saída fecha o período e revoga destinatários desse período; rematrícula exige nova PK. |
| `designacoes_curadoria` | E, versao_id uuid, vinculo_psicologo_id uuid, inicio_em T, fim_em T?, designado_por_vinculo_id uuid, motivo_fim text? | N:1 versão e vínculo de Q; autor da designação é admin da escola. Impedir sobreposição por (E,versao_id). Índice (E,vinculo_psicologo_id,fim_em). Substituir em transação, preservando as linhas anteriores; impedir nova decisão pelo substituído. |
| `eventos_gestao` | E, ator_usuario_id uuid, ator_vinculo_id uuid?, operacao text, entidade text, chave_recurso text, ocorrido_em T, referencia_lote uuid? | N:1 escola e usuário; vínculo escolar obrigatório para ação administrativa normal. Ator de provisionamento inicial identificado e auditado. PK id, índices (E,ocorrido_em) e (E,entidade,chave_recurso). Referência descritiva para auditoria, sem conceder permissão; registrar eventos por acréscimo, sem textos pedagógicos. |
| `conciliacao_legado` | tabela_origem text, chave_origem text, estado enum(pendente,confirmado,conflito), instituicao_candidata_id uuid?, referencia_fonte text?, lote_id uuid, revisor_id uuid?, registrado_em T | Registro técnico de evidência. FKs opcionais para escola candidata e usuário revisor; UQ(lote_id,tabela_origem,chave_origem), índice (estado,lote_id). Chaves compostas de origem em representação canônica. Decisão posterior cria novo lote. Candidatura não habilita nenhum acesso. |

T na tabela significa o tipo temporal acima. Prevenir sobreposição também para períodos fechados e retroativos, com exclusão GiST sobre chaves de igualdade e intervalo temporal, condicionada à validação da extensão de suporte no servidor alvo. Se não disponível, antes de aceitar outro desenho, demonstrar a mesma propriedade sob concorrência usando locks de uma chave estável e verificação no banco. Um índice único para linhas com fim nulo sozinho não detecta sobreposições históricas.

### Extensões das entidades existentes

| Tabela | Colunas novas e escopo | FKs, índices e comportamento |
|---|---|---|
| usuarios, sessoes | Identidade e login continuam globais | Sessões N:1 usuário. Perfil global permanece por compatibilidade; nunca amplia papel local. Desativar conta encerra o acesso global. Encerrar um vínculo interrompe apenas aquele contexto. |
| turmas | E | N:1 escola, índice (E,ano_letivo). Responsabilidade vigente substitui professor_id como fonte de autorização. Manter valor legado durante transição. Rever UQ de nome/ano/professor para permitir turmas homônimas em escolas diferentes sem bloquear transferências; identificador estável é o UUID. |
| turma_alunos | Legado reconciliado com periodos_matricula | Preservar chave turma/aluno e dados originais. Uma linha agregada não prova quantos períodos houve. Cortar a leitura operacional antiga após a transição. |
| atividades | E, autor_vinculo_id uuid | N:1 vínculo docente na escola. FK também confirma autor_id como titular do vínculo. Índice (E,autor_vinculo_id). Saída mantém autoria e bloqueia edição/distribuição pelo vínculo encerrado. |
| atividade_versoes | E | FK (E,atividade_id) para atividades. Índice (E,status,enviada_em). Uma versão pertence a uma escola por sua atividade, inclusive em reenvios. |
| curadorias | E, designacao_id uuid | UQ versao_id existente, UQ designacao_id. FK reforçada para designação da mesma versão e escola; psicologo_id deve corresponder ao usuário do vínculo designado. Índice (E,designacao_id). Parecer emitido permanece imutável em substituição. |
| aplicacoes | E, responsabilidade_id uuid | FKs para versão, turma e responsabilidade da mesma turma/escola. Validar a autoria da atividade e a identidade docente na distribuição. Índices (E,turma_id,data_inicio,data_encerramento) e (E,responsabilidade_id,aplicada_em). Distinguem-se o responsável que distribuiu e o responsável atual. |
| aplicacao_alunos | E, turma_id uuid, periodo_matricula_id uuid; preservar revogado_em | FK (E,turma_id,aplicacao_id) para aplicação e (E,turma_id,aluno_id,periodo_matricula_id) para período. PK histórica aplicação/aluno e UQ (E,aplicacao_id,aluno_id). Índices (E,aluno_id,revogado_em) e (periodo_matricula_id,revogado_em). Encerrar nunca limpa o timestamp; distribuição posterior cria outro destinatário. |
| progresso_atividades, respostas, feedbacks | E em cada tabela | Cada linha tem uma FK (E,aplicacao_id,aluno_id) para o destinatário. Zero ou um registro de cada tipo por destinatário, com a PK atual. Índice da FK composta nos filhos. Consultas exigem aluno da sessão e direito vigente. Preservar conteúdo, inclusive após saída. |
| notificacoes | E para avisos escolares; aplicacao_id uuid? para avisos da distribuição | FK (E,aplicacao_id,usuario_id) para destinatário; avisos globais de conta ficam explicitamente classificados e sem referência pedagógica. Índice (E,usuario_id,lida,criada_em). Conteúdo/contexto inconclusivo fica retido para revisão. |
| favoritos | E | FK (E,atividade_id) para atividade; índice (E,usuario_id). N:N titular/atividade. Revalidar vínculo docente e autoria em cada uso. |

**Amarração física.** Para cada FK composta, criar exatamente a chave candidata correspondente no pai, com colunas na mesma ordem. Por exemplo, (E,turma_id,id) em aplicações, (E,turma_id,aluno_id,id) em períodos e (E,versao_id,id) em designações. Para verificar papel e titular de um vínculo, o pai oferece UQ (E,id,usuario_id,papel); usar colunas de papel com CHECK fixo no filho, ou trigger equivalente especificado e testado no DDL. Checar a coerência entre professor histórico e responsabilidade, entre revisor e designação, e a inclusão temporal das atribuições nos vínculos dos dois participantes. Papel, titular, escola e escopo do registro emitido são imutáveis. Na transição, FK simples que aceita NULL não é uma barreira de acesso: consultas e escritas devem exigir toda a cadeia conciliada. No destino, registros operacionais têm escopo completo; exceções de legado permanecem explicitamente em quarentena.

## Migração incremental e recuperação

| Passo | Procedimento | Condição para avançar |
|---|---|---|
| 0 · Inventário e recuperação | Inventariar PKs, contagens por tabela, destinatários revogados, pareceres, respostas, progresso e hashes de conteúdo sem incluir texto nos logs. Fazer backup consistente, preservar WAL se disponível, registrar versão do código/schema e ensaiar restauração para instância separada. | Contagens, chaves, conteúdo e negativas de acesso conferem no restaurado. Medir tempo de restauração. O hash Git recupera o código; a recuperação do banco depende do backup. |
| 1 · Expansão | Em mudança posterior, criar tabelas, colunas inicialmente opcionais, chaves candidatas e índices. Avaliar bloqueios e tamanho. Introduzir escrita de contexto para novos registros; impedir instâncias antigas de produzir novas linhas incompletas durante o corte. | Banco vazio sobe pelas migrações em sequência. Base fictícia antiga continua legível para conciliação. Nenhuma revogação preexistente foi alterada. |
| 2 · Reconciliação | Carregar fontes explicitamente autorizadas por lote: escola, identidade, papel, intervalo, evidência e revisor. Processar vínculos → turmas/responsáveis → atividades/versões/designações → aplicações/períodos → destinatários e registros filhos. Conferir temporalidade no momento do evento. Não usar nome, e-mail, vínculo atual ou mera coincidência de datas para inferir escola ou revisor antigo. | Cada linha tem evidência única ou pendência identificada; soma de conciliadas, pendentes e conflitantes igual ao inventário. Reexecução idempotente. |
| 3 · Ambiguidades | Empate de timestamps, lacuna de período, versões sem atribuição verificável, responsável desconhecido ou referências cruzadas vão para fila técnica restrita. Preservar linha e conteúdo. Parecer legado identificando quem decidiu não prova designação prévia. Reconciliar somente com evidência adicional. | Zero exposição de pendências em detalhe, lista, contagem, notificações, fila ou busca. Nenhuma PK ou data original é fabricada. |
| 4 · Validação | Comparar conjuntos de chaves e valores anteriores, FKs compostas, ausência de órfãos, períodos sobrepostos e vínculos incompatíveis. Validar constraints em lotes e obrigatoriedade apenas para dados operacionais completos. Espelhar as consultas em ambiente de ensaio. | Zero referência institucional cruzada aceita. Toda revogação antiga tem o mesmo valor. Uma nova matrícula não reativa destinatário antigo, inclusive em recuperação/reexecução. |
| 5 · Corte e retorno | Bloquear escritores incompatíveis, reconciliar delta, ativar nova leitura/escrita por contexto. Se houver divergência, congelar o lote, conservar eventos e negar operações afetadas. Corrigir por avanço ou compensação auditada. Restaurar em instância separada se necessário e reaplicar somente deltas verificados. | Ensaiar interrupção entre lotes e durante reatribuição. Comparar novamente direitos, revogações e contagens antes de liberar. Retornar ao código da fase 1 só em ambiente separado ou fechado para acesso escolar, pois ele não impõe a fronteira institucional. |

## Plano de implementação por superfície

1. **Resolver o contexto.** Preservar login, renovação, logout e /me. Após autenticação, listar exclusivamente os próprios vínculos confirmados. Propor cabeçalho `X-Instituicao-Id` obrigatório nas rotas escolares. A escola escolhida é validada com usuário da sessão, instituição ativa, papel e vigência em cada requisição. Profissionais multiescola escolhem contexto explicitamente. Falta de contexto em rota escolar retorna 400; sessão inválida 401; capacidade ausente 403; objeto fora de escopo 404. Em listas, limitar antes de contar e paginar. Health continua público.
2. **Consultas e mutações Prisma.** Um resolvedor compartilhado fornece o vínculo autorizado aos serviços. Aplicar escopo a where, include, count, operações em lote, SQL bruto e leituras de listas filhas. Em escritas, verificar o objeto e os vínculos dentro da transação; guardar ordem fixa de locks entre vínculo, responsabilidade/designação, matrícula e destinatário. Revalidar depois da espera. Preferir atualização condicional e verificar número de linhas. Rota que receba novo campo de instituição ou papel no corpo não pode usá-lo para conceder escopo.
3. **Turmas, elegibilidade e distribuição.** GET/POST/PATCH de turmas, diretório, matrícula, remoção e acompanhamento exigem a escola e o responsável atual. Aluno elegível exige vínculo discente confirmado na escola. Admin usa capacidade administrativa separada para matrícula e transferência. POST de aplicações valida autor, versão aprovada, responsabilidade, turma e períodos dos destinatários na mesma escola e transação. Listagem do professor limita metadados à sua competência vigente. Saída revoga pelo ID do período encerrado.
4. **Atividades, versões, curadoria e favoritos.** P cria, edita, envia e reenvia como autor da escola. Cada versão submetida entra em pendência de designação até a designação individual por D; fila de Q mostra apenas suas designações vigentes. Em revisão, histórico, versões e parecer, aplicar visibilidade da atribuição. P vê histórico próprio, Q vê o material autorizado da versão e o mínimo de antecedentes necessário para revisá-la. Decidir e substituir bloqueiam a mesma versão e designação; permitir só um parecer. Favoritos retornam apenas material pessoal ainda visível no contexto.
5. **Aluno, notificações e administração.** Aplicar o filtro ao painel, execução, resposta, progresso, conclusão e feedback. Reusar as garantias da fase 1 e exigir período exato. Escopar caixa, marcação individual e em lote pelo titular e contexto. D obtém projeções mínimas das entidades que gere e não pode consultar texto de resposta ou parecer pedagógico para designar revisor. Provisionar o primeiro D por canal operacional auditado; D comum não se promove, não cria outro admin nem altera seu próprio papel/escola. Encerrar vínculo profissional bloqueia somente o contexto encerrado e preserva os demais.
6. **Ordem de entrega.** Primeiro constraints, resolvedor e testes de contrato; depois módulos de turma e atividade, distribuição e curadoria; em seguida cobertura de listas, conta, caixa e administração; por fim corte com clientes preparados para o contexto. Mudanças de rascunhos e navegação por aplicação continuam na fase 3. Arquivos previstos incluem schema/migrations, seed fictício, auth.middleware, serviços/roteadores de turmas, atividades, aplicações, favoritos e notificações, cliente HTTP/contexto de autenticação, contratos e suítes. Nenhum desses passos institucionais foi executado nesta revisão.

## Ensaios e critérios de aceite

Fixture isolada: escolas A e B; professor e psicólogo com vínculos independentes nas duas; segundo professor e revisor apenas em A; dois colegas em uma turma de A, aluno de outra turma e aluno exclusivo de B; administradores DA e DB. Usar sessões independentes, relógio controlado nas fronteiras temporais e banco descartável. Comparar os conjuntos de IDs, contagens, conteúdo e timestamps antes/depois de cada negativa.

| Cenário | Evidência exigida |
|---|---|
| Seleção e troca de escola | Profissional multiescola vê somente o conjunto escolhido. Contexto ausente, inválido, revogado ou incompatível é recusado mesmo com sessão aberta. Totais, busca e paginação não denunciam a outra escola. |
| Perfis e referências diretas | Exercitar as famílias HTTP acima com cada papel e com IDs sintéticos de outro titular/escola. Nenhuma leitura indevida, criação parcial, alteração de timestamp ou aviso. Inserções inconsistentes também devem falhar na camada de integridade. |
| Docência e matrícula | P vincula aluno elegível da turma própria. Negar aluno de B, P sem responsabilidade ou vínculo pendente. Transferência encerra o acesso do antigo responsável e mantém autoria passada. |
| Curadoria individual | Antes da designação ninguém revisa; após substituição apenas o novo Q atua. Outra escola e outro Q não veem fila/detalhe/histórico. Concorrência decisão versus troca tem uma única ordem válida, sem duplicar parecer. |
| Administração | DA gere vínculos comuns, matrícula e atribuição em A. Rejeitar gestão em B, autopromoção, delegação de admin e leitura pedagógica. Registrar ator, objeto e escola da operação aceita. |
| Revogação e histórico | Preservar os cinco casos da fase 1. Somar matrícula em duas escolas, sessão aberta, rematrícula com novo período, encerramento de vínculo docente/psicológico e redistribuição. Revogação antiga imutável, outro contexto íntegro. |
| Corridas | Com barreiras observáveis no PostgreSQL, intercalar distribuição/saída, escrita/revogação, duas novas matrículas, transferência e designação/decisão. Após o fechamento, nenhuma escrita pode ser confirmada com a autorização encerrada. |
| Migração e reversão | Banco vazio e cópia legada fictícia com órfãos lógicos, datas iguais, vínculos incertos e destinatários já revogados. Repetir lotes, interromper e retomar, validar constraints, restaurar em outra instância e comparar PKs/valores. Acesso negado a toda pendência inclusive após retorno. |
| Regressão funcional | Exigir os 43 testes originais mais os novos. Adaptar preparação de fixtures ao contexto aprovado preservando as mesmas asserções. Repetir o ciclo professor → designação → psicólogo → distribuição → aluno → resposta/feedback, incluindo persistência, notificações e limpeza; builds, tipos, lint e auditorias. |

## Aprovações técnicas antes do DDL e do código

- Contrato do contexto explícito, convivência dos clientes legados e regra de compatibilidade entre perfil global e papel escolar. Para a primeira entrega, manter o mesmo papel nas várias escolas e conceder direitos apenas pelo vínculo local.
- Provisionamento e sucessão de administradores, fonte oficial de conciliação, revisores dos lotes, acesso ao histórico em substituições e destino dos recursos de docente desligado. Proposta inicial: bloquear a operação até reatribuição autorizada, preservando autoria.
- Viabilidade e permissões para GiST e extensão de igualdade de chaves; tamanho dos índices, janelas de lock, estratégia de quarentena e critérios para tornar colunas obrigatórias.
- Aprovar janela de corte, responsáveis, objetivo de tempo e ponto de recuperação medidos em ensaio, e evidências para liberar cada lote. A implementação institucional e qualquer execução das migrações exigem nova autorização explícita.
