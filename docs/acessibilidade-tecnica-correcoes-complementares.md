# Correções complementares de acessibilidade técnica

Revisão local da branch feat/accessibility-wcag21-aa sobre 8c05ce5f0a1ce609f07da306092bcb275c075a6c. Comparação com a [certificação anterior](certificacao-acessibilidade-tecnica-fase1.md). O diagnóstico inicial e a integração do axe-core foram preservados.

## Implementação e evidências

**Execução do aluno.** No tema escuro, a superfície da etapa passou a ser opaca. A legenda e os controles secundários usam os mesmos tokens de superfície, texto e borda. O botão selecionado mantém texto branco e expõe aria-pressed; o anel de foco tem 2 px e afastamento. A regra é limitada ao tema escuro e aos componentes afetados.

| Elemento | Texto/fundo antes | Antes | Texto/fundo depois | Depois |
|---|---|---:|---|---:|
| Lenta, não selecionada | #5b21b6 / #111827 | 1,97:1 | #ddd6fe / #111827 | 12,78:1 |
| Rápida, não selecionada | #5b21b6 / #111827 | 1,97:1 | #ddd6fe / #111827 | 12,78:1 |
| Etapa 2 de 2 | #4f46e5 / #696f7d | 1,24:1 | #ddd6fe / superfície #111827 | 12,78:1 |
| Pausar | #4338ca / #111827 | 2,24:1 | #ddd6fe / #111827 | 12,78:1 |

Com Lenta selecionada, as cores computadas foram #ffffff / #7c3aed (5,70:1); Normal passou ao estilo secundário. A borda #a78bfa sobre #111827 dá 6,52:1. O foco #ddd6fe contrasta 12,78:1 com a superfície. O teste alternou velocidade, foco e hover no tema escuro e examinou Finalizar nos três temas: texto branco sobre #065f46 (7,68:1), hover #064e3b (9,72:1). Controles inativos não foram usados como evidência de aprovação do contraste de controles ativos.

**Cabeçalho.** Os links de painel e conta derivam seus nomes dos próprios textos, com separadores explícitos e um complemento de destino para leitor de tela. Em telas estreitas, o texto compacto visível continua no nome acessível. O nome do painel começa com “Omnia Educação inclusiva”; o da conta começa com as iniciais e inclui o nome exibido. Os controles exclusivamente icônicos conservam seus nomes. O ensaio anterior falhou porque textContent concatenou dois nós (“DPDemo”). A tentativa de corrigir a asserção foi bloqueada quando a revisão automática atingiu o limite de uso. Na retomada, a asserção passou a verificar o nome acessível a partir dos dois nós separadamente. A primeira implementação com aria-label ainda era sinalizada pelo axe; a versão final deixa o navegador compor o nome a partir do conteúdo do link. Não houve teste efetivo de comandos por voz.

**Seleção institucional.** Antes da escolha, há uma única região principal com h1 “Escolha uma instituição” e select rotulado. O outlet escolar só monta após seleção válida. Depois da escolha, o seletor permanece em uma região nomeada e o conteúdo da página assume seu próprio main. O teste multiescola verifica o título inicial, ausência de turmas antes da escolha e a visibilidade exclusiva da turma correspondente em cada escola. As regras de main, h1 e região do axe são boas práticas; não foram convertidas automaticamente em três violações WCAG.

## Escopo de arquivos

Produto: client/src/index.css, client/src/pages/aluno/ExecutarAtividadePage.tsx, client/src/components/shared/HeaderSistema.tsx e client/src/routes/ProtectedRoute.tsx. Verificação: client/tests/{atividades,acessibilidade,auth,instituicoes,turmas}.spec.ts e client/tests/auditarAxe.ts. Integração de desenvolvimento pendente de consolidação: client/package.json e client/package-lock.json. Documentação local: docs/certificacao-acessibilidade-tecnica-fase1.md e este relatório. O backend, as oito migrações, os contratos de autenticação e as regras institucionais permanecem conforme o ponto de recuperação.

## Regressão e comparabilidade

60/60 cenários aprovados: 19 unitários e de contratos, 31 de integração HTTP/PostgreSQL, nove Playwright da regressão e um Playwright multiperfil. As novas asserções foram incluídas nos cenários existentes. O primeiro lote de navegador confirmou o percurso professor–psicólogo–aluno e persistência; o segundo confirmou diálogo, cabeçalho, fonte máxima, troca de conta e reflow. O processo descartável da API foi reiniciado entre lotes para manter o limite de login. Builds e tipos de cliente e servidor aprovados, lint do cliente com zero erros e três avisos preexistentes de Fast Refresh. Prisma validate/generate e catálogo aprovados. Somente as oito migrações existentes foram aplicadas ao banco temporário de ensaio. As quatro auditorias npm retornaram zero vulnerabilidades conhecidas. Git diff --check aprovado. Nenhum commit, push ou merge realizado.

O mesmo axe-core 4.14.1 executou analyze() sem exclusões. As 29 medições anteriores foram pareadas por página, estado, tema e ordem entre repetições da mesma combinação. Antes havia 35 ocorrências em 17 varreduras; agora são zero nas mesmas 29. As sete medições adicionais também terminaram com zero violações detectadas.

| Ensaio | Página | Estado | Tema | Antes | Depois |
|---|---|---|---|---:|---:|
| 1 | /login | login | claro | 0 | 0 |
| 2 | /professor/painel | preferências | claro | 0 | 0 |
| 3 | /professor/painel | painel ampliado | claro | 1 | 0 |
| 4 | /login | login | claro | 0 | 0 |
| 5 | /psicologo/curadoria | preferências | claro | 0 | 0 |
| 6 | /psicologo/curadoria | painel ampliado | claro | 1 | 0 |
| 7 | /login | login | claro | 0 | 0 |
| 8 | /aluno/painel | preferências | claro | 0 | 0 |
| 9 | /aluno/painel | painel ampliado | claro | 1 | 0 |
| 10 | /login | login | claro | 0 | 0 |
| 11 | /administracao | preferências | claro | 0 | 0 |
| 12 | /administracao | painel ampliado | claro | 1 | 0 |
| 13 | /login | login | claro | 0 | 0 |
| 14 | /professor/painel | preferências | claro | 0 | 0 |
| 15 | /professor/painel | painel ampliado | claro | 1 | 0 |
| 16 | /professor/atividades | criar atividade | claro | 0 | 0 |
| 17 | /psicologo/curadoria/:id | revisão | claro | 2 | 0 |
| 18 | /professor/atividades/:id/aplicar | distribuição | claro | 2 | 0 |
| 19 | /aluno/aplicacoes/:id/executar | execução | claro | 2 | 0 |
| 20 | /aluno/aplicacoes/:id/executar | finalização por tema | escuro | 6 | 0 |
| 21 | /aluno/aplicacoes/:id/executar | finalização por tema | daltonico | 2 | 0 |
| 22 | /aluno/aplicacoes/:id/executar | finalização por tema | claro | 2 | 0 |
| 23 | /aluno/aplicacoes/:id/feedback | erro feedback | claro | 2 | 0 |
| 24 | /notificacoes | notificação | claro | 2 | 0 |
| 25 | /aluno/atividades/:id/executar | escolher distribuição | claro | 2 | 0 |
| 26 | /professor/turmas | seletor institucional | claro | 3 | 0 |
| 27 | /professor/turmas | seletor institucional | claro | 3 | 0 |
| 28 | /professor/turmas | turmas | claro | 2 | 0 |
| 29 | /professor/turmas/:id | matrícula | claro | 0 | 0 |

| Página | Ensaio adicional | Tema | Ocorrências |
|---|---|---|---:|
| /aluno/aplicacoes/:id/executar | extra: velocidade em foco e hover | escuro | 0 |
| /aluno/aplicacoes/:id/executar | extra: velocidade selecionada | escuro | 0 |
| /professor/painel | extra: espaçamento ampliado | claro | 0 |
| /psicologo/curadoria | extra: espaçamento ampliado | claro | 0 |
| /aluno/painel | extra: espaçamento ampliado | claro | 0 |
| /administracao | extra: espaçamento ampliado | claro | 0 |
| /professor/painel | extra: espaçamento ampliado | claro | 0 |

## Revisão individual das 35 ocorrências

A coluna Ensaio identifica a página, o tema e o estado na tabela anterior. Repetição indica que a mesma regra e família de causa já apareceram. A gravidade corresponde à classificação original do motor. wcag143 corresponde a 1.4.3; wcag253 a 2.5.3.

| Nº | Ensaio | Regra | Critério | Impacto | Elemento original | Repetição | Causa e tratamento | Nova validação |
|---|---|---|---|---|---|---|---|---|
| 1 | 3 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Não | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 2 | 6 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 3 | 9 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 4 | 12 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 5 | 15 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 6 | 17 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 7 | 17 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 8 | 18 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 9 | 18 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 10 | 19 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 11 | 19 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 12 | 20 | color-contrast | boa prática | serious | `.text-violet-800.border-violet-200.bg-white:nth-child(1)` | Não | Texto de baixo contraste; tokens de texto e superfície no tema escuro. | Sem ocorrência |
| 13 | 20 | color-contrast | boa prática | serious | `.text-violet-800.border-violet-200.bg-white:nth-child(3)` | Sim | Texto de baixo contraste; tokens de texto e superfície no tema escuro. | Sem ocorrência |
| 14 | 20 | color-contrast | boa prática | serious | `.uppercase` | Sim | Texto de baixo contraste; tokens de texto e superfície no tema escuro. | Sem ocorrência |
| 15 | 20 | color-contrast | boa prática | serious | `.border-indigo-200` | Sim | Texto de baixo contraste; tokens de texto e superfície no tema escuro. | Sem ocorrência |
| 16 | 20 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 17 | 20 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 18 | 21 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 19 | 21 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 20 | 22 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 21 | 22 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 22 | 23 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 23 | 23 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 24 | 24 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Ir para o painel do Omnia"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 25 | 24 | label-content-name-mismatch | boa prática | serious | `a[aria-label="Abrir perfil e conta"]` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 26 | 25 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 27 | 25 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 28 | 26 | landmark-one-main | boa prática | moderate | `html` | Não | Tela inicial sem main; landmark principal antes da seleção. | Sem ocorrência |
| 29 | 26 | page-has-heading-one | boa prática | moderate | `html` | Não | Tela inicial sem h1; título da escolha institucional. | Sem ocorrência |
| 30 | 26 | region | boa prática | moderate | `#root` | Não | Seletor fora de landmark; região nomeada. | Sem ocorrência |
| 31 | 27 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 32 | 27 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 33 | 27 | region | boa prática | moderate | `label` | Sim | Seletor fora de landmark; região nomeada. | Sem ocorrência |
| 34 | 28 | label-content-name-mismatch | boa prática | serious | `.shrink-0` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |
| 35 | 28 | label-content-name-mismatch | boa prática | serious | `.gap-2` | Sim | Nome divergente do conteúdo visível; nome derivado dos nós de texto. | Sem ocorrência |

## Matriz dos 50 critérios A e AA

O resultado na última coluna refere-se ao escopo testado. Mantêm-se os limites do diagnóstico para páginas, conteúdos e tecnologias não exercitados.

| Critério | Nível | Inicial | Evidência e limite anteriores | Fase técnica | Resultado complementar |
|---|---|---|---|---|---|
| 1.1.1 | A | Não verificado | Sem intervenção. Logo de login com alt; monograma decorativo dentro de link nomeado. Falta revisão dos ícones e emojis em todos os estados. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.2.1 | A | Não aplicável | Sem intervenção. Nenhum áudio ou vídeo pré-gravado identificado nas jornadas. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.2.2 | A | Não aplicável | Sem intervenção. Sem vídeo pré-gravado com áudio. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.2.3 | A | Não aplicável | Sem intervenção. Sem mídia sincronizada pré-gravada. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.2.4 | AA | Não aplicável | Sem intervenção. Sem transmissão ao vivo identificada. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.2.5 | AA | Não aplicável | Sem intervenção. Sem vídeo pré-gravado que exija audiodescrição. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.3.1 | A | Reprovado | Execução e feedback. Títulos identificam os textareas e os grupos; instrução e erros têm IDs associados. Teste localiza a resposta e o comentário por nome. Revisar outros formulários. | Contraexemplo corrigido na amostra | Seleção inicial agora tem main, h1 e controle rotulado. Sem alertas estruturais; falta leitura assistida. |
| 1.3.2 | A | Não verificado | Sem intervenção. A sequência de seções do feedback acompanha a numeração; falta verificar a ordem de leitura nos cartões, menus e erros. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.3.3 | A | Não verificado | Sem intervenção. Os passos do aluno usam instruções textuais. Conteúdo pedagógico produzido pelos professores exige avaliação própria. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.3.4 | AA | Aprovado na amostra | Sem intervenção. Sem bloqueio de orientação no código; a aplicação foi operada em viewports retrato e paisagem. | Aprovado na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.3.5 | AA | Aprovado na amostra | Sem intervenção. Login identifica usuário e senha com autocomplete=username e current-password. Escopo dos campos pessoais auditados. | Aprovado na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.4.1 | A | Reprovado | Feedback. Marca de seleção textual além da cor para sentimento/ajuda; os estados também são expostos via aria-pressed. Verificado por revisão e interação no navegador. | Contraexemplo corrigido na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.4.2 | A | Não aplicável | Sem intervenção. A síntese de voz exige acionamento. Sem áudio automático identificado. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.4.3 | AA | Reprovado | Botão Finalizar. Branco sobre #065f46 (7,68:1), hover #064e3b (9,72:1). Estilos computados nos três temas; estado desabilitado temporário é isento do mínimo. Medição não cobre toda a paleta. | Contraexemplo corrigido na amostra | Reprovado na auditoria anterior do tema escuro; quatro ocorrências corrigidas e cores medidas nos estados especificados. Aprovado nessa amostra. |
| 1.4.4 | AA | Não verificado | Login: zoom padrão nativo configurado em 2 em perfil temporário do Chrome. Janela 1280, viewport 632, devicePixelRatio 2, scrollWidth 632. Falta percurso protegido completo nesse zoom. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.4.5 | AA | Aprovado na amostra | Sem intervenção. Textos da interface são HTML; imagens identificadas são marcas. Escopo do conteúdo fornecido pelo aplicativo. | Aprovado na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.4.10 | AA | Reprovado | Cabeçalho e navegação móvel quebram linha; quatro painéis com fonte máxima em 320 px exercitados. Não extrapolar para detalhes longos, mensagens de erro e conteúdo autoral. | Correção parcial verificada na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 1.4.11 | AA | Não verificado | Sem intervenção. Anel de foco do e-mail identificado. Falta medir bordas e todos os estados ativos e selecionados sobre os respectivos fundos. | Não verificado | Borda dos controles habilitados e anel de foco medidos no escuro; não verificado integralmente. |
| 1.4.12 | AA | Não verificado | Teste dos quatro painéis aplica entrelinha 1,5, letras 0,12 em, palavras 0,16 em e margem de parágrafo 2 em. A largura total é verificada; falta inspeção visual de colisões internas. | Não verificado | Cinco observações adicionais com espaçamento ampliado nos quatro perfis, sem violações detectadas; inspeção humana de sobreposição pendente. |
| 1.4.13 | AA | Não verificado | Sem intervenção. Sem ensaio completo de conteúdos adicionais apresentados por hover ou foco. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.1.1 | A | Não verificado | Tab, Shift+Tab, Enter, Espaço e Escape exercitados em preferências e escolhas de feedback. Falta completar todas as jornadas exclusivamente por teclado. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.1.2 | A | Não verificado | No diálogo compartilhado, Escape permite saída e volta ao acionador. Verificar todas as combinações de controles desabilitados durante salvamento. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.1.4 | A | Não aplicável | Sem intervenção. Sem atalhos globais por letra, número ou símbolo identificados. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.2.1 | A | Não verificado | Sem intervenção. Validade da sessão e janela de distribuição existem. Verificar aviso, extensão quando aplicável e recuperação de entrada durante expiração. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.2.2 | A | Não verificado | Sem intervenção. Sem evidência suficiente sobre duração, repetição e possibilidade de pausar movimento ou atualização em todas as telas. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.3.1 | A | Não verificado | Sem intervenção. Nenhum flash observado na amostra; sem medição temporal dos estados completos. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.4.1 | A | Não verificado | Sem intervenção. Landmarks main e navegação presentes na amostra. Sem link de salto identificado; verificar bypass com teclado e leitor. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.4.2 | A | Reprovado | Página de escolha de distribuição define título por useTituloPagina. Verificado no código; falta inventário dinâmico de todos os títulos. | Contraexemplo corrigido na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.4.3 | A | Reprovado | Diálogo HTML modal, primeiro foco nativo, ciclo de Tab e restauração. Verificação nos quatro perfis. Criação e matrícula reutilizam o componente; nem todos os caminhos de fechamento foram testados nesses dois diálogos. | Correção parcial verificada na amostra | Select permanece disponível na troca de contexto. Fluxos institucionais e diálogo passaram no Chrome. |
| 2.4.4 | A | Não verificado | Sem intervenção. Links legados identificam turma e período; falta revisão contextual dos links repetidos de cartões. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.4.5 | AA | Não verificado | Sem intervenção. Painel e navegação compartilhada oferecem caminhos alternativos em parte das áreas. Falta separar páginas de processo e destinos avulsos. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.4.6 | AA | Não verificado | Sem intervenção. Login e painéis têm títulos descritivos; falta conferir todos os títulos de formulário e nomes repetidos nos cartões. | Não verificado | Título da escolha verificado por nível e texto; avaliação mais ampla permanece parcial. |
| 2.4.7 | AA | Não verificado | O foco permanece no diálogo ativo segundo o DOM. Inspeção visual dos anéis em todas as superfícies permanece pendente. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.5.1 | A | Não aplicável | Sem intervenção. Nenhuma operação exige gesto multiponto ou trajetória específica na interface examinada. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.5.2 | A | Reprovado | Preferências e matrícula deixaram de fechar por mouseDown no fundo. Botão explícito e Escape disponíveis. Revisão do código nos componentes afetados. | Contraexemplo corrigido na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 2.5.3 | A | Não verificado | Sem intervenção. Entrar conserva o texto no nome. Falta comparar rótulo visível e nome acessível de todos os comandos. | Não verificado | Falha anterior do cabeçalho corrigida: nomes completos no Chrome e zero ocorrências nas 29 comparações. Voz não verificada. |
| 2.5.4 | A | Não aplicável | Sem intervenção. Nenhuma ação depende de movimento do dispositivo. | Não aplicável | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.1.1 | A | Aprovado na amostra | Sem intervenção. HTML declara pt-BR, confirmado nos documentos renderizados dos quatro perfis. | Aprovado na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.1.2 | AA | Não verificado | Sem intervenção. Interface amostrada em português; falta revisão das passagens em outros idiomas no conteúdo de atividades. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.2.1 | A | Não verificado | Sem intervenção. Tab no login não mudou rota. Falta percorrer todos os controles. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.2.2 | A | Não verificado | Teste do professor troca instituição com fonte Grande e mantém a configuração. Previsibilidade do novo contexto ainda requer teste com usuário. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.2.3 | AA | Não verificado | Sem intervenção. HeaderSistema compartilhado entre áreas. Falta comparar sequência em todas as larguras e estados. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.2.4 | AA | Não verificado | Sem intervenção. Componentes reutilizados para notificações e conta. Falta verificar equivalência dos nomes de ações em cada jornada. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.3.1 | A | Não verificado | Erro de envio de feedback induzido por HTTP 503; mensagem com role=alert antes da tentativa bem-sucedida. Verificar anúncio falado e demais erros. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.3.2 | A | Não verificado | Sem intervenção. Login e TurmaForm têm rótulos visíveis. Examinar instruções, campos obrigatórios e formato antes do envio em curadoria e distribuição. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.3.3 | AA | Não verificado | Sem intervenção. Há orientação para preencher resposta vazia. Falta exercitar erros corrigíveis de data, matrícula e parecer. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 3.3.4 | AA | Não verificado | Sem intervenção. A conclusão torna a resposta imutável. Verificar se a revisão anterior à confirmação é suficiente, além de remoções e pareceres. | Não verificado | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 4.1.1 | A | Aprovado na amostra | Sem intervenção. Na recomendação WCAG 2.1 atual este critério de parsing é considerado satisfeito para conteúdo HTML/XML. Isso não atesta validade geral do DOM. | Aprovado na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 4.1.2 | A | Reprovado | Escolhas de sentimento, ajuda e recursos têm aria-pressed, texto e acionamento nativo de botão. Teste da seleção com Espaço e Enter. Falta validação com NVDA. | Contraexemplo corrigido na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |
| 4.1.3 | AA | Reprovado | Erro de envio aparece como alert; confirmação possui status. O caso de falha foi exercitado, mas o momento do anúncio da confirmação ainda depende de teste com leitor. | Correção parcial verificada na amostra | Sem mudança de classificação. Mantém-se a evidência e a limitação descritas. |

## Homologação e consolidação proposta

Firefox e NVDA continuam sem execução efetiva após o bloqueio anterior da revisão automática. Para homologação, em máquina autorizada instalar o Firefox oficial gerenciado pela versão do Playwright do lockfile e repetir os dois lotes com browserName firefox sem channel chrome. Instalar o NVDA pela distribuição oficial, usar dados fictícios e registrar, por ação, o texto efetivamente falado: links de painel e conta nos quatro perfis, escolha de escola, diálogo, estado pressionado, erro e conclusão. Testar separadamente reconhecimento de voz pelos nomes visíveis. Registrar versão, tema, zoom e divergências. A ausência de violações automatizadas não resolve critérios que exigem avaliação humana.

Proposta local: (1) test(a11y): integrar axe-core e registrar varreduras por jornada, incluindo manifestos e lockfile; (2) fix(aluno): corrigir contraste e identificação do estado de velocidade; (3) fix(a11y): alinhar nomes do cabeçalho e estruturar a escolha institucional; (4) test(a11y): verificar estados, nomes e espaçamento nos quatro perfis; (5) docs: registrar certificação e comparação complementar. Separar os trechos de testes conforme a responsabilidade. A consolidação e a etapa cognitiva e sensorial aguardam autorização.
