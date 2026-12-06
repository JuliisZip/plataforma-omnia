# Omnia | Certificação local da fase institucional

28 de novembro de 2026. Worktree `omnia-p0-authorization`, branch `fix/p0-authorization-isolation`. O ponto de recuperação da fase 1 é `ba94d2d8cb5b1e92b8a8cbae5dc35ddbe7fc672f`. Os resultados desta fase correspondem às alterações locais sobre esse commit. A referência de segurança é `829e6360362b5441e0cd557319b6257399077d9a`.

## DER implementado e migrações

| Relação física | Identidade, integridade e histórico |
|---|---|
| instituicoes, usuarios, vinculos_institucionais | Instituição e vínculo têm PK UUID. Um usuário pode ter vários vínculos em escolas distintas. A FK usuário/papel exige o perfil da identidade global. Referência da fonte, início, confirmação, encerramento e atores registram a origem. O acesso exige conta e escola ativas e vínculo confirmado vigente. |
| turmas, responsabilidades_docentes | A escola da turma e o professor de origem identificam a turma classificada. Cada responsabilidade tem PK própria e vincula a turma ao professor e ao vínculo docente da mesma escola. A transferência fecha a vigência anterior, registra motivo e inicia a seguinte. |
| turma_alunos, periodos_matricula | A chave antiga turma/aluno continua disponível para compatibilidade e serialização. O período tem UUID próprio, vínculo discente, escola, turma, aluno, vigência e acompanhamento. Rematrícula abre outro período. |
| atividades, atividade_versoes, designacoes_curadoria, curadorias | A atividade conserva o autor e seu vínculo de origem. Cada versão pertence à escola da atividade. A designação associa versão, psicólogo, vínculo, designador e vigência. A decisão identifica a designação e o psicólogo que decidiu. Substituições ficam no histórico. |
| aplicacoes, aplicacao_alunos | A distribuição fixa a versão, a turma, o professor e a responsabilidade da época. A destinação fixa escola, aplicação, aluno, turma e período exato. A coluna revogado_em permanece na chave histórica aplicação/aluno. |
| progresso_atividades, respostas, feedbacks | A PK aplicação/aluno foi preservada. Cada linha classificada referencia um destinatário na mesma escola. A relação inversa admite no máximo um registro de cada espécie. |
| notificacoes, favoritos | O aviso de distribuição pertence à escola, ao usuário e à aplicação. O favorito está associado à atividade e ao seu proprietário. |
| eventos_gestao, conciliacao_legado | Eventos registram escola, ator, recurso, operação, razão e instante. O item de conciliação identifica lote, tabela, chave, escola candidata, fonte, estado e revisor. |

As migrações PostgreSQL são a referência para colunas geradas, predicados, FKs e exclusões. O schema Prisma registra os tipos, chaves e relações usados pelo cliente.

1. `202611280002_instituicoes` adiciona as sete tabelas institucionais, colunas inicialmente anuláveis em recursos legados, FKs compostas, verificações de integridade e exclusões temporais. A extensão `btree_gist` permite combinar igualdade de UUID com sobreposição de intervalos semiabertos. O ensaio usou PostgreSQL 17 com a extensão disponível. O ambiente de destino precisa disponibilizá-la e permitir sua instalação ao papel de migração.
2. `202611280003_unicidade_institucional` verifica duplicidades e acrescenta quatro restrições UNIQUE com as mesmas colunas das FKs de parecer, progresso, resposta e feedback. O PostgreSQL já assegurava a unicidade com as chaves anteriores. O Prisma 7.10.1 exige a composição explícita para reconhecer as relações 1:1. Os quatro B-trees adicionais consomem espaço e acrescentam manutenção em inserções e alterações de chave.
3. `202611280004_unicidade_turmas` bloqueia escritas na tabela durante a verificação e a troca de índice. Para escola conhecida, a chave é instituição, professor de origem, nome e ano. Para escola nula, é professor de origem, nome e ano. Cria os dois UNIQUE parciais antes de retirar o índice global. A transferência docente altera apenas a responsabilidade. A conciliação verifica o destino antes de classificar a turma e desfaz o lote inteiro se encontrar conflito.

**Manutenção do schema.** O Prisma 7.10.1 validou e gerou o cliente com `partialIndexes` e dois `@@unique(..., where: raw(...))`. O diff banco → schema não propôs alterações nos índices parciais. Ele propôs quatro alterações de default em colunas de papel geradas pelo PostgreSQL. Essas colunas usam `GENERATED ALWAYS` no SQL e `dbgenerated()` no cliente. Revisar o SQL gerado e conservar essas expressões e as exclusões GiST em migrações futuras. A verificação em `server/tests/integridade-institucional.sql` compara nome, validade, predicado e ordem exata das colunas dos índices contra o catálogo após o deploy.

**Divergências conhecidas do `prisma migrate diff` (atualizado na 13ª migração).** Depois de todas as migrações, `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` propõe exatamente quinze alterações, e nenhuma deve ser aplicada:

1. `ALTER TABLE "atividades" ALTER COLUMN "papel_autor" DROP DEFAULT;`
2. `ALTER TABLE "designacoes_curadoria" ALTER COLUMN "papel" DROP DEFAULT;`
3. `ALTER TABLE "periodos_matricula" ALTER COLUMN "papel" DROP DEFAULT;`
4. `ALTER TABLE "responsabilidades_docentes" ALTER COLUMN "papel" DROP DEFAULT;`
5. `ALTER TABLE "biblioteca_publicacoes" DROP COLUMN "vetor_busca";`
6. `DROP INDEX "biblioteca_busca_pt2_gin";`
7. `ALTER TABLE "assistente_auditoria" DROP CONSTRAINT "assistente_auditoria_usuario_fkey";`
8. `ALTER TABLE "assistente_auditoria" DROP CONSTRAINT "assistente_auditoria_versao_sinonimos_fkey";`
9. `ALTER TABLE "assistente_sinonimo_termos" DROP CONSTRAINT "assistente_sinonimo_termos_versao_fkey";`
10. `ALTER TABLE "assistente_sinonimo_versoes" DROP CONSTRAINT "assistente_sinonimo_versoes_criada_por_fkey";`
11. `ALTER TABLE "assistente_uso" DROP CONSTRAINT "assistente_uso_usuario_fkey";`
12. `DROP TABLE "assistente_auditoria";`
13. `DROP TABLE "assistente_sinonimo_termos";`
14. `DROP TABLE "assistente_sinonimo_versoes";`
15. `DROP TABLE "assistente_uso";`

As quatro primeiras são as colunas de papel geradas pelo PostgreSQL, descritas acima. As duas últimas vêm da 12ª migração (`202612060001_normalizacao_busca`): `vetor_busca` é uma coluna `tsvector` gerada e armazenada, deixada fora do `schema.prisma` de propósito, porque o cliente Prisma nunca a lê nem a grava (só o SQL cru da busca a usa); `biblioteca_busca_pt2_gin` é o índice GIN parcial sobre essa coluna, que o Prisma enxerga por ser um índice sobre coluna simples (ao contrário dos índices por expressão, como `biblioteca_busca_pt_gin`, que não aparecem no diff). As nove últimas vêm da 13ª migração (`202612070001_assistente_pesquisa`): as quatro tabelas do assistente de pesquisa (`assistente_sinonimo_versoes`, `assistente_sinonimo_termos`, `assistente_uso` e `assistente_auditoria`) ficam fora do `schema.prisma` de propósito, porque só o SQL cru as usará (o cliente Prisma não as lê nem as grava). Como o Prisma não as conhece, ele propõe remover as quatro tabelas (itens 12 a 15) e, antes, as cinco chaves estrangeiras que elas têm (itens 7 a 11: duas em `assistente_auditoria` e uma em cada uma das outras três tabelas; três apontam para `usuarios` e duas para `assistente_sinonimo_versoes`). Nenhuma dessas nove linhas deve ser aplicada. A guarda `server/tests/prisma-diff.integration.test.ts`, incluída em `npm run test:integration`, compara a saída com essas quinze linhas e falha se aparecer outra ou se faltar uma.

**Nunca executar `prisma migrate dev` neste projeto; usar `prisma migrate deploy` (`npm run db:migrate`).** Motivo, medido na etapa 5.18 em bancos descartáveis: por causa dessas divergências o `migrate dev` propõe uma migração nova (pede o nome em terminal; em modo não interativo, como `CI=1`, escolhe um nome sozinho) e a aplica; ela falha com `P3018` (`column "papel_autor" of relation "atividades" is a generated column`) no primeiro `DROP DEFAULT`. O resultado é um registro de migração falho em `_prisma_migrations`, que só `prisma migrate resolve --rolled-back <nome>` limpa e que bloqueia novas migrações até lá. O script gerado não é atômico: com a 12ª migração ele começa por `DROP INDEX "biblioteca_busca_pt2_gin"`, que chegou a ser executado antes da falha e apagou o índice (a coluna `vetor_busca` ficou; recria-se com o `CREATE INDEX` da própria 12ª migração). O comando também reescreve `server/prisma/migrations/migration_lock.toml` (acrescenta dois comentários). O problema já existia só com as 11 migrações (os quatro `DROP DEFAULT`); a 12ª acrescenta o risco ao índice. O script `db:dev` (que chamava `migrate dev`) foi removido de `server/package.json`. Diferença apenas de fim de linha (LF contra CRLF) numa migração já aplicada não é acusada por nenhum comando do Prisma.

## Permissões e inventário HTTP

Cada rota abaixo usa o prefixo `/api`. As 49 operações anteriores estão enumeradas no inventário de `diagnostico-autorizacao-p0.md`. A tabela atualiza seu escopo e inclui as dez novas operações.

| Grupo | Operações | Permissão efetiva |
|---|---|---|
| Saúde e autenticação (9) | GET health. POST auth/register, login e refresh. GET auth/me. POST auth/logout. POST auth/browser/login, refresh e logout. | Saúde pública, cadastro de aluno, identidade e sessão pessoais. Cadastro por si só não concede vínculo escolar. |
| Contextos (1 nova) | GET auth/instituicoes | Usuário autenticado recebe apenas ID e nome das escolas elegíveis. |
| Turmas (8) | GET e POST turmas. GET e PATCH turmas/:id. GET turmas/:id/alunos/disponiveis. POST turmas/:id/alunos. DELETE turmas/:id/alunos/:alunoId. PATCH turmas/:id/alunos/:alunoId/acompanhamento. | Professor com vínculo vigente. Somente turmas sob sua responsabilidade atual. A busca e a matrícula exigem aluno elegível na escola. |
| Atividades (8) | GET e POST atividades. GET e PATCH atividades/:id. GET atividades/:id/versoes e /ajustes-pendentes. PATCH atividades/:id/enviar-curadoria. POST atividades/:id/reenviar. | Criação e alteração pelo vínculo autoral. Detalhe e versões para psicólogo dependem da designação. |
| Curadoria (6) | GET curadoria/fila, /atividades/:id e /historico. POST curadoria/:id/aprovar, /recusar e /solicitar-ajustes. | Psicólogo designado decide sobre a versão atual. O substituto pode consultar os pareceres anteriores da mesma atividade até a versão coberta. Professor consulta histórico da própria atividade. |
| Distribuição (2) | GET e POST aplicacoes | Professor autor distribui versão aprovada a sua turma na escola selecionada. Lista exige responsabilidade vigente sobre a distribuição. |
| Aluno (10) | GET aluno/painel e aluno/atividades/:id. POST /iniciar. PATCH /progresso e /concluir. GET e PUT /resposta. PATCH /resposta/finalizar. GET e POST /feedback. | Somente o aluno destinatário, na janela da aplicação, com período e vínculo vigentes e destinação sem revogação. |
| Notificações e favoritos (6) | GET notificacoes. PATCH notificacoes/:id/lida e /marcar-todas-lidas. GET favoritos. PUT e DELETE favoritos/:atividadeId. | Avisos do próprio destinatário na escola. Favoritos do professor na escola, com autoria para inclusão e visibilidade na lista. |
| Gestão (9 novas) | GET gestao/vinculos. PATCH gestao/vinculos/:id/confirmar e /encerrar. PUT gestao/turmas/:id/responsabilidade. GET gestao/versoes-pendentes. PUT gestao/versoes/:id/designacao. PUT e DELETE gestao/turmas/:id/matriculas/:aluno. POST gestao/lotes/:id/aprovar. | Administrador com vínculo confirmado na escola. Confirma e encerra vínculos não administrativos previamente importados, gere turmas, matrículas e revisores, aprova lotes com fonte. As projeções administrativas omitem conteúdo pedagógico individual. |

Nas operações escolares o backend revalida o cabeçalho `X-Instituicao-Id`, a identidade e o vínculo em cada chamada. Sessão inválida resulta em 401, cabeçalho ausente ou malformado em 400 e escola ou papel não autorizados em 403. Recursos privados fora do escopo retornam 404 ou ficam ausentes na coleção. Seleção inválida de destinatários na distribuição retorna 422. O cliente seleciona automaticamente uma escola única e exige escolha explícita entre múltiplas escolas. Ao trocar o contexto, remonta a tela escolar. A gestão institucional desta entrega é pela API.

**Alteração de contrato aprovada.** A decisão de curadoria sobre rascunho sem designação retorna o mesmo 404 do recurso inexistente. Revisores externos ou substituídos também recebem esse resultado. Depois de comprovar a designação sobre o recurso atual, um estado inválido ou identificador de versão desatualizado retorna 409. Os testes conferem a resposta e a ausência de alteração no parecer e na versão nas negativas.

## Concorrência, legado e operação

A transação escolar READ COMMITTED toma primeiro o lock na instituição, compartilhado nas operações escolares comuns e exclusivo nas alterações administrativas. Em seguida valida o vínculo vigente. Decisões e edições serializam pela atividade. Distribuições tomam locks compartilhados nas matrículas e períodos em ordem de aluno. Execução e saída serializam pela matrícula. O desligamento fecha período e revoga as destinações dentro da mesma transação. A resposta HTTP é emitida após o commit. Designação, substituição e transferência registram a alteração e o evento administrativo juntos. Lotes importados usam também um lock transacional sobre a identificação do lote. Em decisões concorrentes, somente a ordem que conserva designação e estado válidos é aceita.

**Conciliação.** O procedimento offline `npx tsx scripts/provisionar-instituicao.ts <manifesto.json>` é executado a partir de `server` com ambiente de teste local, banco terminado em `_test`, acesso controlado ao banco e segredo do operador fornecido na variável privada `OMNIA_OPERADOR_SENHA`. O manifesto contém IDs explícitos, a referência documental e a operação bootstrap, importar-vinculo ou importar-lote. O importador autentica a identidade administrativa. Importações em escola existente exigem também seu vínculo administrativo. A API confirma a elegibilidade e libera lotes com evento de auditoria. O lote pode ser reapresentado com o mesmo conteúdo. Divergência ou colisão exige revisão da fonte. A aprovação jamais limpa revogações. Dados de origem sem escola ou período confirmado permanecem preservados e fora do acesso operacional. A reconstrução de períodos antigos exige documentação externa e conciliação individual.

## Evidências de certificação

| Verificação | Resultado |
|---|---|
| Ponto de partida | 43 testes aprovados antes das mudanças, com builds, tipos, lint e auditorias verificados. |
| HTTP, contratos e logs | 19 testes aprovados. |
| Integração com PostgreSQL | 27 testes aprovados, incluindo os 18 da regressão e nove cenários institucionais. Cobrem troca de escola, unicidade, conflito e repetição de lote, elegibilidade, administração, decisão concorrente com substituição, encerramento com sessão aberta, separação de respostas e avisos, bootstrap e confirmação de vínculo. |
| Playwright | Sete testes em Chrome headless. Incluem os seis anteriores, a jornada com designação administrativa, persistência de resposta e feedback e um novo teste de seleção e troca entre duas instituições reais da fixture. |
| Compilação e análise estática | Builds do servidor e do cliente, typecheck do servidor e TypeScript do cliente (`tsc -b --force`). ESLint do cliente com zero erros e três avisos prévios de Fast Refresh. |
| Auditoria npm | Zero vulnerabilidades reportadas no cliente e no servidor, tanto na árvore completa quanto com `--omit=dev`. |
| Banco vazio | Oito migrações aplicadas. Seed fictício em banco isolado. Prisma validate e generate aprovados. O ensaio SQL também verificou quatro recusas de duplicidade, quatro recusas de referência entre escolas, sobreposição de períodos e os dois índices parciais. |
| Banco legado | Migração de uma fixture da fase 1. Comparação de contagens e assinaturas ordenadas das colunas originais nas 14 tabelas. Preservados parecer, destinatário revogado, progresso, resposta e feedback. Nenhuma instituição atribuída pela migração. |
| Recuperação | Dump lógico e restauração em outra instância PostgreSQL. Antes da evolução, as 14 tabelas restauradas tiveram contagem e assinatura idênticas em 7,80 s. Após a evolução, as 21 tabelas passaram pela mesma comparação em 9,57 s. |

Durante os ensaios de recuperação, a origem isolada estava sem escritores e em modo de leitura. RPO observado de zero linhas perdidas. O tempo medido inclui backup, transferência, restauração e conferência dos dados com as duas instâncias prontas. A execução do roteiro SQL de criação e migração da pequena fixture levou 0,59 s. O RTO observado do banco ficou abaixo da meta de 60 minutos. Para repetir este ensaio pequeno, reservar cinco minutos para suspender escritas, conferir o backup e decidir se o ambiente pode reabrir. Preparação de infraestrutura, decisão humana, volume real, WAL e troca de tráfego precisam de medição própria antes de um corte compartilhado.

**Recuperação em caso de falha.** Suspender escritores, preservar fonte e lote, restaurar uma cópia separada e comparar conteúdo, contagens, vínculos e revogações. Reabrir somente com binário que imponha o isolamento institucional e após validar o fluxo funcional. O hash da fase 1 serve de referência de recuperação de código. Seu binário pressupõe operação anterior ao ambiente multiescola.

## Arquivos e proposta de consolidação

Inventário do worktree para revisão. O DER de revisão já estava presente ao iniciar a implementação. Soma-se a esta lista o presente relatório.

```text
client/src/contexts/AuthContext.tsx
client/src/routes/ProtectedRoute.tsx
client/src/services/api.ts
client/tests/atividades.spec.ts
client/tests/instituicoes.spec.ts
docs/der-institucional-revisao.md
server/package.json
server/prisma/migrations/202611280002_instituicoes/migration.sql
server/prisma/migrations/202611280003_unicidade_institucional/migration.sql
server/prisma/migrations/202611280004_unicidade_turmas/migration.sql
server/prisma/schema.prisma
server/prisma/seed.ts
server/scripts/atividades-e2e.mjs
server/scripts/provisionar-instituicao.ts
server/scripts/turmas-e2e.mjs
server/src/app.ts
server/src/modules/aplicacoes/aplicacoes.routes.ts
server/src/modules/atividades/atividades.routes.ts
server/src/modules/atividades/atividades.service.ts
server/src/modules/auth/auth.routes.ts
server/src/modules/favoritos/favoritos.routes.ts
server/src/modules/instituicoes/contexto.ts
server/src/modules/instituicoes/gestao.routes.ts
server/src/modules/instituicoes/legado.ts
server/src/modules/notificacoes/notificacoes.routes.ts
server/src/modules/turmas/turmas.routes.ts
server/src/modules/turmas/turmas.service.ts
server/tests/atividades.integration.test.ts
server/tests/ensaio-legado-institucional.sql
server/tests/escola.fixture.ts
server/tests/instituicoes.integration.test.ts
server/tests/integridade-institucional.sql
server/tests/revogacao.integration.test.ts
server/tests/turmas.integration.test.ts
```

## Consolidação local

O modelo e os ensaios SQL formam a primeira unidade. O contexto e o importador de legado precedem as rotas que os utilizam. A mudança de contrato HTTP, os consumidores do cliente e a adaptação dos testes anteriores entram juntos para permitir a reprodução do fluxo. Os novos testes de isolamento e a documentação completam a série.

## Regra permanente para migrações Prisma

1. Gerar a proposta de SQL e revisar manualmente cada operação contra a migração anterior e o catálogo de um PostgreSQL descartável. Investigar qualquer diferença apontada por `prisma migrate diff` antes de aprovar o arquivo.
2. Conferir `information_schema.columns` e `pg_attribute` para as quatro colunas de papel. Esperar geração armazenada, expressão do papel correto e `column_default` nulo. Rejeitar mudanças automáticas de default, expressão ou tipo de geração.
3. Conferir a ordem das colunas, o predicado e a unicidade dos dois índices parciais pelas funções `pg_get_indexdef` e `pg_get_expr`. Revisar também as FKs compostas e as exclusões GiST via `pg_get_constraintdef` e `convalidated`. Preservar o intervalo semiaberto e o predicado dos vínculos confirmados.
4. Antes de implantar, aplicar o histórico completo em banco vazio e ensaiar a atualização de um legado fictício em outra base descartável. Comparar dados históricos, revogações, restrições e escopos de acesso. Executar os ensaios SQL e a regressão funcional. Registrar diferenças e interromper a implantação se alguma divergir do modelo aprovado.

**Limites e decisões pendentes.** Ensaios realizados em um único navegador e com dados sintéticos pequenos. A contenção do lock por escola e a duração da criação de índices pedem medição com carga representativa. Resolução de links antigos por atividade e rascunhos locais permanecem no escopo da fase 3. A produção requer fonte oficial de vínculos, operador e janela autorizados, avaliação do plano de recuperação e revisão do SQL de migrações futuras. A decisão imediata é consolidar localmente o estado validado.
