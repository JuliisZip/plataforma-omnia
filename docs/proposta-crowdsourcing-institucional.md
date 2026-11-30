# Biblioteca colaborativa de atividades validadas

Proposta preliminar para a branch feat/omnia-mvp-completion, baseada em 2d2a586439f14972c44cdeee76103334996c1ab2. O objeto compartilhado é **uma versão específica**, por iniciativa do autor. A aprovação do psicólogo atesta o estado de curadoria registrado pelo Omnia. A publicação na biblioteca exige uma segunda decisão explícita do professor.

## Fluxo e limites da colaboração

1. O autor, com vínculo docente vigente e escola selecionada, abre o detalhe da versão validada. A tela apresenta escola, número da versão, atribuição, termos de uso e prévia exata da ficha. A ação de compartilhar começa desmarcada. Ao confirmar, o sistema registra data, vínculo autor e versão dos termos.
2. Outro professor com vínculo vigente na mesma escola encontra a ficha pela busca ou por disciplina, nível e autor creditado. A listagem e o detalhe projetam apenas título, objetivos, instruções, metadados pedagógicos permitidos, crédito e versão. Pareceres internos, fichas individuais, turmas, anexos desconhecidos, destinatários, notificações, respostas e feedbacks ficam fora da projeção. Texto livre pode conter identificação mesmo em campos pedagógicos: exigir revisão explícita da prévia, impedir publicação de material com dados pessoais e prever retirada ao detectar exposição.
3. **Opção recomendada para a primeira entrega:** criar atividade própria como rascunho vinculado à origem. Mesmo uma cópia literal passa por curadoria antes da primeira distribuição nesta modalidade. A interface informa esse custo antes da confirmação. O professor edita a cópia, o psicólogo designado avalia sua versão, e o fluxo atual de distribuição pode continuar intacto. A atribuição distingue autor original de responsável pela adaptação.
4. Retirar a ficha encerra descoberta e novas cópias. Versões posteriores do original exigem nova aprovação e novo consentimento; nenhuma atualização substitui silenciosamente o conteúdo de cópias. Uma cópia já autorizada conserva origem e crédito. Sua distribuição futura, se aprovada, depende de os termos autorizarem a continuidade. Até definir essa licença, restringir uso a demonstração com material fictício de autoria do grupo. Para a primeira entrega, impedir republicar derivados; evita cadeias de permissões sem política definida.
5. No encerramento do vínculo do autor, suspender o acesso à publicação em toda consulta operacional. Encerrar o episódio ativo de publicação na mesma transação do encerramento; nova vinculação não reabre o episódio. Histórico fica restrito aos registros e leitores já autorizados. Retirada excepcional por privacidade precisa de procedimento institucional e decisão própria sobre bloqueio de novas distribuições de derivados; não apagar provas de aplicações anteriores.

## Reúso sem edição: alternativa para decisão

A rota atual POST /api/aplicacoes procura versão validada vinculada ao próprio professor e à escola, além de verificar responsabilidade pela turma e períodos dos alunos. Manter esse predicado para distribuição autoral. Reúso direto de uma versão alheia exigiria uma segunda autorização explícita, com referência à publicação, origem imutável, adotante e turma própria; a posse do ID da versão nunca basta. A análise envolve também consultas de acompanhamento: somente o docente responsável pela turma de destino deve acessar seus resultados. O autor original não ganha acesso à turma adotante. Vantagem: dispensa parecer repetido para texto idêntico. Custo: novo caminho crítico de distribuição, rastreio da adoção e testes de retirada durante aplicação. Qualquer alteração pedagógica volta ao fluxo de cópia e revisão. Proposta de adiar essa modalidade até confirmar se o TCC exige aplicação imediata.

## DER lógico proposto

| Relação | Identidade, campos e integridade | Índices e ciclo de vida |
|---|---|---|
| publicacoes_biblioteca | UUID PK, instituicao_id, versao_id, vinculo_autor_id, termos_versao e credito_autoral obrigatórios, publicada_em e retirada_em (timestamp com fuso, fim anulável). FK composta de escola/versão e de escola/vínculo. Validar na transação que a versão pertence à atividade do autor e está validada. | UNIQUE(escola,id) para FKs; unicidade parcial de (escola,versão) enquanto aberta. Fim ≥ início. Índice de listagem por escola e publicação ativa. Sem exclusão em cascata. |
| origens_atividade | Uma atividade derivada tem uma origem; atividade_destino_id PK, instituicao_id, publicacao_id, vinculo_adotante_id, criada_em e chave_requisicao obrigatórios. A publicação identifica o episódio e, por ele, a versão imutável. Uma publicação admite várias cópias. | FKs compostas por escola para destino, publicação e vínculo; índice por publicação; unicidade (escola,vínculo,chave_requisicao) para repetição. Comparar alvo/payload em repetição. |
| Relações existentes | Atividade e AtividadeVersao mantêm autoria própria do derivado e a associação com a escola. Curadoria e designação existentes governam a cópia. Nenhuma relação da biblioteca aponta para registros de alunos. | Sem carga retroativa nem publicação automática de dados antigos. Preservar revogações, índices parciais e colunas geradas existentes. |

Migração futura aditiva, sujeita à revisão de Prisma, SQL e catálogo em banco vazio e legado fictício. Termos e formato de crédito precisam de aprovação. Não tornar e-mail, ID pessoal ou nome civil obrigatório na ficha pública interna.

## API e interface propostas

| Operação | Contrato preliminar e autorização |
|---|---|
| Publicar | POST /api/biblioteca/publicacoes com versaoId e termosVersao. Escola e autoria vêm do contexto autenticado; 201 na criação, 200 para repetição idêntica ativa. Conflito de estado autorizado, 409. |
| Descobrir e ler | GET /api/biblioteca/publicacoes com filtros estruturados, paginação por cursor e ordenação determinística; GET /api/biblioteca/publicacoes/:id para detalhe. Consulta textual pela API de recuperação descrita no documento associado. Ambos verificam contexto vigente no momento da leitura. |
| Criar cópia | POST /api/biblioteca/publicacoes/:id/copias com chave de idempotência. Retornar ID do próprio rascunho e origem. Repetição autorizada retorna o mesmo ID; mesma chave com conteúdo divergente gera 409. |
| Retirar | DELETE /api/biblioteca/publicacoes/:id, encerramento lógico, pelo autor no vínculo original. 204 em repetição autorizada. ID fora do escopo, 404 genérico inclusive no detalhe. Sem sessão, 401; perfil sem função docente, 403. |

React: ação no detalhe da versão, lista com filtros no espaço docente, detalhe com crédito e ação “Criar rascunho a partir desta versão”. Confirmar retirada com escopo e efeito explícitos; foco retorna à lista ou ao controle que abriu o diálogo. Anunciar resultados e conclusão uma vez, oferecer teclado, erro recuperável, estado vazio e reflow a 320 px. Ao trocar de escola ou conta, invalidar cache, resultado tardio, detalhe e pedido de cópia pendente.

## Concorrência, segurança e aceite

Servidor Express e serviço via contexto escolar existente. Serializar publicação, retirada, cópia e encerramento por locks de vínculo e publicação em ordem consistente. Revalidar elegibilidade dentro da transação antes de inserir. Criação de rascunho, primeira versão e origem é atômica. Usar unicidade também na corrida de dois primeiros compartilhamentos. Se retirada confirmar primeiro, nenhuma nova cópia pode surgir; se cópia confirmar primeiro, seu histórico permanece. A indexação nunca decide direito de acesso.

Ensaiar com professores A1/A2, B1, docente multiescola, revisores designado e substituído, aluno e admin fictícios. Aceite: aprovação sozinha não publica; rascunho/versão recusada não entra; A2 vê e copia só após opt-in; B1 não recebe item, sugestão ou contagem; nenhuma projeção contém registros de aluno; cópia conserva crédito e precisa de parecer; original continua imutável; duas requisições iguais criam um rascunho; falha entre versão e origem desfaz ambas; retirada/vínculo encerrado bloqueiam novas cópias inclusive com aba aberta. Validar histórico das distribuições antes/depois e reexecutar as 60 regressões e 40 varreduras. Reúso direto, se aprovado, requer testes adicionais de adotante, autor, turma e retirada concorrente.

**Esforço relativo:** médio/alto para publicação e cópia pela dependência de DER, transações, UI e testes multiusuário; alto para adoção direta. Sequência: aprovar termos e efeitos da retirada → revisar DER → serviço e testes de transação → UI e integração com busca → homologação dos quatro perfis.
