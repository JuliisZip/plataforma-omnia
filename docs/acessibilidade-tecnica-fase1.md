# Acessibilidade técnica do Omnia · fase 1

Worktree omnia-accessibility, branch feat/accessibility-wcag21-aa, origem d0b587496f2a42150181b9529bd71cf0557affeb. Entrega local para revisão. A comparação usa o [diagnóstico inicial](diagnostico-acessibilidade-wcag21.md).

## Resultado para quem usa o sistema

O aluno pode localizar a resposta e o comentário pelo nome acessível da pergunta. Os três grupos de feedback têm pergunta identificada. As opções de sentimento e ajuda indicam seleção com marca visual e estado pressionado, usando botões nativos. A falha de envio é anunciável e permite repetir a operação sem perder as escolhas. A confirmação possui papel de status. O botão Finalizar passou de 3,77:1 para 7,68:1 com texto branco; no hover chega a 9,72:1. O teste verificou as cores computadas após foco e hover nos temas claro, escuro e alto contraste.

Preferências, matrícula e criação de atividade usam o mesmo dialog nativo aberto por showModal. O navegador torna o fundo inerte. O componente fecha por Escape respeitando o bloqueio durante gravação, contém Tab e Shift+Tab e restaura o acionador quando continua montado. Nos quatro perfis, Enter abriu preferências, o foco chegou a Fechar, percorreu as duas extremidades e voltou ao acionador após Escape. A escolha da fonte preservou o foco.

O cabeçalho permite quebra de linha nos controles e links móveis. Na auditoria anterior a largura do documento atingia 366 px e chegava a 375 px com espaçamento ampliado. Agora os quatro painéis ficaram dentro de 320 px com a fonte Muito grande e espaçamento ajustado. Foram acionadas as quatro opções de fonte. No login, um perfil Chrome temporário com zoom nativo de 200% confirmou DPR 2, viewport e documento de 632 px em janela de 1280 px. A largura do documento não exclui, sozinha, sobreposição interna.

## Persistência e privacidade

A identidade autenticada determina a chave de preferências local. O escopo anônimo é separado; a chave legada global é removida sem transferir valores. O provider remonta ao mudar de usuário, cancela a síntese ao desmontar e conserva a configuração ao trocar de escola. Foram verificados retorno do mesmo professor, usuário seguinte com padrão, mudança de escola, logout em outra aba e restauração do padrão público. Os valores aceitos são limitados a tema, fonte, voz e velocidade. Não há registro de diagnóstico nem mudança de banco.

O armazenamento é específico do perfil de navegador e da origem; não há sincronização entre dispositivos. Quem tem acesso às ferramentas locais desse navegador pode inspecionar as chaves com identificadores de conta e preferências em claro. O isolamento implementado atende à apresentação por conta na interface; proteção contra inspeção local exigiria outra política de retenção ou armazenamento no servidor. Não guardar conteúdo pedagógico ou dados de saúde nessas chaves.

## Evidências de regressão

| Verificação | Resultado |
|---|---|
| Unidade e contratos | 19/19 |
| HTTP e PostgreSQL descartável | 31/31 |
| Playwright da baseline | 9/9, incluindo fluxo docente–curadoria–aluno, persistência, falha induzida no feedback e nova tentativa |
| Novo Playwright de acessibilidade | 1/1, quatro perfis mais retorno do professor |
| Builds e tipos | Frontend e backend aprovados; backend inclui tipos dos testes |
| ESLint frontend | Zero erros e três avisos preexistentes de Fast Refresh |
| Prisma e catálogo | Validate, generate, oito migrações existentes e ensaio institucional aprovados no banco descartável |
| npm audit | Zero vulnerabilidades conhecidas nas árvores completas e de produção do cliente e servidor |

O primeiro ensaio combinado atingiu a proteção de login e o teste de turmas recebeu “Muitas tentativas”. A execução final separou os nove cenários anteriores e o novo arquivo em dois lotes, reiniciando apenas o processo descartável da API entre eles. Para reproduzir, executar o primeiro lote excluindo acessibilidade.spec.ts e o segundo selecionando esse arquivo, com processos de API de teste independentes. A regra de autenticação continua ativa.

A consulta oficial ao registro npm identificou @axe-core/playwright 4.14.1, projeto Deque, peer playwright-core >=1.0.0 e Node >=22.12.0, compatíveis com o ambiente. A revisão automática de aprovação bloqueou a instalação por interpretar que faltava autorização específica para uma dependência nova. Package.json e lockfiles ficaram intactos. A automação aplicada usou Playwright e verificações dirigidas de nome, estado, foco, cores e largura. NVDA e um segundo motor compatível não foram localizados no ambiente verificado. Não houve instalação de programa Windows nem validação auditiva humana.

## Matriz atualizada

Cada resultado refere-se à amostra indicada. A coluna de evidência especifica a tela, a intervenção, o método e a limitação. As classificações não certificam processos inteiros que ainda requerem tecnologia assistiva ou avaliação humana.

| Critério | Nível | Anterior | Evidência, correção e limite | Atual |
|---|---|---|---|---|
| 1.1.1 | A | Não verificado | Sem intervenção. Logo de login com alt; monograma decorativo dentro de link nomeado. Falta revisão dos ícones e emojis em todos os estados. | Não verificado |
| 1.2.1 | A | Não aplicável | Sem intervenção. Nenhum áudio ou vídeo pré-gravado identificado nas jornadas. | Não aplicável |
| 1.2.2 | A | Não aplicável | Sem intervenção. Sem vídeo pré-gravado com áudio. | Não aplicável |
| 1.2.3 | A | Não aplicável | Sem intervenção. Sem mídia sincronizada pré-gravada. | Não aplicável |
| 1.2.4 | AA | Não aplicável | Sem intervenção. Sem transmissão ao vivo identificada. | Não aplicável |
| 1.2.5 | AA | Não aplicável | Sem intervenção. Sem vídeo pré-gravado que exija audiodescrição. | Não aplicável |
| 1.3.1 | A | Reprovado | Execução e feedback. Títulos identificam os textareas e os grupos; instrução e erros têm IDs associados. Teste localiza a resposta e o comentário por nome. Revisar outros formulários. | Contraexemplo corrigido na amostra |
| 1.3.2 | A | Não verificado | Sem intervenção. A sequência de seções do feedback acompanha a numeração; falta verificar a ordem de leitura nos cartões, menus e erros. | Não verificado |
| 1.3.3 | A | Não verificado | Sem intervenção. Os passos do aluno usam instruções textuais. Conteúdo pedagógico produzido pelos professores exige avaliação própria. | Não verificado |
| 1.3.4 | AA | Aprovado na amostra | Sem intervenção. Sem bloqueio de orientação no código; a aplicação foi operada em viewports retrato e paisagem. | Aprovado na amostra |
| 1.3.5 | AA | Aprovado na amostra | Sem intervenção. Login identifica usuário e senha com autocomplete=username e current-password. Escopo dos campos pessoais auditados. | Aprovado na amostra |
| 1.4.1 | A | Reprovado | Feedback. Marca de seleção textual além da cor para sentimento/ajuda; os estados também são expostos via aria-pressed. Verificado por revisão e interação no navegador. | Contraexemplo corrigido na amostra |
| 1.4.2 | A | Não aplicável | Sem intervenção. A síntese de voz exige acionamento. Sem áudio automático identificado. | Não aplicável |
| 1.4.3 | AA | Reprovado | Botão Finalizar. Branco sobre #065f46 (7,68:1), hover #064e3b (9,72:1). Estilos computados nos três temas; estado desabilitado temporário é isento do mínimo. Medição não cobre toda a paleta. | Contraexemplo corrigido na amostra |
| 1.4.4 | AA | Não verificado | Login: zoom padrão nativo configurado em 2 em perfil temporário do Chrome. Janela 1280, viewport 632, devicePixelRatio 2, scrollWidth 632. Falta percurso protegido completo nesse zoom. | Não verificado |
| 1.4.5 | AA | Aprovado na amostra | Sem intervenção. Textos da interface são HTML; imagens identificadas são marcas. Escopo do conteúdo fornecido pelo aplicativo. | Aprovado na amostra |
| 1.4.10 | AA | Reprovado | Cabeçalho e navegação móvel quebram linha; quatro painéis com fonte máxima em 320 px exercitados. Não extrapolar para detalhes longos, mensagens de erro e conteúdo autoral. | Correção parcial verificada na amostra |
| 1.4.11 | AA | Não verificado | Sem intervenção. Anel de foco do e-mail identificado. Falta medir bordas e todos os estados ativos e selecionados sobre os respectivos fundos. | Não verificado |
| 1.4.12 | AA | Não verificado | Teste dos quatro painéis aplica entrelinha 1,5, letras 0,12 em, palavras 0,16 em e margem de parágrafo 2 em. A largura total é verificada; falta inspeção visual de colisões internas. | Não verificado |
| 1.4.13 | AA | Não verificado | Sem intervenção. Sem ensaio completo de conteúdos adicionais apresentados por hover ou foco. | Não verificado |
| 2.1.1 | A | Não verificado | Tab, Shift+Tab, Enter, Espaço e Escape exercitados em preferências e escolhas de feedback. Falta completar todas as jornadas exclusivamente por teclado. | Não verificado |
| 2.1.2 | A | Não verificado | No diálogo compartilhado, Escape permite saída e volta ao acionador. Verificar todas as combinações de controles desabilitados durante salvamento. | Não verificado |
| 2.1.4 | A | Não aplicável | Sem intervenção. Sem atalhos globais por letra, número ou símbolo identificados. | Não aplicável |
| 2.2.1 | A | Não verificado | Sem intervenção. Validade da sessão e janela de distribuição existem. Verificar aviso, extensão quando aplicável e recuperação de entrada durante expiração. | Não verificado |
| 2.2.2 | A | Não verificado | Sem intervenção. Sem evidência suficiente sobre duração, repetição e possibilidade de pausar movimento ou atualização em todas as telas. | Não verificado |
| 2.3.1 | A | Não verificado | Sem intervenção. Nenhum flash observado na amostra; sem medição temporal dos estados completos. | Não verificado |
| 2.4.1 | A | Não verificado | Sem intervenção. Landmarks main e navegação presentes na amostra. Sem link de salto identificado; verificar bypass com teclado e leitor. | Não verificado |
| 2.4.2 | A | Reprovado | Página de escolha de distribuição define título por useTituloPagina. Verificado no código; falta inventário dinâmico de todos os títulos. | Contraexemplo corrigido na amostra |
| 2.4.3 | A | Reprovado | Diálogo HTML modal, primeiro foco nativo, ciclo de Tab e restauração. Verificação nos quatro perfis. Criação e matrícula reutilizam o componente; nem todos os caminhos de fechamento foram testados nesses dois diálogos. | Correção parcial verificada na amostra |
| 2.4.4 | A | Não verificado | Sem intervenção. Links legados identificam turma e período; falta revisão contextual dos links repetidos de cartões. | Não verificado |
| 2.4.5 | AA | Não verificado | Sem intervenção. Painel e navegação compartilhada oferecem caminhos alternativos em parte das áreas. Falta separar páginas de processo e destinos avulsos. | Não verificado |
| 2.4.6 | AA | Não verificado | Sem intervenção. Login e painéis têm títulos descritivos; falta conferir todos os títulos de formulário e nomes repetidos nos cartões. | Não verificado |
| 2.4.7 | AA | Não verificado | O foco permanece no diálogo ativo segundo o DOM. Inspeção visual dos anéis em todas as superfícies permanece pendente. | Não verificado |
| 2.5.1 | A | Não aplicável | Sem intervenção. Nenhuma operação exige gesto multiponto ou trajetória específica na interface examinada. | Não aplicável |
| 2.5.2 | A | Reprovado | Preferências e matrícula deixaram de fechar por mouseDown no fundo. Botão explícito e Escape disponíveis. Revisão do código nos componentes afetados. | Contraexemplo corrigido na amostra |
| 2.5.3 | A | Não verificado | Sem intervenção. Entrar conserva o texto no nome. Falta comparar rótulo visível e nome acessível de todos os comandos. | Não verificado |
| 2.5.4 | A | Não aplicável | Sem intervenção. Nenhuma ação depende de movimento do dispositivo. | Não aplicável |
| 3.1.1 | A | Aprovado na amostra | Sem intervenção. HTML declara pt-BR, confirmado nos documentos renderizados dos quatro perfis. | Aprovado na amostra |
| 3.1.2 | AA | Não verificado | Sem intervenção. Interface amostrada em português; falta revisão das passagens em outros idiomas no conteúdo de atividades. | Não verificado |
| 3.2.1 | A | Não verificado | Sem intervenção. Tab no login não mudou rota. Falta percorrer todos os controles. | Não verificado |
| 3.2.2 | A | Não verificado | Teste do professor troca instituição com fonte Grande e mantém a configuração. Previsibilidade do novo contexto ainda requer teste com usuário. | Não verificado |
| 3.2.3 | AA | Não verificado | Sem intervenção. HeaderSistema compartilhado entre áreas. Falta comparar sequência em todas as larguras e estados. | Não verificado |
| 3.2.4 | AA | Não verificado | Sem intervenção. Componentes reutilizados para notificações e conta. Falta verificar equivalência dos nomes de ações em cada jornada. | Não verificado |
| 3.3.1 | A | Não verificado | Erro de envio de feedback induzido por HTTP 503; mensagem com role=alert antes da tentativa bem-sucedida. Verificar anúncio falado e demais erros. | Não verificado |
| 3.3.2 | A | Não verificado | Sem intervenção. Login e TurmaForm têm rótulos visíveis. Examinar instruções, campos obrigatórios e formato antes do envio em curadoria e distribuição. | Não verificado |
| 3.3.3 | AA | Não verificado | Sem intervenção. Há orientação para preencher resposta vazia. Falta exercitar erros corrigíveis de data, matrícula e parecer. | Não verificado |
| 3.3.4 | AA | Não verificado | Sem intervenção. A conclusão torna a resposta imutável. Verificar se a revisão anterior à confirmação é suficiente, além de remoções e pareceres. | Não verificado |
| 4.1.1 | A | Aprovado na amostra | Sem intervenção. Na recomendação WCAG 2.1 atual este critério de parsing é considerado satisfeito para conteúdo HTML/XML. Isso não atesta validade geral do DOM. | Aprovado na amostra |
| 4.1.2 | A | Reprovado | Escolhas de sentimento, ajuda e recursos têm aria-pressed, texto e acionamento nativo de botão. Teste da seleção com Espaço e Enter. Falta validação com NVDA. | Contraexemplo corrigido na amostra |
| 4.1.3 | AA | Reprovado | Erro de envio aparece como alert; confirmação possui status. O caso de falha foi exercitado, mas o momento do anúncio da confirmação ainda depende de teste com leitor. | Correção parcial verificada na amostra |

## Arquivos e proposta de commits

- **fix(aluno): identificar respostas e tornar o feedback perceptível** — client/src/pages/aluno/{ExecutarAtividadePage,FeedbackAtividadePage,AplicacoesLegadasPage}.tsx.
- **fix(acessibilidade): gerenciar foco modal e reflow do cabeçalho** — client/src/components/shared/{DialogoModal,ConfiguracoesAcessibilidadeModal,HeaderSistema}.tsx, client/src/components/professor/NovaAtividadeModal.tsx, client/src/pages/professor/DetalhesTurmaPage.tsx e client/src/index.css.
- **fix(privacidade): separar as preferências por usuário** — client/src/main.tsx e client/src/contexts/ConfiguracoesAcessibilidadeContext.tsx.
- **test(acessibilidade): validar jornadas e dispositivos compartilhados** — client/tests/{atividades,privacidade,acessibilidade}.spec.ts.
- **docs: registrar diagnóstico e resultados da fase técnica** — docs/diagnostico-acessibilidade-wcag21.md e este relatório.

## Homologação e próxima fase proposta

Antes de declarar qualquer conformidade ampla, verificar a fala do sucesso e dos erros em NVDA, percorrer por teclado todos os estados de matrícula e criação, ampliar os testes de zoom nativo às jornadas protegidas e conferir cortes e visibilidade do foco com textos longos. Repetir em segundo motor após autorização para eventual instalação. Para a fase cognitiva e sensorial, propor sessões com participantes que usem estratégias variadas de atenção, leitura e comunicação, avaliar previsibilidade dos passos e clareza de instruções, e priorizar alterações pelos resultados. Essa fase depende de aprovação.
