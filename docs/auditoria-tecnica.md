# Omnia — auditoria técnica e plano de entrega

**26 de novembro de 2026 · Ambiente local de demonstração · Referência Git `c535c8558691`**

O fluxo professor → psicólogo → aluno passou com a API e o PostgreSQL reais. A equipe pode apresentar esse recorte do TCC com dados fictícios. A publicação com dados reais depende de uma versão reproduzível, da revisão das dependências e das regras de acesso e integridade descritas abaixo.

## Evidências da reexecução

| Verificação | Resultado | O que comprova |
|---|---|---|
| Cliente, `npm run build` | Passou | TypeScript da aplicação e do Vite, seguido de bundle de produção, 145 módulos. |
| API, `npm run typecheck` e `npm run build` | Ambos passaram | Checagem de tipos incluindo testes e compilação da API em TypeScript. |
| API, `npm test` | 11/11 | Contrato HTTP de autenticação com persistência simulada, incluindo expiração, papel e revogação. |
| Integração da API | 13/13 em três arquivos | Autenticação, turmas e atividades com PostgreSQL em `omnia_test`. As quatro migrações já estavam registradas antes da execução. |
| Playwright, suíte completa | 6/6 em 34,4 s | Quatro testes de sessão e perfis, um de turmas e um do ciclo de atividades. Chrome headless, um worker, serviços locais nas portas 5173 e 3000. |
| Smoke de autenticação | 4/4 perfis | Login, identidade, logout e rejeição do token após a saída na API local em execução. |
| ESLint do cliente | 0 erros, 3 avisos | Regra de Fast Refresh nos contextos de autenticação e acessibilidade. |

O teste do ciclo publicou a atividade `49c85b4a-8777-4885-bd51-3dd4a7fe9b2d` na aplicação `2a055959-5d9f-485a-b651-12919af5ba91`. A turma demonstrativa tinha um único aluno. O teste confirmou no banco a versão aprovada, o destinatário, o segundo passo concluído, a resposta finalizada, o conteúdo do feedback e a notificação lida. A limpeza confirmou zero registros de domínio vinculados à atividade. Os demais testes de login encerram sessões e a API pode manter as linhas revogadas conforme seu modelo.

A checagem de tipos do cliente cobre as referências do `tsconfig.json`. Os arquivos do Playwright foram executados pela própria ferramenta. As evidências se referem ao ambiente local. Carga, restauração de backup, publicação em HTTPS, navegação assistiva e uso simultâneo por turmas reais ainda precisam de ensaio próprio.

## Revisão das mudanças da validação

| Mudança revisada | Efeito e evidência |
|---|---|
| `DetalhesAtividadePage` e `SistemaLayout` | A atividade validada e ainda sem aplicação permite distribuir. O aviso legado foi retirado. O Playwright chegou à distribuição pelo botão da tela. |
| Rota de aplicações e mapeamentos Prisma | A API aceita a preferência de notificação, publica a versão validada e cria os vínculos em transação. Os nomes físicos dos enums correspondem à migração existente. O E2E exerceu a publicação com notificação habilitada. |
| Serviços de resposta, feedback e notificação | Resposta e feedback enviam os campos aceitos pelos schemas. A consulta de notificações usa a identidade da sessão. O E2E comprovou salvamento, recarga, feedback e leitura individual. |
| Início e retomada | Abrir novamente uma atividade concluída preservou a resposta em modo de leitura e o estado de conclusão no banco. As demais transições têm lacunas de integridade descritas adiante. |
| `client/tests/atividades.spec.ts` e `server/scripts/atividades-e2e.mjs` | O cenário substituiu a expectativa obsoleta de “próximo módulo” pela publicação real. Preserva a versão aprovada ao editar a seguinte, valida persistência e remove as fixtures identificadas. Ambos os arquivos permanecem no projeto. |

O histórico Git disponível não contém um commit específico da validação. A revisão acima se baseia nos arquivos atuais, no registro da execução anterior e na nova regressão. As outras diferenças da árvore incluem desenvolvimento anterior.

## Versionamento, arquivos locais e credenciais

- Antes das edições documentais, a branch `feat/concluir-area-aluno` tinha **88 arquivos no índice, 36 rastreados modificados, 58 novos não ignorados, zero exclusões de rastreados e zero alterações preparadas**. Como o executável Git estava indisponível no terminal, a comparação foi feita por leitura de HEAD, árvore, índice e hashes de conteúdo, considerando diferenças de fim de linha. A inspeção não alterou o índice.
- A cópia local contém a API, as migrações, o Compose, o workflow, os arquivos Playwright e seus helpers fora do índice. Um checkout apenas do commit indicado perde esses componentes. A configuração e os testes foram preservados em disco. As instruções para repetir a suíte estão no [guia do cliente](../client/README.md).
- `server/.env` está fora do índice e coberto pelo ignore. **`client/.env` já está rastreado**, mesmo com a regra de ignore. Hoje contém o endereço público da API e flags Vite. Antes de publicar, revisar o arquivo e deixar somente o modelo de configuração no controle de versão.
- **A senha efetiva do banco local coincide com o Compose e com o exemplo do servidor.** O exemplo também contém a URL efetiva de conexão local. A porta do banco está restrita ao loopback. A mesma senha foi encontrada em dois objetos Git locais. Isso estabelece presença local, sem comprovar publicação em remoto.
- A busca comparou os valores de ambiente do servidor com os arquivos da árvore, os assets do build e 346 blobs Git disponíveis, e procurou assinaturas comuns de chaves privadas e tokens. Nessa inspeção não houve correspondência para o segredo JWT atual nem para a senha demonstrativa atual fora de seu ambiente. Os valores fixos nas suítes e no workflow identificam fixtures de teste/CI. A varredura não certifica a ausência de outros segredos ou de cópias externas.
- `dist`, `node_modules`, caches de TypeScript e `client/test-results` são artefatos locais ignorados. `server/workspace.code-workspace` contém listas/configurações vazias e está fora do índice. A equipe pode decidir se deseja distribuí-lo. Os arquivos existentes foram preservados.
- A inspeção encontrou um `console.error` em `DetalhesAtividadePage.tsx` que recebe o erro inteiro de envio à curadoria. Um erro Axios pode carregar configuração e cabeçalhos autenticados. Registrar somente mensagem controlada e ID da requisição. No servidor, o log HTTP usa identificador e status. Nenhum `debugger` foi encontrado em `client/src` ou `server/src`.

## Dependências

Contagem de pacotes sinalizados por `npm audit` na data da auditoria, com os lockfiles atuais. Alertas transitivos podem ter a mesma causa. A aplicabilidade ao navegador ou ao processo servidor requer avaliação por pacote.

| Árvore | Completa | Com `--omit=dev` |
|---|---|---|
| Cliente | 21, sendo 8 altos e 13 moderados | 4, sendo 2 altos e 2 moderados. Axios, follow-redirects, react-router e react-router-dom. |
| API | 6, sendo 5 altos e 1 moderado | 6, sendo 5 altos e 1 moderado. @prisma/config, body-parser, effect, fast-uri, prisma e zod. |

As consultas ao registro não instalaram pacotes. A revisão de versões deve considerar a cadeia que introduz cada pacote e repetir os testes com o novo lockfile.

## Rotas, autenticação e isolamento

O inventário com métodos, entradas e saídas está no [contrato da API](api-contract.md). Os controles abaixo foram lidos nos roteadores e serviços montados em `server/src/app.ts`. “Cobertura” descreve a evidência disponível para o limite de acesso.

| Família sob `/api` | Controle implementado | Cobertura e limite |
|---|---|---|
| `health`, `auth`, `auth/browser` | Saúde e entrada públicas. Cadastro público restrito a aluno. JWT com emissor, audiência, expiração e sessão verificadas. Conta ativa e papel consultados no banco. Refresh rotativo com hash persistido. Cookie HttpOnly, SameSite=Strict, Secure em produção, com verificação de Origin nas rotas browser. | Unitários, integração, smoke e navegador. O rate limit é por processo. O perfil admin não recebe acesso geral aos módulos profissionais. |
| `turmas` e matrículas | Exige professor e filtra a turma por professor. Acompanhamento pertence ao vínculo turma/aluno. | Integração com dois professores cobre leitura, edição, busca, matrícula, remoção e acompanhamento cruzados. O diretório de alunos disponíveis lista ID e nome de alunos ativos de toda a instalação. |
| `atividades` | Professor lista e altera as próprias. Psicólogo lê conteúdo fora de rascunho. A leitura de versões também verifica o estado atual. | Autoria e rascunhos testados na integração. Versão aprovada preservada após edição no navegador. |
| `curadoria` | Psicólogo consulta a fila, revisa e decide. O histórico do professor filtra pela autoria. Psicólogos compartilham a fila e o histórico, sem atribuição individual ou escola. | Integração cobre decisão concorrente, recusa, ajustes e reenvio. O navegador cobre aprovação. Confirmar o escopo compartilhado com a equipe pedagógica. |
| `aplicacoes` | Professor, turma própria, versão validada de atividade própria e alunos com matrícula ativa. A listagem filtra por professor. | Publicação positiva verificada em navegador e banco. A publicação repetida da mesma atividade pela interface passou a ser coberta em parte no navegador (`client/tests/segunda-distribuicao.spec.ts`: duas distribuições, resumo do professor, cartões do aluno e página de escolha; distribuição seguida de edição). Falta cobertura específica para destinatários fora da turma, janela de aplicação e sobreposição de período. |
| `aluno` | Exige perfil aluno, destinatário materializado e período ativo. Respostas, feedback e progresso filtram pelo mesmo aluno. | Ciclo positivo exercitado. Falta cobertura com dois alunos independentes, expiração e perda de matrícula depois da publicação. |
| `notificacoes` | Listagem e alterações filtram pelo usuário da sessão, inclusive leitura em massa. | Aviso de distribuição e leitura individual validados. Faltam regressões para leitura em massa, isolamento entre usuários e publicação com aviso desabilitado. |
| `favoritos` | Professor. Inclusão verifica autoria da atividade. Listagem e remoção filtram pelo usuário. | Revisão estática. Falta cenário específico de adição, remoção e isolamento. |

### Achados de integridade e privacidade

1. **Conclusão e resposta são gravadas em chamadas separadas.** Uma falha intermediária pode deixar progresso concluído e resposta aberta. A rota de progresso recebe o total do cliente e pode voltar a gravar “em andamento”. A retomada normal testada mantém a conclusão. Falta garantir essa regra em todas as transições e retentativas.
2. **O feedback é exibido como definitivo, mas o servidor usa atualização ou criação.** Uma segunda gravação pode substituir a primeira. Definir se pode editar e alinhar contrato, tela e persistência. Revisar também a concorrência entre salvamento automático e finalização da resposta.
3. **A chave de navegação é a atividade e a chave de persistência é a aplicação.** Na auditoria, havendo duas aplicações ativas da mesma atividade para o mesmo aluno, a API escolhia a mais recente e os comandos de outro cartão podiam chegar ao mesmo registro. Isso foi tratado depois: o painel do aluno usa o `aplicacaoId` de cada cartão (`/aluno/aplicacoes/:id/...`) e as URLs antigas por atividade abrem a página “Escolha a distribuição” quando há mais de uma distribuição em vigor (com uma só, redirecionam). O cartão mostra Início e Prazo, e os botões apontam para esse período pelo texto de ajuda. Segue em aberto: definir se a sobreposição é permitida, como identificar a aplicação e como tratar publicação repetida. A interface do professor passou a permitir nova distribuição da mesma atividade validada, sem proteção contra sobreposição de período na mesma turma (pendência de produto). Backlog: chave de idempotência em `POST /api/aplicacoes`, para que um reenvio após resposta perdida não crie distribuição e notificações duplicadas.
4. **Os destinatários são materializados na publicação.** O acesso posterior verifica destinatário e período. A desativação posterior da matrícula não revoga esse vínculo automaticamente. Definir a política pedagógica de continuidade e testá-la.
5. **O modelo atual corresponde a uma instalação compartilhada.** A autoria protege turmas e atividades do professor, mas o diretório de alunos e a curadoria têm alcance global. Definir o escopo institucional antes de receber dados de mais de uma escola.
6. **O rascunho de distribuição fica em localStorage por atividade.** Pode conter alunos selecionados e observações. Revisar retenção e separação por usuário em computadores compartilhados. As preferências de acessibilidade também ficam no navegador. Avaliar ainda o fallback de consulta da atividade do aluno e os serviços que convertem falha de leitura em resultado vazio, para distinguir indisponibilidade de ausência de registro.

## Matriz de funcionalidades

A classificação vale para o recorte descrito em cada linha. “Validada” exige execução nesta auditoria. Leitura de código sustenta apenas a presença da implementação.

| Funcionalidade | Classificação | Evidência ou parte restante |
|---|---|---|
| Sessão, quatro papéis, restauração, perfil de leitura e logout | Implementada e validada | HTTP e navegador, inclusive acesso negado e revogação. |
| Cadastro público de aluno | Implementada e validada | Contrato e persistência na API. |
| Gestão de turmas, matrícula, remoção e acompanhamento | Implementada e validada | Integração e navegador, com recarga e limpeza. |
| Criação, edição versionada, submissão, aprovação e histórico | Implementada e validada | Integração e navegador. |
| Recusa, pedido de ajustes e reenvio pela API | Implementada e validada | Integração com cinco critérios, respostas às pendências e preservação de histórico. O E2E da atividade usa aprovação. |
| Publicação para turma completa, painel do aluno, retomada, resposta textual, conclusão e feedback | Implementada e validada | E2E e banco, uma aplicação ativa e um aluno. |
| Notificação de distribuição e leitura individual | Implementada e validada | E2E e banco. |
| Distribuição para subconjunto e opção sem notificação | Implementada e não validada | Rotas e formulário presentes. O E2E alterna o seletor e publica para turma completa com aviso. |
| Favoritos, leitura em massa e filtros de notificações | Implementada e não validada | API presente, sem teste dedicado dessas operações. |
| Painel agregado do professor e preferências de acessibilidade | Implementada e não validada | Componentes e serviços presentes. Indicadores, teclado, contraste e leitor de tela carecem de validação específica. |
| Área de conta | Parcialmente implementada | Consulta real. Alteração cadastral, recuperação de senha e convites pendentes. |
| Notificações do ciclo profissional | Parcialmente implementada | Central real; a criação persistente observada ocorre na distribuição. Decisões e reenvios têm lógica legada de demonstração, sem emissão correspondente no serviço real de curadoria. |
| Anexos da resposta | Parcialmente implementada | A tela permite selecionar arquivos, mas a API admite apenas lista vazia. Falta armazenamento e recuperação autorizados. |
| Perfil pedagógico do aluno | Parcialmente implementada | Nome e acompanhamento reais. O DTO usa matrícula acadêmica vazia e atipicidade genérica. |
| Conversas, recomendações e painel inteligente | Pendente | Páginas informativas ou em construção, sem módulos de API correspondentes. |
| Administração e provisionamento profissional pela interface | Pendente | A conta admin autentica, mas o painel é uma página em construção. Contas de demonstração são provisionadas pelo seed. |

**Mocks e caminhos legados.** O painel do aluno retorna o resultado da API antes do ramo condicionado a `VITE_USE_MOCK`. Os serviços de progresso, resposta, feedback e notificações mantêm ramos locais desativados por constantes. O formulário de execução ainda descreve limites de anexos de demonstração. A página isolada “Solicitar ajustes” está em construção, embora a decisão seja implementada na revisão. A presença desses arquivos não invalida a evidência do fluxo textual real.

## Plano por prioridade

| Prioridade e momento | Responsável sugerido | Ação | Critério de conclusão |
|---|---|---|---|
| P0 · antes de compartilhar a entrega | Integração e QA | Revisar o conjunto de alterações, retirar o ambiente local do rastreamento preservando a cópia local, selecionar backend, migrations, lockfiles, teste e helper, e criar uma referência de entrega. | Checkout limpo da referência reproduz o build, os 24 testes de API e os 6 de navegador em ambiente fictício. |
| P0 · antes de usar dados reais | Operação e backend | Provisionar segredos independentes por ambiente, substituir a credencial de banco de exemplo, sanear o log de erro do cliente e separar contas demo da implantação. | Nenhum segredo de implantação no repositório, bundle ou logs. A aplicação inicia com configurações próprias de homologação. |
| P0 · antes de publicar | Frontend e backend | Triar os alertas de dependências, aplicar correções compatíveis em branch dedicada e registrar riscos residuais. | Auditorias de árvore completa e de execução repetidas. Alertas altos corrigidos ou acompanhados de análise de aplicabilidade, responsável e prazo. Regressão aprovada. |
| P0 · antes do piloto | Produto, backend e QA | Definir alcance por escola, diretório, curadoria e acesso após desmatrícula. Garantir transições consistentes de conclusão, resposta e feedback e resolver aplicações sobrepostas. | Política aprovada. Testes com dois professores e dois alunos confirmam o isolamento, o período, as retentativas e o estado final esperado. |
| P1 · homologação | Engenharia e operação | Automatizar build, lint e E2E do cliente junto ao CI de backend. Configurar HTTPS, origem, segredos, proxy, monitoramento e backup. Ensaiar recuperação e reversão com banco descartável. | Pipeline reproduzível, restauração verificada, checklist de publicação e rollback ensaiado. |
| P1 · apresentação do TCC | Equipe do TCC e QA | Congelar a versão demonstrada, usar contas fictícias, ensaiar a sequência dos três perfis e preparar capturas sem credenciais. Incluir arquitetura, DER e limitações no roteiro. | Apresentação reproduzida em outra máquina a partir da mesma referência. Mostrar a versão distribuída, a retomada, o feedback e o aviso lido. |
| P1 · experiência do piloto | Frontend e equipe pedagógica | Alinhar controles de anexos e textos de demonstração ao contrato real. Testar acessibilidade, navegação por teclado, mensagens de falha e armazenamento em computador compartilhado. | Fluxo disponível pode ser concluído sem mouse e comunica erros de gravação. Recursos pendentes ficam identificados na apresentação. |
| P2 · expansão | Produto e engenharia | Priorizar anexos seguros, avisos profissionais, gestão de conta e administração. Definir separadamente o valor pedagógico de conversas e recomendações. Avaliar paginação de listas conforme volume. | Cada funcionalidade tem contrato, autorização, persistência, aceitação pedagógica e regressão próprios antes de entrar na matriz como validada. |

## Backlog registrado na etapa 3K

| Item | Situação e causa | Encaminhamento |
|---|---|---|
| Turma por distribuição no painel do aluno | O cartão distingue duas distribuições da mesma atividade apenas por Início e Prazo. `GET /api/aluno/painel` não devolve o nome da turma de cada aplicação, só a turma atual do aluno. Se duas distribuições tiverem os mesmos prazos, os cartões ficam idênticos. | Incluir a turma de cada aplicação na resposta do painel e exibi-la no cartão. Exige alteração no servidor e no contrato (`docs/api-contract.md`). |
| Aviso do `pg` em `GET /api/aluno/painel` | O aviso de depreciação do `pg` 8.23.1 (“client.query() when the client is already executing a query”) é emitido quando há três ou mais consultas simultâneas no mesmo cliente da transação. O painel faz um `findMany` de aplicações com quatro relações no `select` (versão, professor, progressos, feedbacks), e o Prisma 7 as carrega em paralelo; duas consultas ficam enfileiradas. Em ensaio de leitura no banco de teste, o formato atual gerou duas consultas em fila e o aviso. Com duas relações no `select` não houve aviso, e a variante sequencial (aplicações com versão e professor, depois progressos e feedbacks filtrados por `aplicacaoId`) também não. Nenhuma alteração foi aplicada ao servidor. | Aplicar a variante sequencial à rota do painel, com teste de integração que observe o aviso. O ensaio e os registros de consulta ficam na pasta temporária da etapa (`k3/experimento-painel.mts`, `k3/pg-*.log`), que não é durável. A hipótese anterior, de que o aviso vinha de `GET /api/turmas`, foi descartada, e o teste preparado para ela (`item7-teste-pendente.diff`) não deve ser reutilizado. |

A auditoria atualizou documentação e consultou o catálogo do PostgreSQL em leitura para conferir o DER. Mudanças de arquitetura, rotação de credenciais, alterações do índice Git e migrações ficam para execução autorizada em etapa própria.
