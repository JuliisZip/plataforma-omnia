# Fase 4 — Gerenciamento de materiais e anexos

Proposta preliminar de produto, motivada pela homologação manual. O editor atual permite salvar sem anexos e informa que o upload está pendente. A implementação começa após a certificação independente da interface administrativa e aprovação específica do DER, armazenamento e dependências. O SQL abaixo é material de revisão. As dez migrações existentes continuam sendo a base.

## Jornada e contratos propostos

O professor salva o rascunho para obter a versão, escolhe um ou vários arquivos e acompanha cada transferência. Arrastar é opcional. Cada linha apresenta nome, formato, tamanho, progresso dos bytes, estado da verificação, sucesso ou erro e ação de repetir. Enviar todos os bytes ainda deixa o arquivo em verificação. Repetir usa a mesma chave de operação. Remover exige confirmação com nome e devolve o foco à lista. Uma atividade com zero anexos segue o fluxo atual. Submeter rascunho com transferência ou inspeção pendente exige aguardar ou remover o item. Versão submetida congela o conjunto, inclusive texto alternativo. Alterar material exige nova versão em rascunho e nova curadoria. Distribuições anteriores continuam referindo a versão original.

| Contexto e endpoint proposto | Acesso e resultado |
|---|---|
| GET /api/versoes/:v/anexos | Autor com vínculo ativo na escola ou psicólogo com designação vigente para essa versão. Lista metadados pedagógicos, sem caminho físico. |
| POST /api/versoes/:v/anexos | Somente autor autorizado em rascunho. Multipart com um arquivo e chave UUID por tentativa lógica. O cliente divide a seleção múltipla em envios individuais. 201 criado, repetição idêntica retorna estado existente, 409 se chave reutilizada com conteúdo diferente. |
| PATCH ou DELETE /api/versoes/:v/anexos/:id | Mesmo autor, mesmo rascunho. Editar descrição alternativa ou marcar remoção. Estado incompatível retorna 409. |
| GET /api/versoes/:v/anexos/:id/conteudo | Autor ou revisor autorizado, após checagem da versão, contexto e estado liberado. |
| GET /api/minhas-aplicacoes/:ap/anexos e /:id/conteudo | Aluno destinatário com período de matrícula vigente, aplicação não revogada e versão exata da distribuição. Revalidar a cada leitura. |
| Publicação e cópia existentes | Estender a confirmação para escolher cada arquivo, direitos e versão dos termos. Cópia permitida cria rascunho local atribuído, anexo local independente e registro de origem no mesmo ato lógico. |
| GET /api/biblioteca/:pub/anexos e /:id/conteudo | Professor ou aluno habilitado à biblioteca, inclusive de outra escola. Apenas seleção autorizada do episódio ativo. Conferir separadamente o direito de download. |

Sessão ausente recebe 401. Recurso fora do escopo recebe 404 uniforme. Formato inválido recebe 415, limite de bytes 413, conflito de quantidade ou estado 409. Psicólogo substituído perde o acesso operacional. Administrador institucional mantém somente as atribuições existentes. Não herda leitura de arquivos privados. A listagem e o download usam a mesma política no servidor.

## Direitos e publicação

Por padrão cada anexo fica privado. Antes da publicação o titular confirma direitos de distribuição, ausência de dados pessoais ou escolares e crédito autorizado. Inspeção de malware não valida privacidade nem titularidade. Material com dúvida fica fora da publicação. Leitura permite apresentação segura; download concede oferta explícita do original; cópia/adaptação autoriza incorporação no rascunho de outra escola, dentro dos termos do episódio. O navegador recebe bytes para exibir conteúdo e não pode impedir cópias pessoais tecnicamente. Se a política exigir não entregar o original para leitura, oferecer somente uma representação segura aprovada ou excluir esse formato do modo leitura. Retirada/suspensão bloqueia listagem e novos acessos pela biblioteca imediatamente; uma transferência concluída não é recuperável. Uma cópia já autorizada mantém seus bytes privados, crédito e termos fixados. Em suspeita de ameaça, quarentenar também objetos afetados e revisar cópias por proveniência. Republicação de derivados permanece fora do escopo. Leitura global continua sem progresso escolar.

## DER e proposta exata da décima primeira migração

Uma versão possui zero a cinco anexos ativos. Cada item tem seu próprio objeto privado imutável e uma escola; não se propõe deduplicação entre escolas. Uma publicação seleciona zero ou mais itens da própria versão por tabela associativa. Um anexo derivado referencia a concessão específica e a atividade derivada registrada em biblioteca_origens. O serviço de cópia verifica sob transação a atividade da versão destino, escola e episódio. As chaves compostas adicionais sustentam as FKs. O slot inteiro garante o teto mesmo com envios simultâneos; cinco itens de até 10.000.000 bytes implicam até 50.000.000 bytes por versão. Confirmar MB decimal na interface.

```sql
BEGIN;
ALTER TABLE atividade_versoes ADD UNIQUE (instituicao_id,atividade_id,id);
ALTER TABLE biblioteca_publicacoes ADD UNIQUE (id, escola_origem, versao_origem);
ALTER TABLE biblioteca_origens ADD UNIQUE (atividade_derivada, escola_destino, publicacao_id);
CREATE TABLE versao_anexos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 escola uuid NOT NULL, versao uuid NOT NULL, operacao uuid NOT NULL,
 objeto uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 5),
 nome text NOT NULL CHECK (length(nome) BETWEEN 1 AND 180),
 mime text NOT NULL CHECK (mime IN ('application/pdf','image/png','image/jpeg','text/plain')),
 bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 10000000),
 sha256 bytea NOT NULL CHECK (octet_length(sha256)=32),
 alternativo text CHECK (length(alternativo) BETWEEN 1 AND 1000),
 estado text NOT NULL CHECK (estado IN ('quarentena','liberado','bloqueado')),
 criado_em timestamptz NOT NULL DEFAULT now(), removido_em timestamptz,
 CHECK (removido_em IS NULL OR removido_em >= criado_em),
 FOREIGN KEY (escola,versao) REFERENCES atividade_versoes(instituicao_id,id) ON DELETE RESTRICT,
 UNIQUE (escola,versao,id), UNIQUE (versao,operacao)
);
CREATE UNIQUE INDEX versao_anexos_slots ON versao_anexos(versao,slot) WHERE removido_em IS NULL;
CREATE INDEX versao_anexos_inspecao ON versao_anexos(estado,criado_em) WHERE estado='quarentena';
CREATE TABLE biblioteca_anexo_direitos (
 publicacao uuid NOT NULL, escola uuid NOT NULL, versao uuid NOT NULL, anexo uuid NOT NULL,
 credito text NOT NULL CHECK (btrim(credito)<>''),
 termos text NOT NULL CHECK (btrim(termos)<>''),
 download boolean NOT NULL, copia boolean NOT NULL,
 autorizado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (publicacao,anexo), UNIQUE (publicacao,anexo,copia),
 FOREIGN KEY (publicacao,escola,versao) REFERENCES biblioteca_publicacoes(id,escola_origem,versao_origem),
 FOREIGN KEY (escola,versao,anexo) REFERENCES versao_anexos(escola,versao,id)
);
CREATE TABLE anexo_proveniencias (
 destino uuid PRIMARY KEY, escola_destino uuid NOT NULL, atividade_destino uuid NOT NULL, versao_destino uuid NOT NULL,
 publicacao uuid NOT NULL, origem uuid NOT NULL, copia boolean NOT NULL DEFAULT true CHECK (copia),
 FOREIGN KEY (escola_destino,versao_destino,destino) REFERENCES versao_anexos(escola,versao,id),
 FOREIGN KEY (escola_destino,atividade_destino,versao_destino) REFERENCES atividade_versoes(instituicao_id,atividade_id,id),
 FOREIGN KEY (atividade_destino,escola_destino,publicacao)
 REFERENCES biblioteca_origens(atividade_derivada,escola_destino,publicacao_id),
 FOREIGN KEY (publicacao,origem,copia) REFERENCES biblioteca_anexo_direitos(publicacao,anexo,copia)
);
CREATE INDEX anexo_proveniencias_origem ON anexo_proveniencias(publicacao,origem);
COMMIT;
```

Sem dados a preencher para o legado. Ensaiar em banco vazio e base fictícia com dez migrações, comparar contagens e catálogo (FKs, índices parciais, colunas geradas e constraints históricas), revisar SQL Prisma manualmente. Medir locks dos UNIQUE nas tabelas existentes antes de implantação. Escritas sob bloqueio da versão compartilhado com submissão; publicação, retirada e cópia serializam no episódio. No mesmo ato verificar versão aprovada, escopo e direito global de cópia do episódio além da concessão individual. Novas versões nunca editam objetos históricos. Em reversão desabilitar rotas e escrita, preservar tabelas e objetos, restaurar em instância separada se necessário.

## Armazenamento, integridade e operação

Interface mínima de armazenamento privado com gravar temporário, promover, ler e remover. Desenvolvimento usa diretório privado fora da árvore pública e do Git, testes usam área efêmera exclusiva e produção pode usar adaptador de objetos privados. Separar raízes, chaves e identidades por ambiente. O único endereço entregue aponta ao backend autenticado. Gerar a chave física no servidor; rejeitar separadores, controles e nomes ambíguos, usar nome limpo apenas para exibição. Proibir execução no volume, seguir menor privilégio e impedir links simbólicos. Entregar com tipo validado, nosniff, cache privado sem armazenamento e Content-Disposition seguro. Para prévia usar origem isolada/representação segura; TXT escapado, imagem decodificada com limites de dimensões, PDF sem prévia ativa até homologação.

Aplicar no cliente e no servidor a lista PDF, PNG, JPEG e TXT e limites de tamanho/quantidade. No servidor contar bytes durante streaming independentemente de Content-Length, verificar assinatura e decodificação, PDF estruturalmente válido, TXT UTF-8 sem binário ou conteúdo ativo identificável. Rejeitar executáveis, scripts, HTML, SVG e compactados, inclusive renomeados. Extensão, MIME declarado e hash isoladamente não garantem segurança. Quarentena fechada por padrão até verificação por ferramenta local aprovada; erro ou indisponibilidade do verificador mantém bloqueio. Propor parser multipart streaming com limites, identificador/decodificador de formatos e scanner local com assinaturas atualizáveis. Avaliar licenças, manutenção, memória e compatibilidade com Node antes de aprovar pacotes. Sem downloads de dependências nesta fase.

Reservar quota temporária por usuário/escola e global, limitar paralelismo, duração e espaço livre; limites operacionais devem ser definidos com capacidade real. Calcular SHA-256 durante recepção. Temporário não é servido. Após inspeção, promover para chave imutável e liberar no banco somente após confirmar gravação e hash. Em falha parcial, conservar quarentena e reconciliar por chave. Serviço periódico expira uploads interrompidos e apaga apenas temporários ou órfãos comprovados, após carência e segunda verificação. Dados históricos e cópias autorizadas têm retenção própria. Auditar ator interno, operação, IDs, resultado e instante; omitir conteúdo, caminhos, tokens e nomes de arquivo nos logs.

Backup coordenado: pausar escrita e coleta de órfãos, capturar PostgreSQL e objetos no mesmo ponto lógico, gerar manifesto de IDs, tamanho e hash, cifrar e proteger as duas partes. Restaurar ambas em ambiente separado, comparar manifesto, verificar ausência de referências quebradas e repetir leitura autorizada e bloqueios; aprovar retenção e metas de recuperação após medição.

## Aceite, acessibilidade e ordem dos ensaios

1. Validar DER, direitos e armazenamento. Em teste vazio e legado, preservar integridade e obter zero anexos antigos. Testar FKs cruzadas, dois envios concorrentes ao quinto slot, repetição idempotente e corrida com submissão.
2. Implementar armazenamento privado e filtros; ensaiar PDF, PNG, JPEG e TXT sintéticos, conteúdo disfarçado, limites exatos e um byte acima, cancelamento, repetição, scanner indisponível, falta de espaço e recuperação após falha. Objeto bloqueado jamais deve chegar ao navegador.
3. Professor cria sem anexo, envia múltiplos, remove após confirmação, recarrega e consulta estado. Psicólogo designado consulta; substituído perde acesso. Nova versão exige nova revisão e a distribuição anterior preserva o material original.
4. Aluno acessa somente a versão recebida; revogação ou encerramento impede novo acesso, inclusive com sessão aberta. Ensaiar dois alunos, duas escolas e administrador sem privilégio pedagógico.
5. Publicar somente subconjunto autorizado, conferir leitura/download/cópia por direito, crédito, nova curadoria da cópia e retirada/suspensão com sessão aberta. Demonstrar ausência de progresso global, preservação histórica e recuperação por backup.
6. Playwright e axe nos três temas, 320 pixels CSS, fonte Muito grande e espaçamento ampliado. Seleção por teclado com input rotulado; arrastar apenas como alternativa. Progresso por item com nome e valor, anúncios moderados, erros associados ao item, foco previsível e confirmação de remoção. Solicitar texto alternativo para imagens pedagógicas e descrição equivalente quando a imagem contiver texto essencial. Complementar com leitor de tela e inspeção humana de PDFs e materiais enviados.
7. Executar regressão integral da fase 3 e fases anteriores. Critérios de liberação incluem zero leitura indevida nos cenários, histórico preservado e restauração verificável. Homologação acadêmica, segurança do conteúdo e acessibilidade dos materiais exigem avaliação própria.

Decisões pendentes: aprovar SQL e semântica de MB, termos e direitos por arquivo, limites operacionais e retenção, scanner e dependências, armazenamento inicial e forma de apresentação segura dos PDFs. A entrega administrativa será consolidada separadamente.

## Revisão para aprovação após a fase administrativa

A minuta acima propõe três tabelas. Recomendação para o protótipo: busboy 1.6.0 para multipart em fluxo com limites explícitos e ClamAV 1.4.7 LTS como processo isolado, com atualização de assinaturas e leitura em quarentena. Node fornece crypto e fs para hash, UUID e escrita privada. Nenhum desses componentes foi instalado para anexos. Antes de habilitar PDF e imagens, homologar um verificador estrutural em sandbox para cada formato e fixar a respectiva versão corrigida; um resultado negativo do antivírus não substitui essa verificação. Aprovar essa seleção técnica antes de liberar formatos. O ambiente de desenvolvimento pode começar com teto piloto de 1 GB por instituição e duas transferências simultâneas por usuário, reservando bytes antes da escrita. Valores de produção dependem de medição e aprovação. Revalidar versões e avisos de segurança na data da implementação. [busboy](https://www.npmjs.com/package/busboy) · [ClamAV 1.4.7](https://blog.clamav.net/2026/11/clamav-155-147-security-patch-release.html).
