# Certificação independente das correções complementares

**Ponto de recuperação** `193738555f0b60bdba3164068f487bfc769658b9` na branch local `feat/accessibility-wcag21-aa`. Revisão anterior `8c05ce5f0a1ce609f07da306092bcb275c075a6c`. Baseline institucional `d0b587496f2a42150181b9529bd71cf0557affeb`.

## Consolidação

Autoria: felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>.

```text
bbf419296dad7ddf661d1464e72facbffedf9fac test(a11y): integrar axe-core nas jornadas
75842f6bc61fabd9f45a319c8269fffed2707d2d fix(aluno): corrigir contraste e estado da velocidade
2e69f6eebbf7f532b941617e95b91dcabc45ca0a fix(a11y): alinhar nomes e estruturar a selecao institucional
8afff2e8b26bc599fea330c57377099597f38cba test(a11y): verificar estados nomes e espacamento
193738555f0b60bdba3164068f487bfc769658b9 docs: registrar certificacao e comparacao complementar
```

A revisão cobriu os arquivos modificados e novos, o índice de cada commit e os padrões de credenciais. Os dados de teste são fictícios. O backend não apresenta diferenças em relação à baseline institucional. As oito migrações e os contratos de API, autorização e revogação foram preservados. No lockfile do frontend, o diff desde a recuperação anterior acrescentou 27 linhas e não removeu nenhuma. Foram fixados @axe-core/playwright 4.14.1 e sua dependência axe-core 4.14.1, com reaproveitamento do Playwright existente. O helper chama analyze() sem desabilitar regras ou excluir elementos. git diff --check e git fsck passaram.

## Ensaio

Clone independente local, sem hardlinks, do commit final. Instalação dos dois lockfiles com npm ci, Windows, Chrome headless e PostgreSQL 17 em contêiner descartável. Aplicação do histórico existente em banco vazio com seed fictício. API e interface em portas isoladas; dois processos sucessivos de API preservaram os limites de login dos lotes Playwright. O banco principal não participou.

| Verificação | Resultado |
|---|---|
| Builds e tipos | TypeScript e Vite no frontend; build e typecheck com testes no backend |
| Lint frontend | Zero erros, três avisos anteriores de Fast Refresh nos contextos |
| Prisma e catálogo | Validação, geração e oito migrações existentes. Ensaio de integridade e diferenças conhecidas das quatro colunas geradas verificados sem executar sugestões de alteração |
| npm audit | Zero vulnerabilidades conhecidas nas quatro consultas, completas e de produção do frontend e backend |
| Regressão | 19 unitários/contratos, 31 HTTP/PostgreSQL, nove Playwright do primeiro lote e um teste multiperfil do segundo. Total de 60 aprovados |
| Axe-core | 29 varreduras comparáveis e sete adicionais. Zero regras com violação detectada e zero ocorrências de elementos nos dois conjuntos |

O fluxo professor–psicólogo–aluno confirmou persistência e independência das distribuições. Os testes abriram o diálogo por teclado nos quatro perfis, verificaram ciclo e retorno do foco, selecionaram opções de fonte, alternaram conta e escola e verificaram reflow a 320 px com a maior fonte e espaçamento ampliado. As cores de foco e hover da ação Finalizar foram verificadas nos três temas. Em tema escuro, a medição anterior de 1,24:1 a 2,24:1 nos quatro elementos corrigidos passou a 12,78:1. Caracterização de seletores, cores e 35 ocorrências originais no [relatório comparativo](acessibilidade-tecnica-correcoes-complementares.md).

| Página | Estado | Tema | Achados |
|---|---|---|---|
| /professor/atividades | criar atividade | claro | 0 |
| /psicologo/curadoria/:id | revisão | claro | 0 |
| /professor/atividades/:id/aplicar | distribuição | claro | 0 |
| /aluno/aplicacoes/:id/executar | execução | claro | 0 |
| /aluno/aplicacoes/:id/executar | finalização por tema | escuro | 0 |
| /aluno/aplicacoes/:id/executar | extra: velocidade em foco e hover | escuro | 0 |
| /aluno/aplicacoes/:id/executar | extra: velocidade selecionada | escuro | 0 |
| /aluno/aplicacoes/:id/executar | finalização por tema | daltonico | 0 |
| /aluno/aplicacoes/:id/executar | finalização por tema | claro | 0 |
| /aluno/aplicacoes/:id/feedback | erro feedback | claro | 0 |
| /notificacoes | notificação | claro | 0 |
| /aluno/atividades/:id/executar | escolher distribuição | claro | 0 |
| /professor/turmas | seletor institucional | claro | 0 |
| /professor/turmas | seletor institucional | claro | 0 |
| /professor/turmas | turmas | claro | 0 |
| /professor/turmas/:id | matrícula | claro | 0 |
| /login | login | claro | 0 |
| /professor/painel | preferências | claro | 0 |
| /professor/painel | painel ampliado | claro | 0 |
| /professor/painel | extra: espaçamento ampliado | claro | 0 |
| /login | login | claro | 0 |
| /psicologo/curadoria | preferências | claro | 0 |
| /psicologo/curadoria | painel ampliado | claro | 0 |
| /psicologo/curadoria | extra: espaçamento ampliado | claro | 0 |
| /login | login | claro | 0 |
| /aluno/painel | preferências | claro | 0 |
| /aluno/painel | painel ampliado | claro | 0 |
| /aluno/painel | extra: espaçamento ampliado | claro | 0 |
| /login | login | claro | 0 |
| /administracao | preferências | claro | 0 |
| /administracao | painel ampliado | claro | 0 |
| /administracao | extra: espaçamento ampliado | claro | 0 |
| /login | login | claro | 0 |
| /professor/painel | preferências | claro | 0 |
| /professor/painel | painel ampliado | claro | 0 |
| /professor/painel | extra: espaçamento ampliado | claro | 0 |

## Matriz WCAG 2.1 A e AA

No diagnóstico inicial havia cinco aprovações na amostra, nove reprovações, nove critérios não aplicáveis e 27 sem verificação integral. A classificação consolidada usa a amostra auditada como unidade: **12 aprovados na amostra, zero reprovados com contraexemplo aberto, nove não aplicáveis e 29 não verificados integralmente**. Uma falha pontual corrigida pode continuar na última categoria quando a evidência restante é parcial. Aprovação global requer páginas e processos completos. [WCAG 2.1](https://www.w3.org/TR/WCAG21/)

| Critério | Nível | Diagnóstico | Certificação | Evidência e limite |
|---|---|---|---|---|
| 1.1.1 | A | Não verificado | Não verificado integralmente | Sem intervenção. Logo de login com alt; monograma decorativo dentro de link nomeado. Falta revisão dos ícones e emojis em todos os estados. |
| 1.2.1 | A | Não aplicável | Não aplicável | Sem intervenção. Nenhum áudio ou vídeo pré-gravado identificado nas jornadas. |
| 1.2.2 | A | Não aplicável | Não aplicável | Sem intervenção. Sem vídeo pré-gravado com áudio. |
| 1.2.3 | A | Não aplicável | Não aplicável | Sem intervenção. Sem mídia sincronizada pré-gravada. |
| 1.2.4 | AA | Não aplicável | Não aplicável | Sem intervenção. Sem transmissão ao vivo identificada. |
| 1.2.5 | AA | Não aplicável | Não aplicável | Sem intervenção. Sem vídeo pré-gravado que exija audiodescrição. |
| 1.3.1 | A | Reprovado | Aprovado na amostra | Seleção inicial agora tem main, h1 e controle rotulado. Sem alertas estruturais; falta leitura assistida. |
| 1.3.2 | A | Não verificado | Não verificado integralmente | Sem intervenção. A sequência de seções do feedback acompanha a numeração; falta verificar a ordem de leitura nos cartões, menus e erros. |
| 1.3.3 | A | Não verificado | Não verificado integralmente | Sem intervenção. Os passos do aluno usam instruções textuais. Conteúdo pedagógico produzido pelos professores exige avaliação própria. |
| 1.3.4 | AA | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Sem bloqueio de orientação no código; a aplicação foi operada em viewports retrato e paisagem. |
| 1.3.5 | AA | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Login identifica usuário e senha com autocomplete=username e current-password. Escopo dos campos pessoais auditados. |
| 1.4.1 | A | Reprovado | Aprovado na amostra | Feedback. Marca de seleção textual além da cor para sentimento/ajuda; os estados também são expostos via aria-pressed. Verificado por revisão e interação no navegador. |
| 1.4.2 | A | Não aplicável | Não aplicável | Sem intervenção. A síntese de voz exige acionamento. Sem áudio automático identificado. |
| 1.4.3 | AA | Reprovado | Aprovado na amostra | Reprovado na auditoria anterior do tema escuro; quatro ocorrências corrigidas e cores medidas nos estados especificados. Aprovado nessa amostra. |
| 1.4.4 | AA | Não verificado | Não verificado integralmente | Login: zoom padrão nativo configurado em 2 em perfil temporário do Chrome. Janela 1280, viewport 632, devicePixelRatio 2, scrollWidth 632. Falta percurso protegido completo nesse zoom. |
| 1.4.5 | AA | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Textos da interface são HTML; imagens identificadas são marcas. Escopo do conteúdo fornecido pelo aplicativo. |
| 1.4.10 | AA | Reprovado | Não verificado integralmente | Cabeçalho e navegação móvel quebram linha; quatro painéis com fonte máxima em 320 px exercitados. Não extrapolar para detalhes longos, mensagens de erro e conteúdo autoral. |
| 1.4.11 | AA | Não verificado | Não verificado integralmente | Borda dos controles habilitados e anel de foco medidos no escuro; não verificado integralmente. |
| 1.4.12 | AA | Não verificado | Não verificado integralmente | Cinco observações adicionais com espaçamento ampliado nos quatro perfis, sem violações detectadas; inspeção humana de sobreposição pendente. |
| 1.4.13 | AA | Não verificado | Não verificado integralmente | Sem intervenção. Sem ensaio completo de conteúdos adicionais apresentados por hover ou foco. |
| 2.1.1 | A | Não verificado | Não verificado integralmente | Tab, Shift+Tab, Enter, Espaço e Escape exercitados em preferências e escolhas de feedback. Falta completar todas as jornadas exclusivamente por teclado. |
| 2.1.2 | A | Não verificado | Não verificado integralmente | No diálogo compartilhado, Escape permite saída e volta ao acionador. Verificar todas as combinações de controles desabilitados durante salvamento. |
| 2.1.4 | A | Não aplicável | Não aplicável | Sem intervenção. Sem atalhos globais por letra, número ou símbolo identificados. |
| 2.2.1 | A | Não verificado | Não verificado integralmente | Sem intervenção. Validade da sessão e janela de distribuição existem. Verificar aviso, extensão quando aplicável e recuperação de entrada durante expiração. |
| 2.2.2 | A | Não verificado | Não verificado integralmente | Sem intervenção. Sem evidência suficiente sobre duração, repetição e possibilidade de pausar movimento ou atualização em todas as telas. |
| 2.3.1 | A | Não verificado | Não verificado integralmente | Sem intervenção. Nenhum flash observado na amostra; sem medição temporal dos estados completos. |
| 2.4.1 | A | Não verificado | Não verificado integralmente | Sem intervenção. Landmarks main e navegação presentes na amostra. Sem link de salto identificado; verificar bypass com teclado e leitor. |
| 2.4.2 | A | Reprovado | Aprovado na amostra | Página de escolha de distribuição define título por useTituloPagina. Verificado no código; falta inventário dinâmico de todos os títulos. |
| 2.4.3 | A | Reprovado | Não verificado integralmente | Select permanece disponível na troca de contexto. Fluxos institucionais e diálogo passaram no Chrome. |
| 2.4.4 | A | Não verificado | Não verificado integralmente | Sem intervenção. Links legados identificam turma e período; falta revisão contextual dos links repetidos de cartões. |
| 2.4.5 | AA | Não verificado | Não verificado integralmente | Sem intervenção. Painel e navegação compartilhada oferecem caminhos alternativos em parte das áreas. Falta separar páginas de processo e destinos avulsos. |
| 2.4.6 | AA | Não verificado | Não verificado integralmente | Título da escolha verificado por nível e texto; avaliação mais ampla permanece parcial. |
| 2.4.7 | AA | Não verificado | Não verificado integralmente | O foco permanece no diálogo ativo segundo o DOM. Inspeção visual dos anéis em todas as superfícies permanece pendente. |
| 2.5.1 | A | Não aplicável | Não aplicável | Sem intervenção. Nenhuma operação exige gesto multiponto ou trajetória específica na interface examinada. |
| 2.5.2 | A | Reprovado | Aprovado na amostra | Preferências e matrícula deixaram de fechar por mouseDown no fundo. Botão explícito e Escape disponíveis. Revisão do código nos componentes afetados. |
| 2.5.3 | A | Não verificado | Aprovado na amostra | Falha anterior do cabeçalho corrigida: nomes completos no Chrome e zero ocorrências nas 29 comparações. Voz não verificada. |
| 2.5.4 | A | Não aplicável | Não aplicável | Sem intervenção. Nenhuma ação depende de movimento do dispositivo. |
| 3.1.1 | A | Aprovado na amostra | Aprovado na amostra | Sem intervenção. HTML declara pt-BR, confirmado nos documentos renderizados dos quatro perfis. |
| 3.1.2 | AA | Não verificado | Não verificado integralmente | Sem intervenção. Interface amostrada em português; falta revisão das passagens em outros idiomas no conteúdo de atividades. |
| 3.2.1 | A | Não verificado | Não verificado integralmente | Sem intervenção. Tab no login não mudou rota. Falta percorrer todos os controles. |
| 3.2.2 | A | Não verificado | Não verificado integralmente | Teste do professor troca instituição com fonte Grande e mantém a configuração. Previsibilidade do novo contexto ainda requer teste com usuário. |
| 3.2.3 | AA | Não verificado | Não verificado integralmente | Sem intervenção. HeaderSistema compartilhado entre áreas. Falta comparar sequência em todas as larguras e estados. |
| 3.2.4 | AA | Não verificado | Não verificado integralmente | Sem intervenção. Componentes reutilizados para notificações e conta. Falta verificar equivalência dos nomes de ações em cada jornada. |
| 3.3.1 | A | Não verificado | Não verificado integralmente | Erro de envio de feedback induzido por HTTP 503; mensagem com role=alert antes da tentativa bem-sucedida. Verificar anúncio falado e demais erros. |
| 3.3.2 | A | Não verificado | Não verificado integralmente | Sem intervenção. Login e TurmaForm têm rótulos visíveis. Examinar instruções, campos obrigatórios e formato antes do envio em curadoria e distribuição. |
| 3.3.3 | AA | Não verificado | Não verificado integralmente | Sem intervenção. Há orientação para preencher resposta vazia. Falta exercitar erros corrigíveis de data, matrícula e parecer. |
| 3.3.4 | AA | Não verificado | Não verificado integralmente | Sem intervenção. A conclusão torna a resposta imutável. Verificar se a revisão anterior à confirmação é suficiente, além de remoções e pareceres. |
| 4.1.1 | A | Aprovado na amostra | Aprovado na amostra | Sem intervenção. Na recomendação WCAG 2.1 atual este critério de parsing é considerado satisfeito para conteúdo HTML/XML. Isso não atesta validade geral do DOM. |
| 4.1.2 | A | Reprovado | Aprovado na amostra | Escolhas de sentimento, ajuda e recursos têm aria-pressed, texto e acionamento nativo de botão. Teste da seleção com Espaço e Enter. Falta validação com NVDA. |
| 4.1.3 | AA | Reprovado | Não verificado integralmente | Erro de envio aparece como alert; confirmação possui status. O caso de falha foi exercitado, mas o momento do anúncio da confirmação ainda depende de teste com leitor. |

## Limites

Firefox, saída falada do NVDA e comando por voz continuam sem homologação efetiva. A revisão automática anterior bloqueou as instalações e esta execução preservou o ambiente. Testes semânticos de nomes e estados no Chrome não avaliam reconhecimento de voz ou fala. Antes de implantação, percorrer os mesmos fluxos com Firefox e NVDA em máquina autorizada e registrar ações, fala e foco, inclusive após mudanças de contexto. Dados locais de preferências continuam inspecionáveis pelo operador do dispositivo. Não se declara conformidade integral WCAG nem se generalizam os resultados para conteúdo pedagógico futuro.
