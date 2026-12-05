# Certificação técnica independente · acessibilidade do Omnia

## Objeto e rastreabilidade

A regressão independente usou clone local sem compartilhamento de objetos Git, na revisão **8c05ce5f0a1ce609f07da306092bcb275c075a6c** da branch feat/accessibility-wcag21-aa. O complemento de auditoria no worktree exercitou o mesmo produto compilado pelo clone. Os scripts de medição, a dependência de desenvolvimento e este relatório são alterações locais posteriores ao ponto de recuperação. Autoria dos cinco commits: felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>.

| Commit completo | Conteúdo |
|---|---|
| 573e9c81108c16ad741c07f020562a6d293e5974 | Campos, seleção e feedback na jornada do aluno |
| 66c6410ce439f65487e817c021055f0c529f33b8 | Diálogos, foco e reflow do cabeçalho |
| bed3c75d792ba1b2ff49a6a990a703ff44034907 | Preferências de apresentação por usuário |
| a4b807ffcebf2aa5f3840ce59a58b96989008a08 | Testes de jornadas e dispositivos compartilhados |
| 8c05ce5f0a1ce609f07da306092bcb275c075a6c | Diagnóstico e resultados da fase técnica |

Git fsck aprovado no repositório e clone; diff --check aprovado. Revisão pré-commit dos caminhos e busca por padrões sensíveis sem identificação de credenciais operacionais ou dados reais. Foram mantidas as classes de apresentação, temas e componentes do produto com ajustes localizados de contraste, foco e quebra de linha. A comparação com d0b5874 não contém mudanças em server. O banco principal, controles de autenticação, isolamento e oito migrações ficaram fora das alterações. Os ensaios usaram dados fictícios e PostgreSQL descartável.

## Ambiente, ferramentas e reprodução

O clone recebeu npm ci em client e server pelos lockfiles da recuperação. Nele foram executados build e tipos nos dois projetos, lint do frontend, Prisma validate/generate, deploy das oito migrações existentes e seed na base descartável. As quatro auditorias npm retornaram zero vulnerabilidades conhecidas. O lint terminou com zero erros e três avisos anteriores de Fast Refresh.

Para a auditoria adicional foi verificada a origem Deque (axe-core-npm). @axe-core/playwright 4.14.1 exige Node >=22.12 e playwright-core >=1. A instalação no cliente introduziu somente essa dependência de desenvolvimento e axe-core 4.14.1. Foi reutilizado playwright-core 1.64.1. As auditorias completa e de produção do cliente também foram repetidas sobre o novo lockfile com zero vulnerabilidades conhecidas.

A opção OMNIA_AXE_JSONL aponta para um arquivo novo e privado de evidências. Os testes em client/tests usam auditarAxe.ts para executar analyze() sem filtros ou exclusões, nos pontos de interação selecionados. O teste funcional pode passar com achados do axe; a conclusão de acessibilidade exige ler o registro de violações e de regras inconclusivas. Executar as jornadas com serviços de teste isolados, um worker, sem screenshots de dados reais. Manter processos de API distintos entre os nove testes de navegador da regressão, o teste de acessibilidade e o lote de medições, para respeitar o limitador de login.

**Limitações de ambiente.** A revisão automática recusou a instalação do Firefox gerenciado via Playwright, citando alteração de ambiente e autorização insuficiente. O NVDA não estava instalado nos locais consultados. O catálogo winget identificou a distribuição NV Access 2026.3 e o instalador da organização oficial; a revisão automática também recusou sua instalação. Não houve contorno. Firefox e a saída falada do NVDA ficaram não verificados. Títulos, landmarks, associação de campos, seleção, erro, abertura de janela, ordem de leitura, conclusão e anúncios dinâmicos ainda precisam de observação auditiva real.

## Privacidade

O contexto aceita somente tema, tamanho da fonte, voz e velocidade, com validação dos valores. A chave usa o identificador opaco da conta ou o escopo público; dispensa nome e e-mail e independe de instituição. O UUID persistente ainda permite correlação no dispositivo. Não há nome, e-mail, diagnóstico, resposta ou material pedagógico no valor dessas preferências. O teste cobre alternância de conta e escola, logout e abas. Outra pessoa com acesso local ao perfil do navegador pode inspecionar ou apagar essas entradas. O armazenamento local não concede autorização. Como alternativa futura, considerar persistência opcional no backend com acesso exclusivo à própria conta, retenção e exclusão definidas, ou modo temporário sem retenção para dispositivos compartilhados. Nenhuma dessas alternativas foi implementada.

## Resultados independentes

**60/60 testes da recuperação**: 19 unitários e de contratos, 31 HTTP/PostgreSQL e dez Playwright no Chrome (nove anteriores em 38,1 s e um multiperfil em 9,4 s). Depois, quatro jornadas instrumentadas passaram em 51,5 s, incluindo professor–psicólogo–aluno com persistência, matrícula, seleção de escola, preferências e troca de conta. O complemento executou **29 varreduras**, com pelo menos um achado em 17 e 35 ocorrências de elementos, contando repetições entre estados. Houve cinco regras distintas. Administração institucional oferece painel em construção e caixa pessoal; não existem telas de gestão para testar além da interface implementada.

Zoom nativo de 200% em perfil Chrome temporário: aluno/painel, professor/painel, psicologo/curadoria e administracao abriram preferências, fecharam com Escape e encerraram a sessão. Nos quatro, DPR 2, janela de 1280 e viewport e documento de 632 px CSS. Separadamente o teste multiperfil cobriu 320 px, fonte Muito grande, espaçamento ampliado e retorno de foco. O fluxo completo passou no Chrome; a sequência integral não foi repetida sob zoom 200%.

## Resultados axe por estado

| Página | Estado | Tema | Regras detectadas |
|---|---|---|---|
| /login | login | claro | Nenhuma detectada |
| /professor/painel | preferências | claro | Nenhuma detectada |
| /professor/painel | painel ampliado | claro | label-content-name-mismatch |
| /login | login | claro | Nenhuma detectada |
| /psicologo/curadoria | preferências | claro | Nenhuma detectada |
| /psicologo/curadoria | painel ampliado | claro | label-content-name-mismatch |
| /login | login | claro | Nenhuma detectada |
| /aluno/painel | preferências | claro | Nenhuma detectada |
| /aluno/painel | painel ampliado | claro | label-content-name-mismatch |
| /login | login | claro | Nenhuma detectada |
| /administracao | preferências | claro | Nenhuma detectada |
| /administracao | painel ampliado | claro | label-content-name-mismatch |
| /login | login | claro | Nenhuma detectada |
| /professor/painel | preferências | claro | Nenhuma detectada |
| /professor/painel | painel ampliado | claro | label-content-name-mismatch |
| /professor/atividades | criar atividade | claro | Nenhuma detectada |
| /psicologo/curadoria/:id | revisão | claro | label-content-name-mismatch |
| /professor/atividades/:id/aplicar | distribuição | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | execução | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | finalização por tema | escuro | color-contrast, label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | finalização por tema | daltonico | label-content-name-mismatch |
| /aluno/aplicacoes/:id/executar | finalização por tema | claro | label-content-name-mismatch |
| /aluno/aplicacoes/:id/feedback | erro feedback | claro | label-content-name-mismatch |
| /notificacoes | notificação | claro | label-content-name-mismatch |
| /aluno/atividades/:id/executar | escolher distribuição | claro | label-content-name-mismatch |
| /professor/turmas | seletor institucional | claro | landmark-one-main, page-has-heading-one, region |
| /professor/turmas | seletor institucional | claro | label-content-name-mismatch, region |
| /professor/turmas | turmas | claro | label-content-name-mismatch |
| /professor/turmas/:id | matrícula | claro | Nenhuma detectada |

### Elementos e evidências

Ocorrências idênticas na mesma página, tema e estado foram agrupadas abaixo. A gravidade segue o axe. Regras de boas práticas sobre landmarks e h1 pedem revisão manual para atribuição de critério WCAG. O seletor institucional sem escola escolhida apresentou ausência de main e h1 e conteúdo fora de landmarks.

| Página / estado / tema | Regra e critério | Gravidade | Seletor | Evidência |
|---|---|---|---|---|
| /professor/painel / painel ampliado / claro | label-content-name-mismatch (wcag253) | serious | `.gap-2` | Text inside the element is not included in the accessible name |
| /psicologo/curadoria / painel ampliado / claro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /aluno/painel / painel ampliado / claro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /administracao / painel ampliado / claro | label-content-name-mismatch (wcag253) | serious | `.gap-2` | Text inside the element is not included in the accessible name |
| /psicologo/curadoria/:id / revisão / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /psicologo/curadoria/:id / revisão / claro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /professor/atividades/:id/aplicar / distribuição / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /professor/atividades/:id/aplicar / distribuição / claro | label-content-name-mismatch (wcag253) | serious | `.gap-2` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / execução / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / execução / claro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / finalização por tema / escuro | color-contrast (wcag143) | serious | `.text-violet-800.border-violet-200.bg-white:nth-child(1)` | Element has insufficient color contrast of 1.97 (foreground color: #5b21b6, background color: #111827, font size: 10.5pt (14px), font weight: normal). Expected contrast ratio of 4.5:1 |
| /aluno/aplicacoes/:id/executar / finalização por tema / escuro | color-contrast (wcag143) | serious | `.text-violet-800.border-violet-200.bg-white:nth-child(3)` | Element has insufficient color contrast of 1.97 (foreground color: #5b21b6, background color: #111827, font size: 10.5pt (14px), font weight: normal). Expected contrast ratio of 4.5:1 |
| /aluno/aplicacoes/:id/executar / finalização por tema / escuro | color-contrast (wcag143) | serious | `.uppercase` | Element has insufficient color contrast of 1.24 (foreground color: #4f46e5, background color: #696f7d, font size: 10.5pt (14px), font weight: normal). Expected contrast ratio of 4.5:1 |
| /aluno/aplicacoes/:id/executar / finalização por tema / escuro | color-contrast (wcag143) | serious | `.border-indigo-200` | Element has insufficient color contrast of 2.24 (foreground color: #4338ca, background color: #111827, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1 |
| /aluno/aplicacoes/:id/executar / finalização por tema / escuro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / finalização por tema / escuro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / finalização por tema / daltonico | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / finalização por tema / daltonico | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / finalização por tema / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/executar / finalização por tema / claro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/feedback / erro feedback / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /aluno/aplicacoes/:id/feedback / erro feedback / claro | label-content-name-mismatch (wcag253) | serious | `.gap-2` | Text inside the element is not included in the accessible name |
| /notificacoes / notificação / claro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Ir para o painel do Omnia"]` | Text inside the element is not included in the accessible name |
| /notificacoes / notificação / claro | label-content-name-mismatch (wcag253) | serious | `a[aria-label="Abrir perfil e conta"]` | Text inside the element is not included in the accessible name |
| /aluno/atividades/:id/executar / escolher distribuição / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /aluno/atividades/:id/executar / escolher distribuição / claro | label-content-name-mismatch (wcag253) | serious | `.gap-2` | Text inside the element is not included in the accessible name |
| /professor/turmas / seletor institucional / claro | landmark-one-main (boa prática) | moderate | `html` | Fix all of the following: Document does not have a main landmark |
| /professor/turmas / seletor institucional / claro | page-has-heading-one (boa prática) | moderate | `html` | Fix all of the following: Page must have a level-one heading |
| /professor/turmas / seletor institucional / claro | region (boa prática) | moderate | `#root` | Some page content is not contained by landmarks |
| /professor/turmas / seletor institucional / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /professor/turmas / seletor institucional / claro | label-content-name-mismatch (wcag253) | serious | `.gap-2` | Text inside the element is not included in the accessible name |
| /professor/turmas / seletor institucional / claro | region (boa prática) | moderate | `label` | Some page content is not contained by landmarks |
| /professor/turmas / turmas / claro | label-content-name-mismatch (wcag253) | serious | `.shrink-0` | Text inside the element is not included in the accessible name |
| /professor/turmas / turmas / claro | label-content-name-mismatch (wcag253) | serious | `.gap-2` | Text inside the element is not included in the accessible name |

Regras marcadas pelo motor como inconclusivas em ao menos uma varredura: aria-prohibited-attr, color-contrast, label-content-name-mismatch. O relatório não converte checagens inconclusivas em aprovação.

## Matriz dos 50 critérios

A coluna técnica reúne a intervenção e a evidência do relatório de implementação. O complemento acrescenta o resultado desta sessão e conserva os limites da amostra.

| Critério | Nível | Inicial | Correção ou evidência anterior | Resultado técnico anterior | Complemento e resultado atualizado |
|---|---|---|---|---|---|
| 1.1.1 | A | Não verificado | Sem intervenção. Logo de login com alt; monograma decorativo dentro de link nomeado. Falta revisão dos ícones e emojis em todos os estados. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.2.1 | A | Não aplicável | Sem intervenção. Nenhum áudio ou vídeo pré-gravado identificado nas jornadas. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.2.2 | A | Não aplicável | Sem intervenção. Sem vídeo pré-gravado com áudio. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.2.3 | A | Não aplicável | Sem intervenção. Sem mídia sincronizada pré-gravada. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.2.4 | AA | Não aplicável | Sem intervenção. Sem transmissão ao vivo identificada. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.2.5 | AA | Não aplicável | Sem intervenção. Sem vídeo pré-gravado que exija audiodescrição. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.3.1 | A | Reprovado | Execução e feedback. Títulos identificam os textareas e os grupos; instrução e erros têm IDs associados. Teste localiza a resposta e o comentário por nome. Revisar outros formulários. | Contraexemplo corrigido na amostra | Campos corrigidos exercitados; novas observações de landmarks na seleção de escola requerem inspeção manual. |
| 1.3.2 | A | Não verificado | Sem intervenção. A sequência de seções do feedback acompanha a numeração; falta verificar a ordem de leitura nos cartões, menus e erros. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.3.3 | A | Não verificado | Sem intervenção. Os passos do aluno usam instruções textuais. Conteúdo pedagógico produzido pelos professores exige avaliação própria. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.3.4 | AA | Aprovado na amostra | Sem intervenção. Sem bloqueio de orientação no código; a aplicação foi operada em viewports retrato e paisagem. | Aprovado na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.3.5 | AA | Aprovado na amostra | Sem intervenção. Login identifica usuário e senha com autocomplete=username e current-password. Escopo dos campos pessoais auditados. | Aprovado na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.4.1 | A | Reprovado | Feedback. Marca de seleção textual além da cor para sentimento/ajuda; os estados também são expostos via aria-pressed. Verificado por revisão e interação no navegador. | Contraexemplo corrigido na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.4.2 | A | Não aplicável | Sem intervenção. A síntese de voz exige acionamento. Sem áudio automático identificado. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.4.3 | AA | Reprovado | Botão Finalizar. Branco sobre #065f46 (7,68:1), hover #064e3b (9,72:1). Estilos computados nos três temas; estado desabilitado temporário é isento do mínimo. Medição não cobre toda a paleta. | Contraexemplo corrigido na amostra | Reprovado no tema escuro: quatro elementos na execução entre 1,24:1 e 2,24:1. O botão Finalizar conserva seu contraste corrigido. |
| 1.4.4 | AA | Não verificado | Login: zoom padrão nativo configurado em 2 em perfil temporário do Chrome. Janela 1280, viewport 632, devicePixelRatio 2, scrollWidth 632. Falta percurso protegido completo nesse zoom. | Não verificado | Zoom nativo 200% nos quatro painéis e preferências passou na amostra. Cobertura parcial nas demais rotas. |
| 1.4.5 | AA | Aprovado na amostra | Sem intervenção. Textos da interface são HTML; imagens identificadas são marcas. Escopo do conteúdo fornecido pelo aplicativo. | Aprovado na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.4.10 | AA | Reprovado | Cabeçalho e navegação móvel quebram linha; quatro painéis com fonte máxima em 320 px exercitados. Não extrapolar para detalhes longos, mensagens de erro e conteúdo autoral. | Correção parcial verificada na amostra | Os quatro painéis passaram em 320 px com fonte maior e espaçamento. Limite: conteúdo longo. |
| 1.4.11 | AA | Não verificado | Sem intervenção. Anel de foco do e-mail identificado. Falta medir bordas e todos os estados ativos e selecionados sobre os respectivos fundos. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.4.12 | AA | Não verificado | Teste dos quatro painéis aplica entrelinha 1,5, letras 0,12 em, palavras 0,16 em e margem de parágrafo 2 em. A largura total é verificada; falta inspeção visual de colisões internas. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 1.4.13 | AA | Não verificado | Sem intervenção. Sem ensaio completo de conteúdos adicionais apresentados por hover ou foco. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.1.1 | A | Não verificado | Tab, Shift+Tab, Enter, Espaço e Escape exercitados em preferências e escolhas de feedback. Falta completar todas as jornadas exclusivamente por teclado. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.1.2 | A | Não verificado | No diálogo compartilhado, Escape permite saída e volta ao acionador. Verificar todas as combinações de controles desabilitados durante salvamento. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.1.4 | A | Não aplicável | Sem intervenção. Sem atalhos globais por letra, número ou símbolo identificados. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.2.1 | A | Não verificado | Sem intervenção. Validade da sessão e janela de distribuição existem. Verificar aviso, extensão quando aplicável e recuperação de entrada durante expiração. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.2.2 | A | Não verificado | Sem intervenção. Sem evidência suficiente sobre duração, repetição e possibilidade de pausar movimento ou atualização em todas as telas. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.3.1 | A | Não verificado | Sem intervenção. Nenhum flash observado na amostra; sem medição temporal dos estados completos. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.4.1 | A | Não verificado | Sem intervenção. Landmarks main e navegação presentes na amostra. Sem link de salto identificado; verificar bypass com teclado e leitor. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.4.2 | A | Reprovado | Página de escolha de distribuição define título por useTituloPagina. Verificado no código; falta inventário dinâmico de todos os títulos. | Contraexemplo corrigido na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.4.3 | A | Reprovado | Diálogo HTML modal, primeiro foco nativo, ciclo de Tab e restauração. Verificação nos quatro perfis. Criação e matrícula reutilizam o componente; nem todos os caminhos de fechamento foram testados nesses dois diálogos. | Correção parcial verificada na amostra | Ciclo e restauração de foco passaram em Chrome nos quatro perfis. Firefox e ordem falada pendentes. |
| 2.4.4 | A | Não verificado | Sem intervenção. Links legados identificam turma e período; falta revisão contextual dos links repetidos de cartões. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.4.5 | AA | Não verificado | Sem intervenção. Painel e navegação compartilhada oferecem caminhos alternativos em parte das áreas. Falta separar páginas de processo e destinos avulsos. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.4.6 | AA | Não verificado | Sem intervenção. Login e painéis têm títulos descritivos; falta conferir todos os títulos de formulário e nomes repetidos nos cartões. | Não verificado | Seleção de instituição sem h1 sinalizada pelo axe; verificar estrutura e compreensão antes de classificar. |
| 2.4.7 | AA | Não verificado | O foco permanece no diálogo ativo segundo o DOM. Inspeção visual dos anéis em todas as superfícies permanece pendente. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.5.1 | A | Não aplicável | Sem intervenção. Nenhuma operação exige gesto multiponto ou trajetória específica na interface examinada. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.5.2 | A | Reprovado | Preferências e matrícula deixaram de fechar por mouseDown no fundo. Botão explícito e Escape disponíveis. Revisão do código nos componentes afetados. | Contraexemplo corrigido na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 2.5.3 | A | Não verificado | Sem intervenção. Entrar conserva o texto no nome. Falta comparar rótulo visível e nome acessível de todos os comandos. | Não verificado | Reprovado na amostra: nome acessível difere do texto visível nos links de painel e conta. |
| 2.5.4 | A | Não aplicável | Sem intervenção. Nenhuma ação depende de movimento do dispositivo. | Não aplicável | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.1.1 | A | Aprovado na amostra | Sem intervenção. HTML declara pt-BR, confirmado nos documentos renderizados dos quatro perfis. | Aprovado na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.1.2 | AA | Não verificado | Sem intervenção. Interface amostrada em português; falta revisão das passagens em outros idiomas no conteúdo de atividades. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.2.1 | A | Não verificado | Sem intervenção. Tab no login não mudou rota. Falta percorrer todos os controles. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.2.2 | A | Não verificado | Teste do professor troca instituição com fonte Grande e mantém a configuração. Previsibilidade do novo contexto ainda requer teste com usuário. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.2.3 | AA | Não verificado | Sem intervenção. HeaderSistema compartilhado entre áreas. Falta comparar sequência em todas as larguras e estados. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.2.4 | AA | Não verificado | Sem intervenção. Componentes reutilizados para notificações e conta. Falta verificar equivalência dos nomes de ações em cada jornada. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.3.1 | A | Não verificado | Erro de envio de feedback induzido por HTTP 503; mensagem com role=alert antes da tentativa bem-sucedida. Verificar anúncio falado e demais erros. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.3.2 | A | Não verificado | Sem intervenção. Login e TurmaForm têm rótulos visíveis. Examinar instruções, campos obrigatórios e formato antes do envio em curadoria e distribuição. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.3.3 | AA | Não verificado | Sem intervenção. Há orientação para preencher resposta vazia. Falta exercitar erros corrigíveis de data, matrícula e parecer. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 3.3.4 | AA | Não verificado | Sem intervenção. A conclusão torna a resposta imutável. Verificar se a revisão anterior à confirmação é suficiente, além de remoções e pareceres. | Não verificado | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 4.1.1 | A | Aprovado na amostra | Sem intervenção. Na recomendação WCAG 2.1 atual este critério de parsing é considerado satisfeito para conteúdo HTML/XML. Isso não atesta validade geral do DOM. | Aprovado na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 4.1.2 | A | Reprovado | Escolhas de sentimento, ajuda e recursos têm aria-pressed, texto e acionamento nativo de botão. Teste da seleção com Espaço e Enter. Falta validação com NVDA. | Contraexemplo corrigido na amostra | Mantida a avaliação anterior no escopo indicado; a varredura não fornece conclusão adicional para este critério. |
| 4.1.3 | AA | Reprovado | Erro de envio aparece como alert; confirmação possui status. O caso de falha foi exercitado, mas o momento do anúncio da confirmação ainda depende de teste com leitor. | Correção parcial verificada na amostra | Alerta funcional reproduzido. Ausência de violação automática não comprova anúncio no NVDA. |

## Decisão sobre barreiras e próxima fase

Solicita-se autorização para ajustar as cores dos controles e textos indicados no tema escuro e alinhar os nomes acessíveis do cabeçalho ao texto visível, preservando contexto e identificação. Revisar em separado a semântica do seletor institucional antes de atribuir falha WCAG às três regras de boas práticas. Repetir os mesmos estados, temas, medições de contraste e regressão de segurança após cada correção. Os achados não foram corrigidos nesta certificação.

Para a etapa cognitiva e sensorial, propor primeiro tarefas curtas de escolha de instituição, identificação da distribuição correta e recuperação de falha de envio. Recrutar participantes com estratégias diversas de atenção, leitura e comunicação, com consentimento e conteúdo fictício. Registrar onde há hesitação, retomada, necessidade de ajuda ou distração, além de sugestões dos participantes. Priorizar instruções, previsibilidade e densidade pela dificuldade observada; prototipar alternativas reversíveis e validar com teclado, leitor e preferências individuais. Evitar inferir diagnóstico ou criar perfis clínicos. Encerrar a homologação com revisão dos achados, regressão dos 60 testes e decisão documentada sobre pendências. O início dessa fase depende de aprovação.
