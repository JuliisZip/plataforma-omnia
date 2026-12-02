# Matriz de rastreabilidade dos requisitos do TCC

## Proveniência

O README descreve como objetivo do produto o ciclo professor–psicólogo–aluno. Contrato HTTP, DER e relatórios registram decisões de engenharia e evidências de funcionamento. No material versionado inspecionado não se localizou o texto original aprovado do TCC, catálogo acadêmico de requisitos, bibliografia da metodologia de curadoria ou proposta original de arquitetura. Os oito eixos abaixo foram solicitados para auditoria. Seu caráter obrigatório perante a banca permanece a confirmar pelo grupo e pela orientação. Um teste aprovado pode demonstrar uma operação; não comprova a hipótese acadêmica nem valida a qualidade científica do conteúdo.

Solicitar **proposta aprovada e versão vigente do memorial** com objetivo geral, objetivos específicos, público e exclusões; **especificação original** com casos de uso e critérios de avaliação; **capítulos de método, arquitetura e referencial bibliográfico**; e **rubrica de apresentação/aceite**. Se houver versões conflitantes, registrar data e decisão do orientador por requisito. Sem esses documentos, a comparação entre arquitetura planejada no TCC e realizada permanece aberta.

| Eixo solicitado | Fonte disponível e natureza | Implementação e evidência | Lacuna e decisão de aceite |
|---|---|---|---|
| Inclusão educacional | README e diagnóstico de acessibilidade, evidência de produto | Jornada de atividade com navegação por teclado, ampliação e temas; acessibilidade.spec e atividades.spec | Definir público, contexto e critério de usabilidade no memorial. Amostra técnica não mede inclusão obtida. |
| Neurodiversidade | Plano cognitivo e relatórios técnicos posteriores | Preferências voluntárias, ritmo de leitura e instruções originais; categorias na atividade/curadoria | Aprovar linguagem e protocolo; não derivar diagnóstico, elegibilidade ou eficácia da categoria escolhida. |
| Crowdsourcing | Eixo solicitado; autoria e histórico demonstrados no contrato/DER | Professor contribui, especialista decide por versão, atividade aprovada chega à turma. Autor e versões persistem. | Decisão de produto: publicação global voluntária por versão, leitura gratuita por docentes e alunos, favoritos pessoais docentes e reúso interinstitucional com crédito e direitos. Implementação pendente; confrontar o recorte com o memorial. |
| Curadoria técnico-científica | Rotas atividades e curadoria, parecer e testes de versões | Designação, parecer, aprovação, recusa, ajustes e substituição rastreáveis. | Fornecer rubrica e referências da revisão científica. Validação de estado no sistema não atesta mérito do parecer. |
| Integração dos três perfis | Objetivo explícito no README; E2E atividades.spec | Criar → designar/revisar → distribuir → executar → concluir → feedback opcional e notificação. Persistência real. | Demonstrar com contas fictícias, duas distribuições e limites de acesso; vincular ao caso de uso original quando disponível. |
| Recuperação inteligente de materiais externos | Eixo solicitado; páginas de recomendação em construção | Hoje há busca docente por texto/status no acervo próprio. A proposta substitui esse universo, para a nova busca, por fichas globais publicadas e referências editoriais externas locais. | Orientação precisa definir o que caracteriza “inteligente”, fontes admissíveis, comparação e métrica. Um catálogo filtrado não comprova NLP. |
| Acessibilidade cognitiva e sensorial | Planejamento e certificações técnicas posteriores | Status de salvamento, foco, retomada, progresso, três temas e preferências por usuário. Certificação inclui protocolo e matriz de 50 critérios. | 29 critérios sem verificação integral, pendências humanas. Concentração, guia e presets são sugestões futuras. |
| Administração institucional | DER, diagnóstico de autorização e certificação institucional, requisitos técnicos posteriores | Isolamento escolar, responsabilidades vigentes, designações, trilha e conciliação controlada no servidor. | Decidir se banca exige gestão via interface ou admite provisionamento prévio; autenticação de admin não demonstra o fluxo administrativo. |

## Estudo autônomo e isolamento

A atualização exige acesso gratuito a materiais publicados independentemente de matrícula ou distribuição. O aceite proposto compara aluno e professor em escolas distintas: ambos veem a ficha global e nenhum acessa dados privados da outra escola. A leitura autônoma não gera linhas escolares. Persistência individual, eventual acesso anônimo e moderação extraordinária são decisões futuras. Ver [plano global vigente](plano-mvp-academico-final.md).

## Como fechar a rastreabilidade

Vincular cada trecho aprovado a uma linha acima e a um caso de aceite no [plano](plano-mvp-academico-final.md). Registrar fonte, página, responsável, versão e demonstração esperada. Vincular a entrega implementada a teste e hash. Google OAuth, e-mail, chat, armazenamento externo, recomendação por modelo generativo e pré-ajustes não têm obrigatoriedade acadêmica demonstrada. Qualquer promoção desses itens exige decisão explícita. O [inventário](auditoria-funcional-mvp.md) contém caminhos concretos de implementação e cobertura.

### Fase 2 — recuperação em português

Decisão de produto autorizada e ainda sujeita ao confronto com o memorial. O diagnóstico, o DER físico proposto e o protocolo técnico preliminar estão em [recuperação inteligente](recuperacao-inteligente-nlp-fase2.md). A implementação e os resultados do ensaio técnico estão no relatório. A validação por avaliadores humanos e a certificação independente permanecem pendentes.

### Fase 3 — designação institucional pela interface

A autorização de produto abrange fila de versões em análise, seleção do psicólogo elegível e confirmação da designação ou substituição. A rastreabilidade da implementação, testes e pendências está no [relatório administrativo](interface-administrativa-mvp-fase3.md). O enquadramento acadêmico formal continua sujeito ao memorial original.