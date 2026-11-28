# Diagnóstico de acessibilidade e inclusão do Omnia

## Resumo executivo

O Omnia apresenta barreiras concretas no fluxo do aluno e no painel de preferências compartilhado pelos quatro perfis. As primeiras correções devem tornar a seleção de feedback perceptível por teclado e leitor de tela, identificar o campo de resposta, anunciar falhas e manter o foco dentro dos diálogos. A auditoria classificou os 50 critérios A e AA em **5 aprovados no escopo examinado, 9 reprovados, 9 não aplicáveis e 27 não verificados integralmente**. Os nove reprovados impedem uma declaração de conformidade AA. Os resultados referem-se ao código e aos conteúdos fictícios examinados. [Recomendação WCAG 2.1 do W3C](https://www.w3.org/TR/WCAG21/)

Branch local `feat/accessibility-wcag21-aa`, worktree `omnia-accessibility`, origem `d0b587496f2a42150181b9529bd71cf0557affeb`. Git fsck verificado na preparação. Main e as três branches certificadas conservaram suas referências. A investigação do comando de leitura confirmou que o componente abre normalmente. O código de saída 1 veio da busca final por `axe.min.js` em node_modules, sem correspondência.

## Evidências e método

- **Chrome e Playwright.** Foram reaproveitados o build e os testes do mesmo commit certificado. O ensaio anterior à interrupção usou API e banco fictícios isolados. Os nove testes de navegador passaram, inclusive o fluxo do professor à execução e ao feedback do aluno, seleção institucional e revogação de sessão entre abas. Esses testes demonstram funcionamento, mas não simulam um usuário de leitor de tela. Os outros 50 testes da baseline não foram repetidos nesta auditoria documental.
- **Inspeção dirigida de teclado.** Com foco no acionador de preferências, Enter abriu a janela; o elemento ativo estava fora do diálogo. Tab também caiu fora. Após mudar a fonte e pressionar Escape, o diálogo fechou e o acionador não recuperou o foco. No login, o primeiro Tab alcançou o e-mail e a tentativa de envio vazio deixou dois campos inválidos. No login ampliado o foco tinha outline nativo e anel índigo de 2 px. Evidência obtida por teclas reais do navegador sob automação, inspeção do DOM e leitura manual de código; não houve sessão humana assistida com NVDA.
- **Largura e espaçamento.** Com viewport de 320 × 780 px CSS, login, painel e turmas do professor ocuparam 320 px com a fonte padrão. Após escolher Muito grande, a raiz passou de 16 para 20 px. Fila, histórico, painel do aluno, perfil, administração e notificações chegaram a 366 px. Com entrelinha 1,5, letras 0,12 em, palavras 0,16 em e margem inferior de parágrafo 2 em, a largura chegou a 375 px nas quatro amostras de perfil. Investigar qual elemento excede a largura e se há corte de controles; a largura sozinha não demonstra perda pelo espaçamento.
- **Ampliação e cor.** Na retomada, o build certificado foi servido ao Chrome local com sessão anônima simulada para medir o login, sem acessar API ou banco. Com zoom CSS 2 e viewport de 1280 px, a largura do documento permaneceu 1280 px e o primeiro campo recebeu foco. O teste não substitui zoom nativo em jornadas completas. O botão Entrar apresentou branco sobre RGB(67,56,202) nos temas claro e escuro, contraste 7,90:1, e branco sobre RGB(0,76,151) no alto contraste, 8,47:1. O título mudou de RGB(17,24,39) sobre branco para RGB(249,250,251) sobre RGB(17,24,39) no tema escuro. Já a classe do botão final da execução combina branco e #059669, 3,77:1 no tema padrão.
- **Ferramentas.** Sem execução de axe-core, Lighthouse, NVDA ou segundo motor. A revisão de semântica, as medições no Chrome e a síntese nativa não substituem esses ensaios. Lighthouse pode priorizar problemas em páginas carregadas, mas não cobre por si só os estados autenticados, diálogos e decisões de uma jornada. Nenhuma instalação foi feita.

## Inventário e impacto por jornada

| Perfil | Telas e estados examinados | Impacto e cobertura |
|---|---|---|
| Público e compartilhado | Login, perfil, fallback, acesso negado, seleção de escola, cabeçalho desktop/móvel, rodapé, notificações e preferências | Login com labels e alerta; nas páginas amostradas houve um h1 e um main. Falta validar foco após redirecionamento, mudança de escola e retorno de falha. HeaderSistema possui nomes explícitos para navegação, conta e configurações. |
| Professor | Painel, turmas, detalhes de turma e aluno, matrícula, acompanhamento, atividades, criação/edição, versões, ajustes, histórico, distribuição, confirmação e erro | TurmaForm relaciona labels e inputs. Repetir ensaio de foco também em NovaAtividadeModal e no modal de matrícula de DetalhesTurmaPage. A seleção institucional e o percurso de distribuição têm regressão funcional. Revisar mensagens por campo e preservação da entrada ao corrigir. |
| Psicólogo | Fila, revisão da versão, decisão, solicitação de ajustes e histórico | A fila e o histórico excederam 320 px com fonte maior. Há foco explícito na revisão; falta verificar destino ao decidir, anúncio do erro e sequência dos critérios com leitor. O E2E anterior percorreu aprovação; a solicitação de ajustes requer ensaio assistivo próprio. |
| Aluno | Painel, seleção de distribuição antiga, execução por etapa, resposta, conclusão, feedback, configurações | A opção da distribuição antiga verbaliza inclusive UUID completo. A pergunta visível não identifica programaticamente os campos de texto. Estado de escolhas e falhas do feedback não são comunicados adequadamente. O botão de finalizar tem contraste insuficiente. |
| Administrador | Painel administrativo, perfil, contexto e central de notificações | PainelAdministrativoPage renderiza PaginaEmConstrucao. Gestão de vínculos, matrículas, responsabilidades e designações existe via API; não há jornada visual implementada para avaliar essas quatro tarefas. A central e o painel foram abertos sob o perfil correto. |

Inventário de arquivos em `client/src`. A lista inclui componentes auxiliares e páginas reservadas; o roteamento efetivo está em `routes/AppRoutes.tsx` e `routes/ProtectedRoute.tsx`.

```text
client/src/pages/psicologo/SolicitarAjustesPage.tsx
client/src/pages/psicologo/RevisaoAtividadePage.tsx
client/src/pages/psicologo/HistoricoValidacoesPage.tsx
client/src/pages/psicologo/FilaDeCuradoriaPage.tsx
client/src/components/shared/StatusAtividadeBadge.tsx
client/src/components/shared/SistemaLayout.tsx
client/src/components/shared/PaginaEmConstrucao.tsx
client/src/components/shared/HeaderSistema.tsx
client/src/components/shared/FooterSistema.tsx
client/src/components/shared/FilaDeCuradoriaCard.tsx
client/src/components/shared/ConfiguracoesAcessibilidadeModal.tsx
client/src/components/shared/AtividadeFavoritaCard.tsx
client/src/components/shared/AtividadeCard.tsx
client/src/components/shared/AtipicidadeBadge.tsx
client/src/components/professor/VersoesAtividade.tsx
client/src/components/professor/TurmaForm.tsx
client/src/components/professor/NovaAtividadeModal.tsx
client/src/pages/professor/AlunosAcompanhamentoPage.tsx
client/src/pages/professor/AjustarAtividadePage.tsx
client/src/pages/professor/MinhasTurmasPage.tsx
client/src/pages/professor/MinhasAtividadesPage.tsx
client/src/pages/professor/HistoricoCuradoriaAtividadePage.tsx
client/src/pages/professor/ErroSalvarAtividadePage.tsx
client/src/pages/professor/EditarAtividadePage.tsx
client/src/pages/professor/DetalhesTurmaPage.tsx
client/src/pages/professor/DetalhesAtividadePage.tsx
client/src/pages/professor/DetalhesAlunoPage.tsx
client/src/pages/professor/DashboardProfessorPage.tsx
client/src/pages/professor/ConversasPage.tsx
client/src/pages/professor/ConfirmacaoEnvioPage.tsx
client/src/pages/professor/AplicarAtividadePage.tsx
client/src/pages/administracao/PainelAdministrativoPage.tsx
client/src/pages/comum/CentralNotificacoesPage.tsx
client/src/pages/comum/RecomendacaoInteligentePage.tsx
client/src/pages/comum/PerfilContaPage.tsx
client/src/pages/comum/PainelInteligentePage.tsx
client/src/pages/comum/PaginaNaoEncontrada.tsx
client/src/pages/comum/LoginPage.tsx
client/src/pages/comum/ConversasPage.tsx
client/src/pages/aluno/RecomendacaoInteligentePage.tsx
client/src/pages/aluno/PainelAlunoPage.tsx
client/src/pages/aluno/FeedbackAtividadePage.tsx
client/src/pages/aluno/ExecutarAtividadePage.tsx
client/src/pages/aluno/AplicacoesLegadasPage.tsx
```

## Matriz WCAG 2.1

“Aprovado” indica evidência delimitada na última coluna. “Não aplicável” indica ausência da condição disparadora no conteúdo examinado. “Não verificado” inclui cobertura parcial ou evidência insuficiente para decidir. Um único contraexemplo permite reprovar um critério.

| Critério | Nível | Resultado | Evidência ou verificação pendente |
|---|---|---|---|
| 1.1.1 | A | Não verificado | Logo de login com alt; monograma decorativo dentro de link nomeado. Falta revisão dos ícones e emojis em todos os estados. |
| 1.2.1 | A | Não aplicável | Nenhum áudio ou vídeo pré-gravado identificado nas jornadas. |
| 1.2.2 | A | Não aplicável | Sem vídeo pré-gravado com áudio. |
| 1.2.3 | A | Não aplicável | Sem mídia sincronizada pré-gravada. |
| 1.2.4 | AA | Não aplicável | Sem transmissão ao vivo identificada. |
| 1.2.5 | AA | Não aplicável | Sem vídeo pré-gravado que exija audiodescrição. |
| 1.3.1 | A | Reprovado | O título visível “Sua resposta” e a pergunta de comentário não estão associados programaticamente aos respectivos textareas. |
| 1.3.2 | A | Não verificado | A sequência de seções do feedback acompanha a numeração; falta verificar a ordem de leitura nos cartões, menus e erros. |
| 1.3.3 | A | Não verificado | Os passos do aluno usam instruções textuais. Conteúdo pedagógico produzido pelos professores exige avaliação própria. |
| 1.3.4 | AA | Aprovado | Sem bloqueio de orientação no código; a aplicação foi operada em viewports retrato e paisagem. |
| 1.3.5 | AA | Aprovado | Login identifica usuário e senha com autocomplete=username e current-password. Escopo dos campos pessoais auditados. |
| 1.4.1 | A | Reprovado | No feedback, seleção de sentimento e nível de ajuda muda apenas borda e fundo. O emoji e o rótulo não mudam com a seleção. |
| 1.4.2 | A | Não aplicável | A síntese de voz exige acionamento. Sem áudio automático identificado. |
| 1.4.3 | AA | Reprovado | Finalizar Atividade usa texto branco sobre emerald-600 em tamanho normal no tema padrão, contraste calculado 3,77:1. Mínimo 4,5:1. |
| 1.4.4 | AA | Não verificado | Login suportou ampliação CSS de 200%. Falta zoom nativo e avaliação completa de conteúdo e funcionalidade. |
| 1.4.5 | AA | Aprovado | Textos da interface são HTML; imagens identificadas são marcas. Escopo do conteúdo fornecido pelo aplicativo. |
| 1.4.10 | AA | Reprovado | A 320 px, com a fonte Muito grande disponível no produto, o documento atingiu 366 px nos painéis e na central. |
| 1.4.11 | AA | Não verificado | Anel de foco do e-mail identificado. Falta medir bordas e todos os estados ativos e selecionados sobre os respectivos fundos. |
| 1.4.12 | AA | Não verificado | Ensaio de espaçamento produziu largura de 375 px. Falta medir espaçamento após parágrafos e verificar perda de conteúdo ou função. |
| 1.4.13 | AA | Não verificado | Sem ensaio completo de conteúdos adicionais apresentados por hover ou foco. |
| 2.1.1 | A | Não verificado | Login e abertura do painel de preferências por teclado exercitados. Falta completar curadoria, matrícula e execução exclusivamente por teclado. |
| 2.1.2 | A | Não verificado | Escape fechou preferências. O foco escapar para o fundo é falha de ordem; falta verificar aprisionamento nos demais diálogos. |
| 2.1.4 | A | Não aplicável | Sem atalhos globais por letra, número ou símbolo identificados. |
| 2.2.1 | A | Não verificado | Validade da sessão e janela de distribuição existem. Verificar aviso, extensão quando aplicável e recuperação de entrada durante expiração. |
| 2.2.2 | A | Não verificado | Sem evidência suficiente sobre duração, repetição e possibilidade de pausar movimento ou atualização em todas as telas. |
| 2.3.1 | A | Não verificado | Nenhum flash observado na amostra; sem medição temporal dos estados completos. |
| 2.4.1 | A | Não verificado | Landmarks main e navegação presentes na amostra. Sem link de salto identificado; verificar bypass com teclado e leitor. |
| 2.4.2 | A | Reprovado | AplicacoesLegadasPage não define título próprio; em escolha ambígua mantém o título anterior durante navegação SPA ou o genérico Omnia ao entrar diretamente. |
| 2.4.3 | A | Reprovado | No diálogo de preferências, Enter abriu sem mover foco, o Tab seguinte permaneceu fora e Escape após selecionar tamanho não devolveu foco ao acionador. |
| 2.4.4 | A | Não verificado | Links legados identificam turma e período; falta revisão contextual dos links repetidos de cartões. |
| 2.4.5 | AA | Não verificado | Painel e navegação compartilhada oferecem caminhos alternativos em parte das áreas. Falta separar páginas de processo e destinos avulsos. |
| 2.4.6 | AA | Não verificado | Login e painéis têm títulos descritivos; falta conferir todos os títulos de formulário e nomes repetidos nos cartões. |
| 2.4.7 | AA | Não verificado | Foco pode permanecer atrás da camada modal visível. Login tem indicador computado de 2 px; repetir inspeção visual nos três temas. |
| 2.5.1 | A | Não aplicável | Nenhuma operação exige gesto multiponto ou trajetória específica na interface examinada. |
| 2.5.2 | A | Reprovado | O fundo de ConfiguracoesAcessibilidadeModal fecha em mouseDown, antes de o usuário poder cancelar afastando o ponteiro. |
| 2.5.3 | A | Não verificado | Entrar conserva o texto no nome. Falta comparar rótulo visível e nome acessível de todos os comandos. |
| 2.5.4 | A | Não aplicável | Nenhuma ação depende de movimento do dispositivo. |
| 3.1.1 | A | Aprovado | HTML declara pt-BR, confirmado nos documentos renderizados dos quatro perfis. |
| 3.1.2 | AA | Não verificado | Interface amostrada em português; falta revisão das passagens em outros idiomas no conteúdo de atividades. |
| 3.2.1 | A | Não verificado | Tab no login não mudou rota. Falta percorrer todos os controles. |
| 3.2.2 | A | Não verificado | Selecionar instituição remonta a área escolar. Verificar instrução antecipada, previsibilidade e foco no novo contexto. |
| 3.2.3 | AA | Não verificado | HeaderSistema compartilhado entre áreas. Falta comparar sequência em todas as larguras e estados. |
| 3.2.4 | AA | Não verificado | Componentes reutilizados para notificações e conta. Falta verificar equivalência dos nomes de ações em cada jornada. |
| 3.3.1 | A | Não verificado | Login vazio expôs dois inputs inválidos; falha de autenticação tem alerta. Falta mapear erros de cada operação ao campo correspondente. |
| 3.3.2 | A | Não verificado | Login e TurmaForm têm rótulos visíveis. Examinar instruções, campos obrigatórios e formato antes do envio em curadoria e distribuição. |
| 3.3.3 | AA | Não verificado | Há orientação para preencher resposta vazia. Falta exercitar erros corrigíveis de data, matrícula e parecer. |
| 3.3.4 | AA | Não verificado | A conclusão torna a resposta imutável. Verificar se a revisão anterior à confirmação é suficiente, além de remoções e pareceres. |
| 4.1.1 | A | Aprovado | Na recomendação WCAG 2.1 atual este critério de parsing é considerado satisfeito para conteúdo HTML/XML. Isso não atesta validade geral do DOM. |
| 4.1.2 | A | Reprovado | Botões de sentimento e ajuda no feedback não expõem estado selecionado por checked ou aria-pressed. Preferências já usam aria-pressed. |
| 4.1.3 | AA | Reprovado | A mensagem de erro de FeedbackAtividadePage é inserida em div sem alerta, live region ou transferência de foco. Login tem role=alert. |

## Preferências, privacidade e inclusão cognitiva

| Recurso | Estado observado |
|---|---|
| Tema | Implementado no contexto React, em data-omnia-theme e em sobrescritas CSS por classe. Claro, escuro e alto contraste alteram o login no navegador. A cobertura de contraste dos componentes internos é parcial. |
| Fonte | Quatro opções, raiz de 14, 16, 18 ou 20 px em index.css. A opção de 20 px funcionou entre páginas e após recarga. O transbordamento limita a utilidade. |
| Voz e velocidade | Implementação parcial verificada no código. Usa Web Speech, lista de vozes, preferência por português, taxa configurável, iniciar/parar. Nomes usados para escolher voz dependem do sistema. Sem validação auditiva. |
| Espaçamento, família tipográfica, movimento e estímulos | Nenhum controle individual correspondente no contexto. A interface oferece tamanho, tema, voz e velocidade. Há regra pontual de movimento em App.css; não foi demonstrada cobertura de todos os elementos. A emulação de movimento reduzido permitiu navegar, sem medir todas as transições. |
| Persistência e dispositivo compartilhado | A chave local omnia:configuracoes-acessibilidade é comum ao navegador. A preferência de fonte e tema do professor reapareceu nas contas seguintes. A chave contém preferências visuais e de voz. Essa continuidade pode ajudar ou prejudicar o próximo usuário e revelar uma preferência pessoal; não constitui, por si só, vazamento de resposta pedagógica. |
| Leitura e troca de sessão | lerPagina usa textContent de main ou body. O cancelamento aparece na desmontagem do provider, ao parar ou restaurar padrões. Verificar em ensaio auditivo se uma fala iniciada é cancelada ao sair ou mudar de contexto e se inclui texto oculto. Não há evidência de áudio indevido reproduzido. |

**Recomendações complementares.** As etapas numeradas e o salvamento parcial ajudam quem precisa retomar a tarefa. Para reduzir decisões simultâneas, testar instrução curta por etapa e resumo antes do envio definitivo. Para distinguir distribuições, avaliar turma, período e um diferenciador curto e inequívoco, preservando internamente o ID canônico. Manter feedback textual de salvamento, sem anunciar cada tecla. Oferecer escolhas reversíveis de apresentação, testar legibilidade e densidade com pessoas que usem diferentes estratégias de atenção, leitura e processamento sensorial. Não deduzir preferências de TEA, TDAH ou dislexia nem registrar diagnóstico para ajustar a interface.

## Prioridades, aceite e regressão

1. **Alta · participação do aluno.** Em ExecutarAtividadePage e FeedbackAtividadePage, associar as perguntas aos campos, representar escolha única e múltipla com semântica apropriada, tornar a seleção perceptível sem cor e anunciar erro junto ao campo. Rever contraste da ação final e oportunidade de revisão antes da conclusão imutável. Aceite: aluno consegue responder, identificar seleção, corrigir e concluir por teclado e leitor; contraste normal pelo menos 4,5:1. O servidor continua decidindo validade, atomicidade e revogação.
2. **Alta · foco compartilhado.** Auditar e padronizar entrada, contenção, saída e retorno de foco nos diálogos de preferências, criação e matrícula. Tratar acionamento de fundo e Escape de forma previsível. Aceite: Tab e Shift+Tab permanecem na janela aberta, foco inicial é identificável, o fundo fica inativo e o foco retorna a um destino autorizado e existente.
3. **Alta · reflow.** Identificar elementos excedentes no cabeçalho, cartões e formulários. Testar temas, maior fonte, 320 px e zoom nativo 200%, retrato e paisagem. Aceite: tarefas sem rolagem horizontal em conteúdo comum, perda de controles ou sobreposição ao aplicar os quatro ajustes de espaçamento.
4. **Média · navegação e formulários.** Título específico ao selecionar distribuição, salto ao conteúdo, sequência de títulos, rótulos de links e foco em rotas SPA. Auditar alterações de contexto, validação de datas, mensagens de autorização e recuperação de falhas. Aceite: título e foco identificam o destino e nenhum aviso revela usuário ou instituição alheia.
5. **Homologação inclusiva.** Aprovar a política de preferência por dispositivo, sessão ou conta antes de mudar sua persistência. Medir voz em dispositivo compartilhado, ampliar amostra de contraste e fazer teste humano com teclado, NVDA e segundo motor. Propostas de diminuir estímulos ou alterar tipografia exigem validação com usuários, separadamente das falhas normativas.

Para cada correção aprovada, executar os 19 testes de unidade/contrato, 31 de integração e nove de navegador em ambiente descartável. Somar asserções específicas para nome, papel, estado, anúncio e foco sem trocar os testes anteriores. Exercitar duas instituições, rematrícula, revogação durante a tarefa, respostas tardias, múltiplas abas e logout. Não inserir dados privados ocultos no DOM para facilitar leitura; o nome acessível deve usar somente informações já autorizadas. Preservar oito migrações, restrições PostgreSQL e minimização dos DTOs. A homologação deve guardar resultados por página, estado, tema, navegador e tecnologia assistiva.

**Decisões para aprovação.** Ordem das correções, política de preferências compartilhadas e participação de usuários na homologação. Para ampliar a cobertura, aprovar separadamente eventual instalação de axe-core para verificações semânticas repetíveis, NVDA para leitura efetiva e Firefox para comparação entre motores. As lacunas de interface administrativa devem seguir decisão funcional própria.
