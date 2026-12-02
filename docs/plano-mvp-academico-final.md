# Plano do MVP acadêmico para aprovação

Base local: 2d2a586439f14972c44cdeee76103334996c1ab2. As regras abaixo são propostas de produto. O memorial original, a metodologia de curadoria e a rubrica de avaliação ainda precisam ser fornecidos. A [matriz de rastreabilidade](matriz-rastreabilidade-requisitos-tcc.md) permanece como registro das evidências disponíveis.

## Demonstração proposta

Uma professora da escola A autoriza a publicação global de sua versão validada. Docente e aluno da escola B encontram o material gratuitamente. O aluno estuda sem distribuição e sem registro acadêmico. O docente consulta crédito e termos, favorita e cria cópia atribuída em B quando permitido. O administrador de B designa revisor local. Somente a versão de B aprovada é distribuída à turma de B. A retirada impede novas cópias e preserva o histórico. O roteiro verifica que nenhum dos dois docentes recebe acesso aos dados escolares privados do outro.

Uma segunda consulta, sem resultado interno adequado, apresenta uma referência externa previamente revisada. Uma terceira, sem referência adequada em nenhum acervo, oferece reformulação. O roteiro distingue a revisão editorial de um link do parecer pedagógico sobre uma versão distribuível.

## Operações administrativas mínimas

PainelAdministrativoPage pode consumir o roteador existente em server/src/modules/instituicoes/gestao.routes.ts. Preparar previamente duas escolas, vínculos, contas e turmas fictícias evita incluir provisionamento geral na demonstração.

| Ação | Contrato existente | Evidência de aceite |
|---|---|---|
| Listar versões que aguardam parecer | GET /api/gestao/versoes-pendentes | O admin vê número da versão e designação vigente somente da escola selecionada. Estados vazio, carregando e erro distinguíveis. |
| Selecionar profissional elegível | GET /api/gestao/vinculos | Apresentar psicólogos confirmados e vigentes. A validação final ocorre no servidor. Escola, versão e profissional identificáveis por teclado e leitor de tela. |
| Designar ou substituir | PUT /api/gestao/versoes/:id/designacao, com vinculoId e motivo | Confirmar alvo e motivo operacional, reler a fila após gravar e anunciar o resultado. Substituição encerra o vínculo de revisão anterior e preserva o evento de gestão. |

Os DTOs atuais devolvem identificadores e datas. A listagem de versões não fornece título e a de vínculos não fornece nome de exibição. Para a interface, aprovar projeções mínimas de título e nome profissional nesses dois GETs. Não expor e-mail, dados de alunos ou um diretório entre escolas. A tela deve impedir envio duplo; em falha de comunicação após o PUT, reler a designação antes de sugerir nova tentativa, pois a repetição pode gravar outro evento. Para edição simultânea por dois administradores, avaliar pré-condição de versão da designação. Testar substituição, revisor anterior, vínculo encerrado, sessão expirada e troca de escola durante a operação. Estimativa baixa a média para a UI e as projeções. Sem necessidade prevista de migração administrativa.

Cadastro de instituições, primeiro administrador, gestão geral de contas, lotes legados e anexos ficam fora desta interface mínima. O administrador não recebe as funções do revisor nem acesso às respostas individuais.

## Sequência de implementação futura

| Ordem | Entrega | Condição para avançar |
|---|---|---|
| 1. Escopo e corpus | Confrontar os eixos com o memorial e a rubrica. Aprovar licença, crédito, alcance da retirada, fontes e procedimento de julgamento. | Grupo e orientação registram a interpretação de “reutilização” e “recuperação inteligente”, o responsável e o aceite de cada objetivo. |
| 2. Biblioteca | Revisar DER de publicação/derivação e FKs institucionais. Entregar opt-in por versão, descoberta, cópia atribuída e retirada. | Testar duas escolas, habilitação e revogação, concorrência, idempotência e preservação de histórico em bancos descartáveis. [Detalhamento](proposta-crowdsourcing-institucional.md) |
| 3. Recuperação | Congelar corpus e consultas, comparar busca literal, FTS e TF-IDF/cosseno. Calibrar limiares em partição separada. | Registrar qualidade do ranking e erros de fallback no teste reservado. Nenhuma requisição a provedores durante a busca. [Detalhamento](proposta-recuperacao-inteligente-nlp.md) |
| 4. Designação | Painel mínimo sobre as três operações existentes, com sessão institucional e foco acessível. | A adaptação entra em revisão, o designado decide e o docente distribui sua própria versão validada. |
| 5. Integração e certificação | Ligar biblioteca e catálogo editorial à experiência de professores e alunos e reproduzir roteiro em checkout limpo. | Preservar 60 testes e 40 varreduras, acrescentar cenários novos, homologar foco, estados de falha e isolamento. Atualizar documentação acadêmica com resultados observados. |

A proposta reutiliza React, Express e PostgreSQL. Mudanças de DER são futuras, sujeitas a revisão de Prisma, SQL, índices parciais e integridade em bases vazia e legada. Custos principais: curadoria de materiais, avaliação por especialistas e homologação. Nenhuma integração paga é pressuposto.

## Decisões pendentes

- **Direitos:** a cópia atribuída entre instituições é decisão vigente. Aprovar o texto das modalidades de leitura e de cópia/adaptação, o crédito profissional visível e a política para derivados.
- **Autoria e retirada:** aprovar termos de adaptação, continuidade de derivados já criados, suspensão por privacidade e procedimento para instituição tratar material indevido.
- **Fontes e método:** confirmar se referências externas indexadas localmente atendem ao TCC; escolher disciplinas, fontes, avaliadores, tamanho do corpus e metas de ranking/fallback antes de medir.
- **Administração:** aprovar os três controles e a projeção mínima de nomes/títulos; manter testes de concorrência entre administradores previstos na fase administrativa.
- **Evidência acadêmica:** fornecer objetivos específicos, método, bibliografia e critérios da banca. Resultados de busca não estabelecem benefício clínico ou pedagógico. Homologação com Firefox, NVDA, voz e usuários permanece separada.

## Ordem e portão de aprovação

Esta revisão substitui o alcance institucional anterior. Entregar primeiro a Biblioteca Colaborativa Global, depois a recuperação em português e por fim a interface administrativa mínima. A designação durante os primeiros ensaios pode utilizar o backend institucional existente. O [DER e SQL revisados](crowdsourcing-institucional-fase1.md) aguardam autorização específica. Estudo autônomo começa por leitura; prática persistida exige desenho e autorização independentes.

## Fase 4 — Gerenciamento de materiais e anexos

A homologação identificou que o professor ainda não consegue anexar materiais. Após conclusão e certificação independente da fase administrativa, a proposta inclui upload opcional por versão, consulta na curadoria e execução escolar e concessões explícitas por arquivo na biblioteca global. O DER, a minuta da 11ª migração, os direitos, as dependências, a estratégia de armazenamento privado e os critérios de aceite aguardam aprovação específica. [Proposta técnica](proposta-gerenciamento-anexos-fase4.md).
