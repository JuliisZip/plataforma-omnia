# Núcleo de execução e retomada da atividade do aluno

## Referência para recuperação

A branch local feat/accessibility-wcag21-aa partiu de 193738555f0b60bdba3164068f487bfc769658b9 para esta entrega. O commit 0c45dfa4719432fc2e974cad94176d428ce339bb acrescentou exclusivamente a certificação técnica complementar e o planejamento cognitivo e sensorial. As alterações funcionais desta entrega estão no worktree omnia-accessibility.

## O que muda para o aluno

| Situação | Antes | Com a implementação |
|---|---|---|
| Abrir uma distribuição | Abrir a tela podia disparar uma regravação da resposta carregada. | A resposta recebida é a referência para detectar edição. A tela mostra o período da distribuição. |
| Ler uma atividade | A posição da etapa podia sugerir trabalho já realizado na primeira instrução. | A instrução pedagógica é mantida. A porcentagem considera as etapas ultrapassadas segundo o progresso registrado. Em duas etapas, a primeira indica 0%, a segunda 50% e a conclusão confirmada 100%. Revisitar a etapa anterior mantém o avanço registrado. |
| Editar ou recuperar uma falha | O aluno precisava inferir se a gravação havia terminado. | Texto visível em região de status distingue edição pendente, envio, confirmação e falha. A falha recuperável mantém a resposta no campo e oferece uma ação de nova tentativa por teclado. |
| Retomar | Era difícil distinguir a posição salva da instrução em exibição. | A retomada identifica a etapa registrada naquela distribuição e recupera o texto autorizado. Duas distribuições da mesma versão mantêm respostas independentes. |
| Encerrar | O encaminhamento ao feedback podia sugerir uma tarefa obrigatória. | Após a confirmação da conclusão, o aluno vê que o feedback é opcional e pode voltar diretamente às atividades. |

## Implementação e privacidade

- **client/src/pages/aluno/ExecutarAtividadePage.tsx** mantém o atraso de 600 ms do salvamento existente. Os envios desta montagem da página são ordenados. A interface associa a confirmação ao texto e aos anexos enviados. A conclusão aguarda gravações em curso e usa a operação atômica existente. Mudar de etapa leva o foco ao título da instrução.
- **client/src/pages/aluno/FeedbackAtividadePage.tsx** explica a conclusão, oferece o retorno ao painel e respeita a preferência de movimento na rolagem.
- **client/tests/atividades.spec.ts** amplia a jornada com falha recuperável, nova tentativa por teclado, confirmação, retomada e perda de autorização. Respostas HTTP controladas pelo teste permitem observar estados transitórios. O salvamento após a repetição utiliza a API e o PostgreSQL reais do ensaio.
- O texto em edição permanece em memória. Ao receber a negativa de autorização na operação, a tela oculta a aplicação e descarta a edição. A detecção depende de comunicação com o servidor. A fila é local à página e não arbitra edições simultâneas de rascunho em dispositivos distintos. Fechar a aba durante uma falha pode perder a edição ainda não confirmada.
- O contrato da API, o conteúdo docente validado, os controles institucionais, as dependências e as oito migrações existentes foram preservados.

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

## Limites e próxima decisão

A instrumentação cobre Chromium e regras automatizáveis do axe. Leitura real com tecnologia assistiva, compreensão das mensagens, esforço e conforto sensorial dependem de avaliação humana. Nenhum participante foi recrutado. Evidência técnica e usabilidade observada devem ser relatadas separadamente de qualquer hipótese de benefício pedagógico ou clínico.

Após avaliação do núcleo, priorizar personalizações voluntárias e reversíveis segundo dificuldades observadas. Testar protótipos de concentração ou guia de leitura apenas mediante autorização própria.

## Proposta de commits

1. feat(aluno): comunicar progresso, salvamento e retomada por distribuição
2. test(acessibilidade): validar falha, recuperação e conclusão da atividade
3. docs: registrar evidências e protocolo de avaliação do núcleo cognitivo

## Evidências da execução final no worktree

| Verificação | Resultado |
|---|---|
| Unidade e integração PostgreSQL | 19/19 e 31/31. A integração exercitou conclusão concorrente, rollback em falha, isolamento de distribuições e revogação com sessão aberta. |
| Playwright | 10/10. Os cenários adicionais foram incorporados à jornada existente de atividade. O total permanece 60 testes nomeados. |
| Retomada | Após avançar e recarregar a página, a distribuição exibiu a resposta persistida, etapa 2 de 2 e 50%. Na segunda distribuição o campo estava vazio. |
| Persistência | Falha HTTP 503 controlada manteve o texto. Enter acionou a repetição. Enquanto a requisição estava retida, a tela mostrou salvamento em andamento sem mensagem de resposta salva. Após liberação, o PUT retornou 200 e a confirmação apareceu. |
| Acessibilidade e contexto | Foco no título após avançar. Falha recuperável verificada a 320 pixels CSS com fonte Muito grande e espaçamento de texto ampliado, sem rolagem horizontal do documento. A negativa 404 durante edição removeu o campo e apresentou alerta. A suíte anterior verificou mudança de escola, troca de conta e logout entre abas. |
| axe-core | 36 varreduras anteriores e quatro novas, 40 no total. Zero violações automáticas. As quatro novas abrangem falha, envio em curso, resposta confirmada e autorização encerrada no tema claro. Entre os itens inconclusivos do conjunto estão aria-prohibited-attr, color-contrast e label-content-name-mismatch. Exigem inspeção humana nos elementos pertinentes. |
| Compilação e tipos | Frontend aprovado com tsc -b e Vite. Backend aprovado em build e typecheck. |
| Banco | Prisma validate e generate aprovados. Oito migrações existentes e seed fictício executados em PostgreSQL descartável. Catálogo verificado com as quatro diferenças de defaults gerados já documentadas. O contêiner de teste foi encerrado ao final. |
| Lint e dependências | ESLint do frontend com zero erros e três avisos preexistentes de Fast Refresh. npm audit completo e de produção no frontend e no backend retornaram zero vulnerabilidades conhecidas nas quatro execuções. |

A jornada também verificou o feedback opcional, o envio e a persistência no banco. A regressão usa autenticação e dados fictícios. O erro de comunicação e a negativa em edição foram injetados no navegador para testar a apresentação; a revogação efetiva é validada separadamente na integração PostgreSQL. Os resultados são do worktree. A certificação em checkout independente depende da consolidação autorizada.
