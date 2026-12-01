# Biblioteca Colaborativa Global do Omnia

Decisão vigente de produto: o catálogo é gratuito para professores e alunos de qualquer instituição dentro do Omnia. Preservamos o caminho deste documento para manter as referências existentes. A denominação “institucional” descreve agora a origem e a gestão dos dados escolares. A biblioteca tem alcance global. A aprovação acadêmica formal depende do memorial.

## Da curadoria à publicação

O docente cria a atividade na escola de origem. O psicólogo designado avalia uma versão. Rascunho, material em análise e versão validada ainda privada ficam fora do catálogo, inclusive das contagens. Só o autor com vínculo vigente pode autorizar uma ficha global daquela versão. O comando apresenta prévia exata, nome de crédito, instituição de origem, direitos e texto dos termos. A autorização anterior limitada a uma escola nunca vale como autorização global. Uma nova versão exige novo parecer e nova autorização.

A ficha pública é uma projeção congelada, com ID próprio, número da versão, crédito autorizado, nome público da instituição, título, descrição, objetivos, instruções, disciplina e nível. O servidor monta a ficha por lista de campos permitidos e o docente revisa o texto livre antes de publicar. Exigir crédito profissional autorizado e remover identificadores de alunos e relatos individualizantes; reportar e suspender material com exposição identificada. Parecer, anexos não revisados, comentários privados, identidade de revisores, UUIDs internos da escola/autor, turmas e eventos de uso ficam fora do DTO. O autor não recebe a identidade de quem estuda ou reutiliza seu material.

## Matriz de permissões proposta

| Operação | Professor autor na origem | Outro docente, inclusive de outra escola | Aluno, inclusive sem distribuição | Psicólogo e administrador |
|---|---|---|---|---|
| Buscar, filtrar e ler ficha global ativa | Sim | Sim | Sim | Acesso ao catálogo por esses perfis a decidir; sem novas permissões no MVP |
| Publicar ou retirar | Versão própria e vínculo de origem vigente | Não | Não | Mantêm parecer ou gestão local conforme atribuições; moderação global depende de aprovação |
| Favoritar | Marcador pessoal | Marcador pessoal | Fora do mínimo solicitado | Sem mudança |
| Criar cópia atribuída | Se permitido, no vínculo docente de destino | Mesma regra entre escolas | Não | Não |
| Adaptar, submeter e distribuir | Própria versão na escola de destino, conforme direitos, novo parecer e responsabilidade pela turma | Mesma regra | Não | Psicólogo decide apenas sobre versão designada |
| Estudar sem distribuição | Leitura | Leitura | Leitura gratuita com preferências de acessibilidade | Sem efeito escolar |
| Respostas, progresso, feedback, notificações, matrículas e administração | Apenas pelas regras privadas existentes | A publicação não amplia privilégios | Próprios recursos autorizados pelas rotas escolares existentes | Sem ampliação |

## Direitos, cópia e retirada

Proposta inicial de termos: **leitura global** ou **leitura, cópia e adaptação educacional com atribuição**. Não oferecer permissão de cópia sem adaptação nesta primeira entrega, pois o editor atual permite editar rascunhos; suportar tal modalidade exigiria uma restrição própria em todos os caminhos de edição. Confirmar a escolha dos termos, sua versão e o alcance global; gratuidade de consulta não equivale a licença irrestrita de redistribuição.

O professor escolhe a escola onde possui vínculo docente vigente. A API lê a ficha pública, cria atividade e primeira versão em rascunho nessa escola e registra a proveniência na mesma transação. Crédito, origem e versão permanecem visíveis no derivado. A cópia não importa parecer, designação, aprovação, destinatários ou respostas. O novo autor submete a versão à curadoria local e distribui sua versão aprovada a turmas próprias. Adiar republicação de derivados até definir cadeia de atribuições e sublicença. Não distribuir diretamente a versão de terceiro.

A retirada remove o episódio de resultados, recomendações, favoritos visíveis, detalhes e novas cópias. Não desfaz cópias autorizadas sob os termos concedidos nem aplicações anteriores. Retentar uma operação concluída só pode devolver o próprio resultado se o professor ainda puder acessá-lo. Uma nova chave indica nova intenção. Reabertura por nova autorização cria outro episódio; links antigos não reativam. Para perda do vínculo do publicador, propõe-se suspender novas leituras e cópias, sem restringir leitores por escola; confirmar a política de continuidade institucional. Denúncias extraordinárias pedem suspensão cautelar e revisão humana dos direitos e riscos, sem exclusão automática do histórico.

## Interfaces e contratos propostos

- GET /api/biblioteca/publicacoes e GET /api/biblioteca/publicacoes/:publicacaoId: autenticação de professor ou aluno e ficha ativa. Sem exigência de escola coincidente, pagamento ou matrícula para leitura. Filtros incluem disciplina, nível e origem opcional; a consulta padrão abrange todo o catálogo. Paginação e empate determinísticos.
- POST /api/biblioteca/publicacoes e DELETE /api/biblioteca/publicacoes/:id: docente no contexto de origem, titular da versão. Campos de consentimento e chave de operação no POST. Retirada lógica idempotente.
- GET /api/biblioteca/favoritos e PUT/DELETE /api/biblioteca/favoritos/:publicacaoId: conta docente derivada da sessão, apenas os próprios marcadores. Preservar /api/favoritos de atividades autorais.
- POST /api/biblioteca/publicacoes/:id/copias: exige escola de destino selecionada, vínculo docente válido, direito concedido e chave de operação. Retorna o rascunho do adotante. Alvo privado ou indisponível não revela existência. POST /api/recuperacao/consultas utilizará o mesmo catálogo global.
- React: entrada “Biblioteca” para aluno e professor, filtros nomeados, crédito e origem visíveis, ações conforme perfil e direitos, anúncio de resultados e foco previsível. Na área docente, prévia de publicação, confirmação de retirada, favoritos e escola de destino antes de copiar. Na área do aluno, ação “Estudar material” distinta de “Executar atividade da turma”. Testar teclado, ampliação, contraste e os três temas.

## Estudo autônomo

Primeiro incremento: leitura das instruções e consulta dos materiais com preferências existentes, sem iniciar aplicação, gravar resposta, atribuir nota, notificar docente ou alterar painel acadêmico. Uma opção futura é prática volátil em memória com descarte na saída. Persistência pessoal exigiria aprovação separada de finalidade, consentimento, retenção, exclusão, acesso e comportamento após retirada. Nesse caso, propor registros exclusivos do aluno vinculados ao ID público; nunca criar matrícula ou aplicação formal fictícia. Nenhuma alteração ao modelo de respostas ou progresso está prevista agora.
