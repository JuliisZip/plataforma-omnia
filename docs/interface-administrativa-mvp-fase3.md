# Interface administrativa mínima da curadoria

A fase parte da branch feat/omnia-mvp-completion em 394c62f5c9e2cd3c9e89c5edc0c936fbd0136013. O painel anterior era uma página em construção. A API já conseguia substituir o responsável de uma versão, mas o teste de navegador fazia essa atribuição diretamente por HTTP e a escrita não verificava o estado observado. O novo fluxo usa as estruturas PostgreSQL existentes.

## Contratos e permissões

| Operação | Permissão e projeção |
|---|---|
| GET /api/gestao/versoes-pendentes | Administrador com vínculo confirmado e vigente na escola ativa. Versões em análise da escola com ID, atividadeId, título, número, estado, data de envio, estado esperado e identificação mínima do revisor atual. |
| GET /api/gestao/psicologos-elegiveis | Mesmo contexto. Retorna apenas o ID do vínculo e o nome da conta profissional de psicólogos ativos, confirmados e vigentes na escola selecionada. |
| PUT /api/gestao/versoes/:id/designacao | Mesmo contexto. Exige vínculo de destino, motivo e esperada. Revalida conta, vínculo e versão no servidor. Retorna 204 após a transação, 404 para destino ou versão indisponível e 409 para designação desatualizada de versão ainda em análise. |

O professor cria, submete e distribui. O administrador atribui a revisão na própria escola. O psicólogo recebe somente sua fila; aprovar ou devolver continua sob a autorização de curadoria individual. O aluno executa atividades distribuídas. Nenhuma projeção administrativa desta tela inclui parecer, e-mail, diagnóstico, resposta, progresso ou feedback individual.

## Concorrência e histórico

A transação ReadCommitted usa o lock exclusivo da instituição para escritas administrativas, compatível com os locks das operações escolares existentes. A confirmação também lê a conta de destino ativa sob lock compartilhado. O valor observado é obrigatório e opaco para o cliente: null quando nunca houve designação, identificador para a última aberta e identificador acompanhado do instante de término para a última encerrada. A API compara no interior da transação, encerra o registro anterior, cria outro e grava o evento com motivo. Um 409 descarta o formulário e atualiza a fila. O administrador precisa selecionar e confirmar de novo. O cliente não repete automaticamente a escrita em conflito.

A fila apresenta versões em análise; a remoção de uma versão da fila ou de um candidato torna uma seleção anterior indisponível. A tela identifica também a ausência de substituto elegível. Ocorrências de autorização perdida e erros são comunicadas. A rota protegida remonta o painel quando muda a conta ou instituição; requisições podem ser abortadas ao desmontar e o interceptor comum descarta respostas de uma geração anterior.

## Roteiro proposto para certificação integrada

Em clone limpo da futura candidata e banco descartável, instalar pelos lockfiles, aplicar as dez migrações e preparar contas fictícias. Demonstrar criação e submissão em A, atribuição e substituição pela administração de A, aprovação individual, distribuição e feedback opcional. Repetir com duas escolas para confirmar fronteiras de autoridade. Publicar voluntariamente uma versão aprovada, demonstrar leitura global sem progresso e cópia com crédito em B, nova curadoria e distribuição local. Demonstrar consulta NLP interna e fallback ao catálogo local, conferindo indisponibilidade imediata após retirada. Registrar regressões, auditorias, varreduras, corpus congelado, restauração PostgreSQL, hashes e rastreabilidade.

Impedimentos para propor a candidata incluem falha na jornada, vazamento entre escolas, sobrescrita silenciosa ou perda de dados na restauração. Registrar separadamente as limitações de navegador, avaliação humana de acessibilidade, relevância pedagógica e escala. Republicação de derivados, OAuth, chat e anexos estão fora desta entrega. Antes de publicar a candidata, aprovar o hash, revisar autoria, credenciais e referências remotas. Integração final e publicação exigem autorização separada.

## Evidências da implementação local

A retomada encontrou três arquivos administrativos já editados. A edição anterior recusada dos testes PostgreSQL não tinha sido aplicada. A suíte foi complementada no worktree mediante aprovação. Os 19 testes de unidade e contrato e os 42 de integração HTTP/PostgreSQL passaram. Destes últimos, três novos cenários cobrem projeção e elegibilidade, concorrência com dois administradores e encerramento de vínculo concorrente com designação. As primeiras tentativas revelaram dependências indevidas entre fixtures de usuários; os ensaios usam identidades fictícias independentes. As verificações de compilação, tipos, Prisma validate/generate, dez migrações e seed isolados passaram. As quatro auditorias npm (frontend e backend, completas e produção) registraram zero vulnerabilidades. Lint do frontend registrou três avisos preexistentes de Fast Refresh e zero erros.

Na jornada de navegador, professor submete, administrador seleciona e confirma, psicólogo revisa, professor distribui e aluno conclui e envia feedback. Um psicólogo fictício adicional permite verificar substituição real. A preparação desse vínculo não designa a versão. Duas abas da mesma conta exercitam conflito de interface; duas identidades administrativas diferentes exercitam concorrência no PostgreSQL. O teste verifica persistência e limpa somente as fixtures. Com nomes longos, o seletor excedia o viewport de 320 px; a correção limita a coluna e o controle e preserva o teste de largura, sem ocultar overflow da página.

### Arquivos e proposta de commits locais

- `feat(gestao): proteger designacoes concorrentes e listar revisores elegiveis` — server/src/modules/instituicoes/gestao.routes.ts e server/tests/instituicoes.integration.test.ts.
- `feat(client): integrar fila administrativa e designacao acessivel` — client/src/pages/administracao/PainelAdministrativoPage.tsx.
- `test(gestao): validar a jornada administrativa dos quatro perfis` — client/tests/atividades.spec.ts e server/scripts/atividades-e2e.mjs.
- `docs: registrar validacao da interface administrativa` — este relatório e docs/matriz-rastreabilidade-requisitos-tcc.md.

O planejamento de anexos e a atualização do plano do MVP pertencem a uma revisão documental separada. A certificação independente depende de autorização para consolidar o conteúdo administrativo e reproduzi-lo em checkout limpo.

## Resultado final da regressão local

Em 2 de dezembro de 2026, a repetição com o seletor corrigido passou nos 11 testes Playwright, incluindo designação, conflito em duas abas, substituição confirmada, jornada escolar dos quatro perfis e biblioteca entre escolas. Total funcional: 72 aprovados (19 + 42 + 11). Das 50 varreduras axe-core, 46 preservadas e quatro administrativas, nenhuma registrou violação automática. As regras inconclusivas apareceram em 44 varreduras para label-content-name-mismatch, 16 para color-contrast e duas para aria-prohibited-attr; uma varredura pode conter mais de uma regra inconclusiva. A medição de largura passou nos três temas com fonte Muito grande e espaçamento ampliado. Firefox, fala do leitor de tela, comandos por voz e revisão humana dos inconclusivos permanecem para homologação. Git diff --check e git fsck --full --no-dangling passaram. O banco principal, o corpus experimental e as dez migrações ficaram preservados. Os resultados correspondem ao worktree local anterior à consolidação.
