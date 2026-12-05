# Certificação local de acessibilidade e inclusão do Omnia

## Escopo e referências

A entrega cobre a acessibilidade técnica das jornadas de professor, psicólogo, aluno e administrador e o núcleo de execução da atividade pelo aluno. A recuperação funcional é **ce4c159f2c2997793c219585f7ec85c756b7130d**. O commit que acrescenta este relatório identifica a recuperação documental final. Sua única diferença em relação à recuperação funcional deve ser este arquivo. Autoria dos commits de consolidação: felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>.

A revisão dos quatro arquivos encontrou apenas interface, teste com dados fictícios e documentação. O backend permanece idêntico à baseline institucional d0b587496f2a42150181b9529bd71cf0557affeb. A entrega cognitiva preserva os lockfiles, os três temas, as preferências individuais, o conteúdo pedagógico e o contrato de autorização por distribuição. Nenhuma credencial operacional ou dado de aluno real foi identificado no material revisado.

## Evolução da experiência

O diagnóstico identificou problemas de foco, nomes acessíveis, identificação da resposta e legibilidade. A primeira fase associou rótulos e mensagens aos controles, tratou o foco do diálogo, o cabeçalho estreito e as preferências em dispositivo compartilhado. A revisão complementar alinhou o nome acessível ao rótulo visível, revisou a seleção institucional e corrigiu contraste e estado dos controles de velocidade. No tema escuro, os quatro elementos corrigidos passaram da faixa de 1,24:1–2,24:1 para 12,78:1 na medição documentada. A regressão verifica também as cores de foco e hover e o estado selecionado.

Na execução, o aluno lê a instrução original, vê a etapa registrada e pode retornar à anterior sem perder avanço. Uma distribuição com duas etapas mostrou 50% após a primeira e recuperou o texto na recarga. A segunda distribuição abriu vazia. A tela distingue texto pendente, gravação em curso, resposta persistida e falha recuperável. Após falha HTTP 503, o texto permaneceu disponível e Enter repetiu a operação. A requisição retida manteve o aviso de gravação e a confirmação só apareceu após o PUT bem-sucedido. A conclusão usa a operação transacional do servidor e oferece feedback opcional e retorno ao painel.

## Segurança e privacidade

A integração testa isolamento entre instituições, revogação com sessão aberta, rematrícula sem reativação, independência de distribuições, rollback e conclusão concorrente. A interface removeu o campo quando a gravação recebeu 404. A revogação é efetiva no servidor; o navegador toma conhecimento na comunicação seguinte. Os testes de troca de escola, logout entre abas e troca de conta verificam descarte de dados e preferências. A fila de gravação é local à página, e sua confirmação depende da montagem ainda ativa e da assinatura da última edição. A regressão exercita resposta tardia em troca de contexto. Ela não percorre todas as intercalações possíveis de logout e confirmação de PUT na tela do aluno. Os DTOs minimizados e os controles do backend não receberam alterações nesta branch.

## Certificação independente

Clone local sem hardlinks de ce4c159. As duas instalações com npm ci resolveram os respectivos lockfiles. Builds e tipos passaram nos dois projetos. ESLint registrou zero erros e três avisos anteriores de Fast Refresh. As quatro consultas npm audit, completas e de produção, retornaram zero vulnerabilidades conhecidas. Prisma validate e generate passaram. PostgreSQL 17 descartável recebeu as oito migrações existentes e o seed fictício. Foram verificadas as restrições de catálogo e as quatro diferenças previamente documentadas de defaults de colunas geradas. O banco principal ficou fora do ensaio. Git fsck passou no repositório e no clone.

**60/60 testes**: 19 de unidade e contratos, 31 de integração HTTP/PostgreSQL e 10 Playwright em Chrome headless. Os novos cenários ampliam a jornada existente. As preferências individuais, os três temas, foco, teclado e reflow em 320 pixels CSS foram exercitados, inclusive a recuperação com fonte Muito grande e espaçamento ampliado.

Em ensaio suplementar com outro banco descartável, o aluno concluiu, acionou “Ir para minhas atividades” com Enter e reencontrou a distribuição no painel sem enviar feedback. O ensaio ficou fora da contagem dos 60 testes.

**Axe-core:** as 35 ocorrências da amostra inicial de 29 varreduras caíram a zero nas 29 comparáveis. A etapa complementar ampliou a cobertura a 36. A certificação atual repetiu as 36 e acrescentou quatro estados, alcançando 40 varreduras e zero violações detectadas. A tabela registra também as regras que o motor deixou inconclusivas por estado. O mesmo nome de estado pode ocorrer em visitas ou perfis diferentes.

| Página | Estado | Tema | Regras inconclusivas |
|---|---|---|---|
| /professor/atividades | criar atividade | claro | label-content-name-mismatch |
| /psicologo/curadoria/:id | revisão | claro | label-content-name-mismatch |
| /professor/atividades/:id/aplicar | distribuição | claro | color-contrast, label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | núcleo: falha de salvamento | claro | color-contrast, label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | núcleo: salvamento em andamento | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | núcleo: resposta confirmada | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | execução | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | finalização por tema | escuro | color-contrast, label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | extra: velocidade em foco e hover | escuro | color-contrast, label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | extra: velocidade selecionada | escuro | color-contrast, label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | finalização por tema | daltonico | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | finalização por tema | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/feedback | erro feedback | claro | color-contrast, label-content-name-mismatch |
| /notificacoes | notificação | claro | label-content-name-mismatch |
| /aluno/atividades/:id/executar | escolher distribuição | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | núcleo: autorização encerrada | claro | label-content-name-mismatch |
| /professor/turmas | seletor institucional | claro | Nenhum |
| /professor/turmas | seletor institucional | claro | label-content-name-mismatch |
| /professor/turmas | turmas | claro | label-content-name-mismatch |
| /professor/turmas/:id | matrícula | claro | label-content-name-mismatch |
| /login | login | claro | Nenhum |
| /professor/painel | preferências | claro | label-content-name-mismatch |
| /professor/painel | painel ampliado | claro | color-contrast, label-content-name-mismatch |
| /professor/painel | extra: espaçamento ampliado | claro | color-contrast, label-content-name-mismatch |
| /login | login | claro | Nenhum |
| /psicologo/curadoria | preferências | claro | label-content-name-mismatch |
| /psicologo/curadoria | painel ampliado | claro | aria-prohibited-attr, label-content-name-mismatch |
| /psicologo/curadoria | extra: espaçamento ampliado | claro | aria-prohibited-attr, label-content-name-mismatch |
| /login | login | claro | Nenhum |
| /aluno/painel | preferências | claro | label-content-name-mismatch |
| /aluno/painel | painel ampliado | claro | label-content-name-mismatch |
| /aluno/painel | extra: espaçamento ampliado | claro | label-content-name-mismatch |
| /login | login | claro | Nenhum |
| /administracao | preferências | claro | label-content-name-mismatch |
| /administracao | painel ampliado | claro | label-content-name-mismatch |
| /administracao | extra: espaçamento ampliado | claro | label-content-name-mismatch |
| /login | login | claro | Nenhum |
| /professor/painel | preferências | claro | label-content-name-mismatch |
| /professor/painel | painel ampliado | claro | color-contrast, label-content-name-mismatch |
| /professor/painel | extra: espaçamento ampliado | claro | color-contrast, label-content-name-mismatch |

## Matriz WCAG 2.1 A e AA

A coluna final restringe as conclusões à amostra. O núcleo acrescenta evidências em critérios específicos. Os demais conservam a classificação da revisão complementar. As evidências das fases anteriores constam nos relatórios [técnico](acessibilidade-tecnica-fase1.md) e [complementar](certificacao-acessibilidade-tecnica-complementar.md).

| Critério | Nível | Diagnóstico | Fase técnica | Complementar | Evidência e limites acumulados | Resultado atual |
|---|---|---|---|---|---|---|
| 1.1.1 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Logo de login com alt; monograma decorativo dentro de link nomeado. Falta revisão dos ícones e emojis em todos os estados.  | Não verificado integralmente |
| 1.2.1 | A | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Nenhum áudio ou vídeo pré-gravado identificado nas jornadas.  | Não aplicável |
| 1.2.2 | A | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Sem vídeo pré-gravado com áudio.  | Não aplicável |
| 1.2.3 | A | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Sem mídia sincronizada pré-gravada.  | Não aplicável |
| 1.2.4 | AA | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Sem transmissão ao vivo identificada.  | Não aplicável |
| 1.2.5 | AA | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Sem vídeo pré-gravado que exija audiodescrição.  | Não aplicável |
| 1.3.1 | A | Reprovado | Contraexemplo corrigido na amostra | Aprovado na amostra | Seleção inicial agora tem main, h1 e controle rotulado. Sem alertas estruturais; falta leitura assistida.  | Aprovado na amostra |
| 1.3.2 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. A sequência de seções do feedback acompanha a numeração; falta verificar a ordem de leitura nos cartões, menus e erros.  | Não verificado integralmente |
| 1.3.3 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Os passos do aluno usam instruções textuais. Conteúdo pedagógico produzido pelos professores exige avaliação própria.  | Não verificado integralmente |
| 1.3.4 | AA | Aprovado na amostra | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Sem bloqueio de orientação no código; a aplicação foi operada em viewports retrato e paisagem.  | Aprovado na amostra |
| 1.3.5 | AA | Aprovado na amostra | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Login identifica usuário e senha com autocomplete=username e current-password. Escopo dos campos pessoais auditados.  | Aprovado na amostra |
| 1.4.1 | A | Reprovado | Contraexemplo corrigido na amostra | Aprovado na amostra | Feedback. Marca de seleção textual além da cor para sentimento/ajuda; os estados também são expostos via aria-pressed. Verificado por revisão e interação no navegador.  | Aprovado na amostra |
| 1.4.2 | A | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. A síntese de voz exige acionamento. Sem áudio automático identificado.  | Não aplicável |
| 1.4.3 | AA | Reprovado | Contraexemplo corrigido na amostra | Aprovado na amostra | Reprovado na auditoria anterior do tema escuro; quatro ocorrências corrigidas e cores medidas nos estados especificados. Aprovado nessa amostra.  | Aprovado na amostra |
| 1.4.4 | AA | Não verificado | Não verificado | Não verificado integralmente | Login: zoom padrão nativo configurado em 2 em perfil temporário do Chrome. Janela 1280, viewport 632, devicePixelRatio 2, scrollWidth 632. Falta percurso protegido completo nesse zoom.  | Não verificado integralmente |
| 1.4.5 | AA | Aprovado na amostra | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Textos da interface são HTML; imagens identificadas são marcas. Escopo do conteúdo fornecido pelo aplicativo.  | Aprovado na amostra |
| 1.4.10 | AA | Reprovado | Correção parcial verificada na amostra | Não verificado integralmente | Cabeçalho e navegação móvel quebram linha; quatro painéis com fonte máxima em 320 px exercitados. Não extrapolar para detalhes longos, mensagens de erro e conteúdo autoral. Falha e repetição em 320 px sem excesso horizontal. | Não verificado integralmente |
| 1.4.11 | AA | Não verificado | Não verificado | Não verificado integralmente | Borda dos controles habilitados e anel de foco medidos no escuro; não verificado integralmente.  | Não verificado integralmente |
| 1.4.12 | AA | Não verificado | Não verificado | Não verificado integralmente | Cinco observações adicionais com espaçamento ampliado nos quatro perfis, sem violações detectadas; inspeção humana de sobreposição pendente. Falha verificada com fonte Muito grande e espaçamento ampliado. | Não verificado integralmente |
| 1.4.13 | AA | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Sem ensaio completo de conteúdos adicionais apresentados por hover ou foco.  | Não verificado integralmente |
| 2.1.1 | A | Não verificado | Não verificado | Não verificado integralmente | Tab, Shift+Tab, Enter, Espaço e Escape exercitados em preferências e escolhas de feedback. Falta completar todas as jornadas exclusivamente por teclado. Enter repetiu a gravação. | Não verificado integralmente |
| 2.1.2 | A | Não verificado | Não verificado | Não verificado integralmente | No diálogo compartilhado, Escape permite saída e volta ao acionador. Verificar todas as combinações de controles desabilitados durante salvamento.  | Não verificado integralmente |
| 2.1.4 | A | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Sem atalhos globais por letra, número ou símbolo identificados.  | Não aplicável |
| 2.2.1 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Validade da sessão e janela de distribuição existem. Verificar aviso, extensão quando aplicável e recuperação de entrada durante expiração.  | Não verificado integralmente |
| 2.2.2 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Sem evidência suficiente sobre duração, repetição e possibilidade de pausar movimento ou atualização em todas as telas.  | Não verificado integralmente |
| 2.3.1 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Nenhum flash observado na amostra; sem medição temporal dos estados completos.  | Não verificado integralmente |
| 2.4.1 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Landmarks main e navegação presentes na amostra. Sem link de salto identificado; verificar bypass com teclado e leitor.  | Não verificado integralmente |
| 2.4.2 | A | Reprovado | Contraexemplo corrigido na amostra | Aprovado na amostra | Página de escolha de distribuição define título por useTituloPagina. Verificado no código; falta inventário dinâmico de todos os títulos.  | Aprovado na amostra |
| 2.4.3 | A | Reprovado | Correção parcial verificada na amostra | Não verificado integralmente | Select permanece disponível na troca de contexto. Fluxos institucionais e diálogo passaram no Chrome. Avançar levou o foco ao título da instrução. | Não verificado integralmente |
| 2.4.4 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Links legados identificam turma e período; falta revisão contextual dos links repetidos de cartões.  | Não verificado integralmente |
| 2.4.5 | AA | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Painel e navegação compartilhada oferecem caminhos alternativos em parte das áreas. Falta separar páginas de processo e destinos avulsos.  | Não verificado integralmente |
| 2.4.6 | AA | Não verificado | Não verificado | Não verificado integralmente | Título da escolha verificado por nível e texto; avaliação mais ampla permanece parcial. Instrução e campo de resposta identificados. | Não verificado integralmente |
| 2.4.7 | AA | Não verificado | Não verificado | Não verificado integralmente | O foco permanece no diálogo ativo segundo o DOM. Inspeção visual dos anéis em todas as superfícies permanece pendente.  | Não verificado integralmente |
| 2.5.1 | A | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Nenhuma operação exige gesto multiponto ou trajetória específica na interface examinada.  | Não aplicável |
| 2.5.2 | A | Reprovado | Contraexemplo corrigido na amostra | Aprovado na amostra | Preferências e matrícula deixaram de fechar por mouseDown no fundo. Botão explícito e Escape disponíveis. Revisão do código nos componentes afetados.  | Aprovado na amostra |
| 2.5.3 | A | Não verificado | Não verificado | Aprovado na amostra | Falha anterior do cabeçalho corrigida: nomes completos no Chrome e zero ocorrências nas 29 comparações. Voz não verificada.  | Aprovado na amostra |
| 2.5.4 | A | Não aplicável | Não aplicável | Não aplicável | Sem intervenção. Nenhuma ação depende de movimento do dispositivo.  | Não aplicável |
| 3.1.1 | A | Aprovado na amostra | Aprovado na amostra | Aprovado na amostra | Sem intervenção. HTML declara pt-BR, confirmado nos documentos renderizados dos quatro perfis.  | Aprovado na amostra |
| 3.1.2 | AA | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Interface amostrada em português; falta revisão das passagens em outros idiomas no conteúdo de atividades.  | Não verificado integralmente |
| 3.2.1 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Tab no login não mudou rota. Falta percorrer todos os controles.  | Não verificado integralmente |
| 3.2.2 | A | Não verificado | Não verificado | Não verificado integralmente | Teste do professor troca instituição com fonte Grande e mantém a configuração. Previsibilidade do novo contexto ainda requer teste com usuário.  | Não verificado integralmente |
| 3.2.3 | AA | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. HeaderSistema compartilhado entre áreas. Falta comparar sequência em todas as larguras e estados.  | Não verificado integralmente |
| 3.2.4 | AA | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Componentes reutilizados para notificações e conta. Falta verificar equivalência dos nomes de ações em cada jornada.  | Não verificado integralmente |
| 3.3.1 | A | Não verificado | Não verificado | Não verificado integralmente | Erro de envio de feedback induzido por HTTP 503; mensagem com role=alert antes da tentativa bem-sucedida. Verificar anúncio falado e demais erros. Falha identificada em texto; negativa de acesso apresentada em alerta. | Não verificado integralmente |
| 3.3.2 | A | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Login e TurmaForm têm rótulos visíveis. Examinar instruções, campos obrigatórios e formato antes do envio em curadoria e distribuição.  | Não verificado integralmente |
| 3.3.3 | AA | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. Há orientação para preencher resposta vazia. Falta exercitar erros corrigíveis de data, matrícula e parecer. Ação de tentar novamente preservou a edição. | Não verificado integralmente |
| 3.3.4 | AA | Não verificado | Não verificado | Não verificado integralmente | Sem intervenção. A conclusão torna a resposta imutável. Verificar se a revisão anterior à confirmação é suficiente, além de remoções e pareceres.  | Não verificado integralmente |
| 4.1.1 | A | Aprovado na amostra | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Na recomendação WCAG 2.1 atual este critério de parsing é considerado satisfeito para conteúdo HTML/XML. Isso não atesta validade geral do DOM.  | Aprovado na amostra |
| 4.1.2 | A | Reprovado | Contraexemplo corrigido na amostra | Aprovado na amostra | Escolhas de sentimento, ajuda e recursos têm aria-pressed, texto e acionamento nativo de botão. Teste da seleção com Espaço e Enter. Falta validação com NVDA.  | Aprovado na amostra |
| 4.1.3 | AA | Reprovado | Correção parcial verificada na amostra | Não verificado integralmente | Erro de envio aparece como alert; confirmação possui status. O caso de falha foi exercitado, mas o momento do anúncio da confirmação ainda depende de teste com leitor. Estado pendente e confirmação distintos; fala efetiva pendente. | Não verificado integralmente |

## Protocolo proposto de avaliação de usabilidade

Preparar conta fictícia com duas distribuições semelhantes e uma atividade com duas instruções. Usar uma pergunta neutra, por exemplo identificar uma forma em um desenho. Oferecer teclado, escolha de tema e tamanho de fonte. O facilitador explica que a interface está em avaliação, que pedir ajuda é permitido e que a sessão pode ser interrompida.

| Tarefa fictícia | Pergunta ou observação |
|---|---|
| Abrir a distribuição indicada e iniciar a primeira instrução | Pedir que a pessoa explique com suas palavras o que fará. Registrar se identifica a instrução e o campo de resposta. |
| Passar à segunda etapa e consultar a anterior | Perguntar qual etapa está em exibição e até onde avançou. Observar se distingue consulta de perda de progresso. |
| Digitar enquanto o ambiente de teste retarda a confirmação | Perguntar quando seria seguro fechar. Registrar se diferencia envio em andamento de gravação confirmada. |
| Simular uma falha e pedir que continue | Observar se localiza a nova tentativa, se precisa redigitar e em que momento reconhece a recuperação. |
| Pausar, abrir outra distribuição e retomar a primeira | Verificar se identifica a distribuição, a etapa e o texto preservado. |
| Concluir e voltar ao painel sem preencher feedback | Perguntar se a atividade acabou, se falta algo obrigatório e quão clara foi a próxima ação. |

**Registro.** Usar código de sessão, tarefa, resultado independente/com ajuda/não concluído, número de intervenções e comentário opcional sobre clareza e esforço (escala de 1 a 5 com extremos explicados). Registrar apenas o comportamento relevante à tarefa. Evitar nomes, diagnósticos, gravações e conteúdo das respostas. Pausas e desistências são registradas separadamente. Antes de qualquer convite, definir autorização institucional, consentimento aplicável, responsáveis pelo acesso, prazo de guarda e descarte.

**Análise.** Apresentar contagens com denominador por tarefa e distribuição das avaliações. Uma interpretação de “salva” durante falha ou a retomada de uma distribuição errada exige revisão antes de ampliar o recurso. Dificuldades recorrentes justificam revisar texto, ordem ou foco e repetir a tarefa. A percepção de esforço é autorrelatada. Amostras pequenas exigem descrição dos casos e limites de generalização.


## Histórico desde a baseline institucional

Commit, mensagem e arquivos da consolidação atual seguem abaixo. Os commits anteriores identificam as etapas técnicas.

```text
573e9c81108c16ad741c07f020562a6d293e5974 fix(aluno): identificar respostas e tornar o feedback perceptivel
66c6410ce439f65487e817c021055f0c529f33b8 fix(acessibilidade): gerenciar foco modal e reflow do cabecalho
bed3c75d792ba1b2ff49a6a990a703ff44034907 fix(privacidade): separar as preferencias por usuario
a4b807ffcebf2aa5f3840ce59a58b96989008a08 test(acessibilidade): validar jornadas e dispositivos compartilhados
8c05ce5f0a1ce609f07da306092bcb275c075a6c docs: registrar diagnostico e resultados da fase tecnica
bbf419296dad7ddf661d1464e72facbffedf9fac test(a11y): integrar axe-core nas jornadas
75842f6bc61fabd9f45a319c8269fffed2707d2d fix(aluno): corrigir contraste e estado da velocidade
2e69f6eebbf7f532b941617e95b91dcabc45ca0a fix(a11y): alinhar nomes e estruturar a selecao institucional
8afff2e8b26bc599fea330c57377099597f38cba test(a11y): verificar estados nomes e espacamento
193738555f0b60bdba3164068f487bfc769658b9 docs: registrar certificacao e comparacao complementar
0c45dfa4719432fc2e974cad94176d428ce339bb docs: registrar certificacao tecnica e plano cognitivo sensorial
6b04817570cc84a583816626f2ca6569dcba8b9c feat(aluno): comunicar progresso, salvamento e retomada por distribuição

client/src/pages/aluno/ExecutarAtividadePage.tsx
client/src/pages/aluno/FeedbackAtividadePage.tsx
c86399d39e5c9827723678c16f88aa338883ac3a test(acessibilidade): validar falha, recuperação e conclusão da atividade

client/tests/atividades.spec.ts
ce4c159f2c2997793c219585f7ec85c756b7130d docs: registrar evidências e protocolo de avaliação do núcleo cognitivo

docs/acessibilidade-cognitiva-sensorial-fase2.md
```

## Inventário preliminar e prioridades

1. **Homologação de acessibilidade.** Percorrer a mesma jornada no Firefox, com fala do NVDA e comandos por voz. Verificar anúncios únicos de falha e confirmação, foco, temas e ampliação. Revisar os itens inconclusivos do axe por elemento.
2. **Validação de compreensão.** Submeter o protocolo à aprovação ética e institucional aplicável. Priorizar revisão dos textos e do fluxo segundo as dificuldades observadas. A avaliação realizada aqui é técnica.
3. **Escopo funcional do TCC.** Conversas e recomendações inteligentes ainda apresentam telas de desenvolvimento. Respostas com anexos dependem de armazenamento, autorização e recuperação de arquivos; a API atual admite somente lista vazia. Decidir quais itens integrar ao TCC antes de estimar a implementação.
4. **Personalização futura.** Modo de concentração, guia de leitura e pré-ajustes sensoriais permanecem propostas que exigem priorização e autorização próprias.
