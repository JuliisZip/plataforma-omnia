# Fase 4 — Gerenciamento de materiais e anexos

Proposta preliminar de produto, motivada pela homologação manual. O editor atual permite salvar sem anexos e informa que o upload está pendente. A implementação começa após a certificação independente da interface administrativa e aprovação específica do DER, armazenamento e dependências. O SQL abaixo é material de revisão: não foi aplicado a nenhum banco do projeto. As dez migrações existentes continuam sendo a base e não são alteradas.

## Jornada e contratos propostos

O professor salva o rascunho para obter a versão, escolhe um ou vários arquivos e acompanha cada transferência. Arrastar é opcional. Cada linha apresenta nome, formato, tamanho, progresso dos bytes, estado da verificação, sucesso ou erro e ação de repetir. Enviar todos os bytes ainda deixa o arquivo em verificação. Repetir usa a mesma chave de operação. Remover exige confirmação com nome e devolve o foco à lista. Uma atividade com zero anexos segue o fluxo atual. Enviar para curadoria exige que todo anexo ativo esteja liberado e que toda imagem tenha texto alternativo; caso contrário a interface orienta aguardar, corrigir ou remover o item. Versão submetida congela o conjunto, inclusive texto alternativo. Alterar material exige nova versão em rascunho e nova curadoria. Distribuições anteriores continuam referindo a versão original.

Upload e mudança de versão (A1): o upload fica vinculado à versão informada na URL. Como `editar` cria nova versão a cada salvamento e o G1 só aceita anexo na versão mais recente em rascunho, a interface bloqueia "Salvar" enquanto houver transferência em andamento ou aguardando confirmação. Se ainda assim o servidor recusar por versão desatualizada (outra aba, outro dispositivo), a resposta é 409 `VERSAO_DESATUALIZADA` com o ID da versão atual, e o cliente repete o envio para a versão atual com a mesma chave de operação. A unicidade é por `(versao_id, operacao)`, portanto a mesma chave vale na versão nova; se o item já tinha sido confirmado na versão anterior e herdado pela nova (a herança copia `operacao`), a repetição encontra o item herdado e devolve o estado existente sem novo armazenamento.

| Contexto e endpoint proposto | Acesso e resultado |
|---|---|
| GET /api/versoes/:v/anexos | Autor com vínculo ativo na escola ou psicólogo com designação vigente para essa versão. Lista metadados pedagógicos, sem caminho físico. |
| POST /api/versoes/:v/anexos | Somente autor autorizado na versão mais recente, em rascunho. Multipart com um arquivo e chave UUID por tentativa lógica. O cliente divide a seleção múltipla em envios individuais. O servidor verifica a versão antes de receber os bytes e de novo ao confirmar (G1). 201 criado; repetição com a mesma chave e o mesmo SHA-256 devolve o estado existente; 409 `OPERACAO_REUTILIZADA` se a chave vier com conteúdo diferente; 409 `VERSAO_DESATUALIZADA` com `{ versaoAtual }` se a versão deixou de ser a mais recente ou saiu de rascunho, e o cliente repete na versão atual com a mesma chave. |
| PATCH ou DELETE /api/versoes/:v/anexos/:id | Mesmo autor, mesmo rascunho mais recente. Editar descrição alternativa ou marcar remoção. Estado incompatível retorna 409 (`VERSAO_DESATUALIZADA` com `{ versaoAtual }` quando for o caso). |
| GET /api/versoes/:v/anexos/:id/conteudo | Autor ou revisor autorizado, após checagem da versão, contexto e objeto liberado. |
| GET /api/minhas-aplicacoes/:ap/anexos e /:id/conteudo | Aluno destinatário com período de matrícula vigente, aplicação não revogada e versão exata da distribuição. Revalidar a cada leitura. Item cujo objeto não está liberado aparece como "indisponível", sem link; o conteúdo responde 409 `ANEXO_INDISPONIVEL`. |
| POST /api/aplicacoes (existente) | Nova distribuição de versão com algum anexo ativo não liberado é recusada com 409 `ANEXO_INDISPONIVEL` (A2). Distribuições já feitas continuam válidas para o restante do material. |
| Publicação e cópia existentes | Estender a confirmação para escolher cada arquivo, direitos e versão dos termos. Cópia permitida cria rascunho local atribuído, anexo local independente (objeto físico próprio da escola destino, ver "Cópia pela biblioteca") e registro de origem no mesmo ato lógico. |
| GET /api/biblioteca/:pub/anexos e /:id/conteudo | Professor ou aluno habilitado à biblioteca, inclusive de outra escola. Apenas seleção autorizada do episódio ativo. Conferir separadamente o direito de download. |

Sessão ausente recebe 401. Recurso fora do escopo recebe 404 uniforme. Formato inválido recebe 415, limite de bytes 413, conflito de quantidade, cota ou estado 409, anexo sem texto alternativo na submissão 422. Psicólogo substituído perde o acesso operacional. Administrador institucional mantém somente as atribuições existentes. Não herda leitura de arquivos privados. A listagem e o download usam a mesma política no servidor. Objeto em quarentena, bloqueado ou expurgado nunca é entregue.

## Direitos e publicação

Por padrão cada anexo fica privado. Antes da publicação o titular confirma direitos de distribuição, ausência de dados pessoais ou escolares e crédito autorizado. Inspeção de malware não valida privacidade nem titularidade. Material com dúvida fica fora da publicação. Somente anexos com objeto liberado podem ser selecionados. Leitura permite apresentação segura; download concede oferta explícita do original; cópia/adaptação autoriza incorporação no rascunho de outra escola, dentro dos termos do episódio. O navegador recebe bytes para exibir conteúdo e não pode impedir cópias pessoais tecnicamente. Se a política exigir não entregar o original para leitura, oferecer somente uma representação segura aprovada ou excluir esse formato do modo leitura. Retirada/suspensão bloqueia listagem e novos acessos pela biblioteca imediatamente; uma transferência concluída não é recuperável. Uma cópia já autorizada mantém seus bytes privados, crédito e termos fixados. Em ameaça confirmada (motivo `malware`, definido pelo scanner ou por operador central), bloquear também os objetos com o mesmo SHA-256, inclusive de outras instituições, e revisar cópias por proveniência. Decisão de administrador de escola nunca alcança objetos de outra instituição (ver "Propagação de bloqueio por SHA-256"). Republicação de derivados permanece fora do escopo. Leitura global continua sem progresso escolar.

## Fatos verificados nas migrações e no serviço

- Enum de status: `"StatusAtividade"` (identificador com aspas), valores `'rascunho','em_analise','ajustes_solicitados','validada','recusada'`; coluna `atividade_versoes.status` com padrão `'rascunho'` (migração `202611230001_atividades`).
- Nomes usados no SQL conferidos nas migrações: tabela `instituicoes` (`202611280002_instituicoes`); `atividades.ultima_versao`, `atividade_versoes.numero` e `atividade_versoes.enviada_em` (`202611230001_atividades`), todos criados com aspas e em minúsculas, portanto equivalentes aos nomes sem aspas.
- `impedir_mutacao_biblioteca()` (migração `202611300001_biblioteca_global`): gatilho `BEFORE UPDATE OR DELETE ... FOR EACH ROW` ligado a `biblioteca_publicacoes` e `biblioteca_origens`. Só permite em `biblioteca_publicacoes` o UPDATE que preenche `retirada_em`; nas demais tabelas sempre lança exceção, com SQLSTATE genérico `P0001`. Não cobre TRUNCATE.
- `atividade_versoes(instituicao_id,id)` já é UNIQUE (migração `202611280002_instituicoes`). Não há gatilho de imutabilidade em `atividade_versoes`.
- `editar` (`atividades.service.ts`) cria nova versão sem informar status, portanto `'rascunho'`, inclusive quando a versão atual já é rascunho; a anterior permanece `'rascunho'`, mas deixa de ser a mais recente. `reenviar` cria a nova versão diretamente com `status: 'em_analise'`. Ambos rodam sob `locked()`, que bloqueia a linha de `atividades` com `FOR UPDATE`.
- Caminhos que tiram uma versão de `'rascunho'` por UPDATE: somente `enviar` (`atividades.service.ts`, `status: 'em_analise'`). `decidir` muda `em_analise` para a decisão; `reenviar` e os fixtures (`server/scripts/biblioteca-e2e.mjs`, `server/scripts/turmas-e2e.mjs`, `server/tests/atividades.integration.test.ts`, `server/tests/revogacao.integration.test.ts`) gravam versões já em `validada` ou `em_analise` por INSERT. O G3 é gatilho de UPDATE e não as afeta; uma versão inserida fora de rascunho também não pode receber anexos (G1), portanto não há como contorná-lo por INSERT.
- Papel da aplicação: `DATABASE_URL` usa o papel `omnia`, o mesmo `POSTGRES_USER` do `docker-compose.yml`. No banco local verificado, `omnia` é superusuário e dono de todas as tabelas do schema `public`.
- `notificacoes` tem `tipo` texto livre (sem CHECK), `usuario_id`, `atividade_id`, `instituicao_id`, `titulo`, `mensagem`: a notificação de A2 não exige mudança de schema. Chaves estrangeiras (migrações `202611260001_aplicacoes` e `202611280002_instituicoes`): `notificacoes_usuario_id_fkey` → `usuarios(id)` ON DELETE CASCADE ON UPDATE CASCADE; `notificacoes_instituicao_id_fkey` → `instituicoes(id)`; `notificacoes_instituicao_id_atividade_id_fkey` → `atividades(instituicao_id, id)`; `notificacoes_instituicao_id_aplicacao_id_usuario_id_fkey` → `aplicacao_alunos(instituicao_id, aplicacao_id, aluno_id)`; as três últimas sem ação (NO ACTION). Inserir notificação com `atividade_id` toma `FOR KEY SHARE` na linha de `atividades`.
- Hoje notificações só são criadas em `POST /api/aplicacoes` (`aplicacoes.routes.ts`, `tx.notificacao.createMany`), na mesma transação da requisição que cria a aplicação.
- `locked()` trava `atividades` com `FOR UPDATE` (não `FOR NO KEY UPDATE`). `FOR UPDATE` conflita com o `FOR KEY SHARE` das verificações de FK; por isso uma transação que trava um objeto e depois insere notificação referenciando a atividade pode formar ciclo com `editar` (ver "Ordem de travas").

Consequências para o desenho: (a) o anexo só pode mudar na versão mais recente (`numero = atividades.ultima_versao`); (b) `reenviar` precisa criar a versão em rascunho, herdar os anexos e só então passar a `em_analise` na mesma transação (ver "Herança entre versões").

## DER

```
instituicoes ─< anexo_objetos (bytes, hash, estado de inspeção; 1 objeto físico por linha)
                     │
atividades ─< atividade_versoes ─< versao_anexos >───┘   (0..5 ativos por versão; herdado_de → versao_anexos)
                     │                   │
                     │                   ├─< biblioteca_anexo_direitos >─ biblioteca_publicacoes
                     │                   └─< anexo_proveniencias ──────── biblioteca_origens
                     └────────────────────────────────┘
```

Separar `anexo_objetos` de `versao_anexos` permite que o estado de inspeção mude (inclusive liberado → bloqueado) sem tocar nas linhas históricas de versão, e que várias versões da mesma atividade referenciem o mesmo objeto. Total: 24 tabelas hoje, 28 após a possível 11ª migração.

## Proposta exata da décima primeira migração (não aplicar ao projeto)

Uma versão possui zero a cinco anexos ativos. O slot inteiro garante o teto mesmo com envios simultâneos; cinco itens de até 10.000.000 bytes implicam até 50.000.000 bytes por versão. MB é decimal (decisão de 04/12/2026): a interface mostra "10 MB" para 10.000.000 bytes e "50 MB" para o total da versão. Cada regra dos gatilhos lança um SQLSTATE próprio da classe `OM` (ver "Códigos de erro").

```sql
BEGIN;

-- Pré-requisitos das FKs compostas (nomes explícitos)
ALTER TABLE atividade_versoes
  ADD CONSTRAINT atividade_versoes_inst_ativ_id_key UNIQUE (instituicao_id, atividade_id, id);
ALTER TABLE biblioteca_publicacoes
  ADD CONSTRAINT biblioteca_publicacoes_id_origem_key UNIQUE (id, escola_origem, versao_origem);
ALTER TABLE biblioteca_origens
  ADD CONSTRAINT biblioteca_origens_deriv_dest_pub_key UNIQUE (atividade_derivada, escola_destino, publicacao_id);

-- Objeto físico privado de uma instituição; estado de inspeção mutável sob regras
CREATE TABLE anexo_objetos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instituicao_id uuid NOT NULL REFERENCES instituicoes(id) ON DELETE RESTRICT,
  mime text NOT NULL CHECK (mime IN ('application/pdf','image/png','image/jpeg','text/plain')),
  bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 10000000),
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  estado text NOT NULL DEFAULT 'quarentena'
    CHECK (estado IN ('quarentena','liberado','bloqueado','expurgado')),
  motivo text CHECK (motivo IN ('malware','formato_invalido','inspecao_falhou',
                                'prazo_expirado','revisao_manual','retencao')),
  tentativas smallint NOT NULL DEFAULT 0 CHECK (tentativas BETWEEN 0 AND 10),
  lease_token uuid, lease_ate timestamptz,
  prazo_inspecao timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  criado_em timestamptz NOT NULL DEFAULT now(),
  inspecionado_em timestamptz, expurgado_em timestamptz,
  CONSTRAINT anexo_objetos_lease_par CHECK ((lease_token IS NULL) = (lease_ate IS NULL)),
  CONSTRAINT anexo_objetos_lease_quarentena CHECK (estado = 'quarentena' OR lease_token IS NULL),
  CONSTRAINT anexo_objetos_motivo CHECK ((estado IN ('bloqueado','expurgado')) = (motivo IS NOT NULL)),
  CONSTRAINT anexo_objetos_expurgo CHECK ((estado = 'expurgado') = (expurgado_em IS NOT NULL)),
  CONSTRAINT anexo_objetos_inst_id_key UNIQUE (instituicao_id, id)
);
CREATE INDEX anexo_objetos_fila ON anexo_objetos (prazo_inspecao) WHERE estado = 'quarentena';
CREATE INDEX anexo_objetos_sha256 ON anexo_objetos (sha256);
CREATE INDEX anexo_objetos_cota ON anexo_objetos (instituicao_id) WHERE estado <> 'expurgado';

-- Item de uma versão; histórico, nunca apagado
CREATE TABLE versao_anexos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instituicao_id uuid NOT NULL,
  versao_id uuid NOT NULL,
  objeto_id uuid NOT NULL,
  operacao uuid NOT NULL,
  herdado_de uuid,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 5),
  nome text NOT NULL CHECK (length(nome) BETWEEN 1 AND 180),
  alternativo text CHECK (length(btrim(alternativo)) BETWEEN 1 AND 1000),
  criado_em timestamptz NOT NULL DEFAULT now(),
  removido_em timestamptz,
  CONSTRAINT versao_anexos_remocao CHECK (removido_em IS NULL OR removido_em >= criado_em),
  CONSTRAINT versao_anexos_versao_fkey FOREIGN KEY (instituicao_id, versao_id)
    REFERENCES atividade_versoes (instituicao_id, id) ON DELETE RESTRICT,
  CONSTRAINT versao_anexos_objeto_fkey FOREIGN KEY (instituicao_id, objeto_id)
    REFERENCES anexo_objetos (instituicao_id, id) ON DELETE RESTRICT,
  CONSTRAINT versao_anexos_inst_versao_id_key UNIQUE (instituicao_id, versao_id, id),
  CONSTRAINT versao_anexos_inst_id_objeto_key UNIQUE (instituicao_id, id, objeto_id),
  CONSTRAINT versao_anexos_operacao_key UNIQUE (versao_id, operacao),
  -- herança: mesma instituição e mesmo objeto físico
  CONSTRAINT versao_anexos_heranca_fkey FOREIGN KEY (instituicao_id, herdado_de, objeto_id)
    REFERENCES versao_anexos (instituicao_id, id, objeto_id) ON DELETE RESTRICT,
  CONSTRAINT versao_anexos_heranca_propria CHECK (herdado_de IS DISTINCT FROM id)
);
CREATE UNIQUE INDEX versao_anexos_slot_ativo ON versao_anexos (versao_id, slot) WHERE removido_em IS NULL;
CREATE UNIQUE INDEX versao_anexos_objeto_ativo ON versao_anexos (versao_id, objeto_id) WHERE removido_em IS NULL;
CREATE INDEX versao_anexos_objeto ON versao_anexos (objeto_id);

-- Direitos por arquivo em uma publicação
CREATE TABLE biblioteca_anexo_direitos (
  publicacao_id uuid NOT NULL,
  escola_origem uuid NOT NULL,
  versao_origem uuid NOT NULL,
  anexo_id uuid NOT NULL,
  credito text NOT NULL CHECK (btrim(credito) <> ''),
  termos text NOT NULL CHECK (btrim(termos) <> ''),
  download boolean NOT NULL,
  copia boolean NOT NULL,
  autorizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT biblioteca_anexo_direitos_pkey PRIMARY KEY (publicacao_id, anexo_id),
  CONSTRAINT biblioteca_anexo_direitos_copia_key UNIQUE (publicacao_id, anexo_id, copia),
  CONSTRAINT biblioteca_anexo_direitos_pub_fkey FOREIGN KEY (publicacao_id, escola_origem, versao_origem)
    REFERENCES biblioteca_publicacoes (id, escola_origem, versao_origem) ON DELETE RESTRICT,
  CONSTRAINT biblioteca_anexo_direitos_anexo_fkey FOREIGN KEY (escola_origem, versao_origem, anexo_id)
    REFERENCES versao_anexos (instituicao_id, versao_id, id) ON DELETE RESTRICT
);

-- Origem de um anexo copiado pela biblioteca
CREATE TABLE anexo_proveniencias (
  anexo_destino uuid PRIMARY KEY,
  escola_destino uuid NOT NULL,
  atividade_destino uuid NOT NULL,
  versao_destino uuid NOT NULL,
  publicacao_id uuid NOT NULL,
  anexo_origem uuid NOT NULL,
  copia boolean NOT NULL DEFAULT true CHECK (copia),
  CONSTRAINT anexo_proveniencias_destino_fkey FOREIGN KEY (escola_destino, versao_destino, anexo_destino)
    REFERENCES versao_anexos (instituicao_id, versao_id, id) ON DELETE RESTRICT,
  CONSTRAINT anexo_proveniencias_versao_fkey FOREIGN KEY (escola_destino, atividade_destino, versao_destino)
    REFERENCES atividade_versoes (instituicao_id, atividade_id, id) ON DELETE RESTRICT,
  CONSTRAINT anexo_proveniencias_origem_atividade_fkey FOREIGN KEY (atividade_destino, escola_destino, publicacao_id)
    REFERENCES biblioteca_origens (atividade_derivada, escola_destino, publicacao_id) ON DELETE RESTRICT,
  CONSTRAINT anexo_proveniencias_direito_fkey FOREIGN KEY (publicacao_id, anexo_origem, copia)
    REFERENCES biblioteca_anexo_direitos (publicacao_id, anexo_id, copia) ON DELETE RESTRICT
);
CREATE INDEX anexo_proveniencias_origem ON anexo_proveniencias (publicacao_id, anexo_origem);

-- G1: item de versão só muda na versão mais recente e em rascunho
CREATE FUNCTION proteger_versao_anexo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st "StatusAtividade";
  ativ uuid;
  recente boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION USING ERRCODE = 'OM001', MESSAGE = 'Anexo de versão é histórico e não pode ser apagado';
  END IF;
  -- FOR SHARE: impede que a submissão (UPDATE de status) ou nova versão
  -- (UPDATE de ultima_versao) seja confirmada entre esta leitura e a escrita.
  SELECT v.status, v.atividade_id, (v.numero = a.ultima_versao)
    INTO st, ativ, recente
    FROM atividade_versoes v
    JOIN atividades a ON a.id = v.atividade_id AND a.instituicao_id = v.instituicao_id
   WHERE v.id = NEW.versao_id AND v.instituicao_id = NEW.instituicao_id
   FOR SHARE OF v, a;
  IF st IS DISTINCT FROM 'rascunho'::"StatusAtividade" OR recente IS NOT TRUE THEN
    RAISE EXCEPTION USING ERRCODE = 'OM002', MESSAGE = 'Anexos só mudam na versão mais recente em rascunho';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.removido_em IS NOT NULL
       OR (to_jsonb(OLD) - 'alternativo' - 'removido_em')
          <> (to_jsonb(NEW) - 'alternativo' - 'removido_em') THEN
      RAISE EXCEPTION USING ERRCODE = 'OM003', MESSAGE = 'Somente descrição alternativa e remoção de item ativo podem mudar';
    END IF;
    -- Remoção: now() é o início da transação e pode anteceder criado_em de um item
    -- confirmado por outra transação depois desse início; normaliza antes da CHECK.
    IF NEW.removido_em IS NOT NULL THEN
      NEW.removido_em := greatest(NEW.removido_em, OLD.criado_em);
    END IF;
    RETURN NEW;
  END IF;
  -- INSERT: objeto utilizável (M2: nunca bloqueado nem expurgado), travado contra expurgo concorrente
  PERFORM 1 FROM anexo_objetos o
   WHERE o.instituicao_id = NEW.instituicao_id AND o.id = NEW.objeto_id
     AND o.estado IN ('quarentena','liberado')
   FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'OM004', MESSAGE = 'Objeto inexistente, bloqueado ou expurgado';
  END IF;
  IF NEW.herdado_de IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM versao_anexos o
         JOIN atividade_versoes ov ON ov.id = o.versao_id
        WHERE o.id = NEW.herdado_de AND ov.atividade_id = ativ AND ov.id <> NEW.versao_id) THEN
    RAISE EXCEPTION USING ERRCODE = 'OM005', MESSAGE = 'Herança só entre versões da mesma atividade';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER proteger_versao_anexo BEFORE INSERT OR UPDATE OR DELETE ON versao_anexos
  FOR EACH ROW EXECUTE FUNCTION proteger_versao_anexo();

-- G2: transições do objeto (liberado -> bloqueado permitido em qualquer status de versão)
CREATE FUNCTION proteger_anexo_objeto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION USING ERRCODE = 'OM006', MESSAGE = 'Objeto de anexo não pode ser apagado; use expurgo';
  END IF;
  IF (OLD.id, OLD.instituicao_id, OLD.mime, OLD.bytes, OLD.sha256, OLD.criado_em)
     IS DISTINCT FROM (NEW.id, NEW.instituicao_id, NEW.mime, NEW.bytes, NEW.sha256, NEW.criado_em) THEN
    RAISE EXCEPTION USING ERRCODE = 'OM007', MESSAGE = 'Identidade e conteúdo do objeto são imutáveis';
  END IF;
  IF OLD.estado = NEW.estado THEN
    -- em quarentena, apenas o controle do worker muda (lease, tentativas, prazo)
    IF OLD.estado = 'quarentena'
       AND (to_jsonb(OLD) - 'lease_token' - 'lease_ate' - 'tentativas' - 'prazo_inspecao')
           = (to_jsonb(NEW) - 'lease_token' - 'lease_ate' - 'tentativas' - 'prazo_inspecao') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'OM008', MESSAGE = 'Estado final do objeto não pode ser reescrito';
  END IF;
  IF (OLD.estado = 'quarentena' AND NEW.estado IN ('liberado','bloqueado'))
     OR (OLD.estado = 'liberado' AND NEW.estado = 'bloqueado') THEN
    -- Instante do bloqueio gravado pelo banco (usado na idempotência das notificações de A2)
    IF NEW.estado = 'bloqueado' THEN
      NEW.inspecionado_em := clock_timestamp();
    END IF;
    RETURN NEW;
  END IF;
  -- Expurgo: bloqueado sempre; demais só se nenhuma versão submetida, nem item
  -- ativo da versão mais recente, referenciar o objeto.
  IF NEW.estado = 'expurgado' AND (OLD.estado = 'bloqueado' OR NOT EXISTS (
       SELECT 1 FROM versao_anexos va
         JOIN atividade_versoes v ON v.id = va.versao_id
         JOIN atividades a ON a.id = v.atividade_id
        WHERE va.objeto_id = OLD.id
          AND (v.status <> 'rascunho'::"StatusAtividade"
               OR (v.numero = a.ultima_versao AND va.removido_em IS NULL)))) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION USING ERRCODE = 'OM008',
    MESSAGE = format('Transição de estado não permitida: %s -> %s', OLD.estado, NEW.estado);
END $$;
CREATE TRIGGER proteger_anexo_objeto BEFORE UPDATE OR DELETE ON anexo_objetos
  FOR EACH ROW EXECUTE FUNCTION proteger_anexo_objeto();

-- G3: portão de saída do rascunho (enviar-curadoria e reenviar)
CREATE FUNCTION exigir_anexos_prontos() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM anexo_objetos o
   WHERE (o.instituicao_id, o.id) IN (
         SELECT va.instituicao_id, va.objeto_id FROM versao_anexos va
          WHERE va.versao_id = NEW.id AND va.removido_em IS NULL)
   ORDER BY o.id
   FOR SHARE;
  IF EXISTS (
       SELECT 1 FROM versao_anexos va
         JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
        WHERE va.versao_id = NEW.id AND va.removido_em IS NULL AND o.estado <> 'liberado') THEN
    RAISE EXCEPTION USING ERRCODE = 'OM009', MESSAGE = 'Há anexo ainda não liberado';
  END IF;
  IF EXISTS (
       SELECT 1 FROM versao_anexos va
         JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
        WHERE va.versao_id = NEW.id AND va.removido_em IS NULL
          AND o.mime IN ('image/png','image/jpeg') AND va.alternativo IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE = 'OM010', MESSAGE = 'Imagem sem texto alternativo';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER exigir_anexos_prontos BEFORE UPDATE OF status ON atividade_versoes
  FOR EACH ROW WHEN (OLD.status = 'rascunho' AND NEW.status <> 'rascunho')
  EXECUTE FUNCTION exigir_anexos_prontos();

-- G4: direitos e proveniência são históricos
CREATE FUNCTION proteger_historico_anexo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'OM011', MESSAGE = 'Registro histórico de anexo protegido';
END $$;
CREATE TRIGGER proteger_anexo_direitos BEFORE UPDATE OR DELETE ON biblioteca_anexo_direitos
  FOR EACH ROW EXECUTE FUNCTION proteger_historico_anexo();
CREATE TRIGGER proteger_anexo_proveniencia BEFORE UPDATE OR DELETE ON anexo_proveniencias
  FOR EACH ROW EXECUTE FUNCTION proteger_historico_anexo();

-- G5: TRUNCATE não dispara gatilhos de linha; bloquear nas quatro tabelas novas
CREATE FUNCTION impedir_truncate_anexos() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'OM012', MESSAGE = format('TRUNCATE não permitido em %s', TG_TABLE_NAME);
END $$;
CREATE TRIGGER impedir_truncate BEFORE TRUNCATE ON anexo_objetos
  FOR EACH STATEMENT EXECUTE FUNCTION impedir_truncate_anexos();
CREATE TRIGGER impedir_truncate BEFORE TRUNCATE ON versao_anexos
  FOR EACH STATEMENT EXECUTE FUNCTION impedir_truncate_anexos();
CREATE TRIGGER impedir_truncate BEFORE TRUNCATE ON biblioteca_anexo_direitos
  FOR EACH STATEMENT EXECUTE FUNCTION impedir_truncate_anexos();
CREATE TRIGGER impedir_truncate BEFORE TRUNCATE ON anexo_proveniencias
  FOR EACH STATEMENT EXECUTE FUNCTION impedir_truncate_anexos();

-- L1: travamento único para operações em lote sobre anexo_objetos.
-- Trava em ordem crescente de id, independentemente da ordem recebida; até 100 objetos.
-- plpgsql com RETURN QUERY materializa o resultado: todas as travas são obtidas antes do retorno.
CREATE FUNCTION anexo_travar_lote(ids uuid[]) RETURNS SETOF uuid LANGUAGE plpgsql AS $$
BEGIN
  IF cardinality(ids) > 100 THEN
    RAISE EXCEPTION USING ERRCODE = 'OM013', MESSAGE = 'Lote acima de 100 objetos';
  END IF;
  RETURN QUERY SELECT o.id FROM anexo_objetos o WHERE o.id = ANY (ids) ORDER BY o.id FOR UPDATE;
END $$;

COMMIT;
```

Sem dados a preencher para o legado. Ensaiar em banco vazio e base fictícia com dez migrações, comparar contagens e catálogo (FKs, índices parciais, colunas geradas e constraints históricas), revisar SQL Prisma manualmente (tabelas criadas por SQL; modelo Prisma declarado depois, sem `migrate dev` gerar diferenças). Medir locks dos `ADD CONSTRAINT UNIQUE` nas tabelas existentes antes de implantação. G3 acrescenta comportamento a uma tabela certificada: exige regressão integral do fluxo de curadoria, mesmo com atividades sem anexos (o gatilho não encontra itens e não bloqueia). Publicação, retirada e cópia serializam no episódio. Em reversão desabilitar rotas e escrita, preservar tabelas e objetos, restaurar em instância separada se necessário.

### Códigos de erro e mapeamento HTTP

Os gatilhos usam SQLSTATE da classe `OM`, fora das classes padronizadas do PostgreSQL. O serviço faz as mesmas verificações antes de escrever, para responder com mensagem útil; o gatilho é a defesa final. O mapeamento abaixo vale para o tratamento central de erros; a forma como o adaptador `@prisma/adapter-pg` expõe o SQLSTATE precisa ser confirmada na implementação.

| SQLSTATE | Regra | HTTP | Código da API |
|---|---|---|---|
| OM001 | G1: apagar item de versão | 409 | `ANEXO_HISTORICO` |
| OM002 | G1: versão não é a mais recente ou não está em rascunho | 409 | `VERSAO_DESATUALIZADA` (resposta inclui `versaoAtual`) |
| OM003 | G1: alterar campo imutável ou item já removido | 409 | `ANEXO_IMUTAVEL` |
| OM004 | G1: objeto inexistente, bloqueado ou expurgado (M2) | 409 | `OBJETO_INDISPONIVEL` |
| OM005 | G1: herança entre atividades diferentes | 409 | `HERANCA_INVALIDA` (indica defeito do serviço; registrar alerta) |
| OM006 | G2: apagar objeto | 409 | `OBJETO_HISTORICO` |
| OM007 | G2: alterar identidade ou conteúdo do objeto | 409 | `OBJETO_IMUTAVEL` |
| OM008 | G2: transição de estado proibida | 409 | `TRANSICAO_INVALIDA` |
| OM009 | G3: anexo não liberado na saída do rascunho | 409 | `ANEXO_PENDENTE` |
| OM010 | G3: imagem sem texto alternativo | 422 | `TEXTO_ALTERNATIVO_OBRIGATORIO` |
| OM011 | G4: alterar direito ou proveniência | 409 | `HISTORICO_PROTEGIDO` |
| 0A000 (PostgreSQL) | TRUNCATE sem CASCADE de tabela nova referenciada por FK (`anexo_objetos`, `versao_anexos`, `biblioteca_anexo_direitos`): o PostgreSQL recusa antes de executar gatilhos | não exposto | Operação administrativa; se ocorrer na API, 500 com alerta |
| OM012 | G5: demais TRUNCATE (tabela sem referências, como `anexo_proveniencias`, ou qualquer `TRUNCATE ... CASCADE` que alcance as tabelas novas) | não exposto | Operação administrativa; se ocorrer na API, 500 com alerta |
| OM013 | L1: lote acima de 100 objetos | não exposto | Defeito do serviço ou do job; 500 com alerta |
| 40P01 | deadlock persistente depois de uma repetição | 503 | `CONFLITO_TEMPORARIO` com `Retry-After` (ver "Repetição em deadlock") |
| 23505 em `versao_anexos_slot_ativo` | sexto item ativo ou slot disputado | 409 | `LIMITE_ANEXOS` |
| 23505 em `versao_anexos_objeto_ativo` | mesmo objeto ativo duas vezes na versão | 409 | `ANEXO_DUPLICADO` |
| 23505 em `versao_anexos_operacao_key` | repetição da chave | 200/201 com estado existente se o SHA-256 coincidir; senão 409 | `OPERACAO_REUTILIZADA` |

### TRUNCATE e papel da aplicação

Gatilhos de linha não disparam em TRUNCATE; G5 bloqueia o comando nas quatro tabelas novas, inclusive quando alcançadas por `TRUNCATE ... CASCADE` a partir de tabelas existentes. Sem CASCADE, as três tabelas novas referenciadas por FK já são protegidas pelo próprio PostgreSQL, que recusa com `0A000` antes dos gatilhos (verificado em ensaio). A medida complementar seria `REVOKE TRUNCATE` do papel da aplicação, mas ela não tem efeito hoje: o papel `omnia` usado pela API e pelas migrações é superusuário e dono das tabelas, e superusuário ou dono também pode desligar gatilhos (`ALTER TABLE ... DISABLE TRIGGER`, `session_replication_role = replica`). Recomendação para produção, fora desta migração e sujeita a aprovação de infraestrutura: papel de migração dono do schema e papel de aplicação separado, sem superusuário, sem posse das tabelas, sem TRUNCATE nem DDL, com `GRANT` mínimo. Até lá, G1 a G5 protegem contra erro de aplicação, não contra operador com privilégio total.

## Requisitos de produção do banco

Requisitos para qualquer ambiente além do desenvolvimento local, sujeitos a aprovação de infraestrutura e fora da 11ª migração:

- Papel de migração separado do papel da aplicação. Somente o papel de migração é dono do schema e das tabelas, executa DDL e roda `prisma migrate deploy`; suas credenciais não ficam no processo da API.
- Papel da aplicação sem superusuário e sem posse de nenhuma tabela, função ou schema, recebendo apenas `SELECT`, `INSERT`, `UPDATE` e `DELETE` necessários e `EXECUTE` nas funções usadas.
- Papel da aplicação sem `TRUNCATE` (`REVOKE TRUNCATE`), sem `CREATE` no schema e sem `REFERENCES` desnecessário.
- Papel da aplicação incapaz de desligar gatilhos: sem posse das tabelas (impede `ALTER TABLE ... DISABLE TRIGGER`), sem superusuário e sem `SET` em `session_replication_role` (impede o modo `replica`).
- Sem `BYPASSRLS` nem `CREATEROLE` no papel da aplicação.
- Verificação de aceite do ambiente: com o papel da aplicação, `TRUNCATE`, `ALTER TABLE ... DISABLE TRIGGER` e `SET session_replication_role = replica` devem falhar por permissão, e os gatilhos G1 a G5 devem continuar ativos (`pg_trigger.tgenabled = 'O'`).

### Ordem de travas

Ordem única, do mais externo para o mais interno, em todo caminho de escrita:

1. `atividades` (linha): `locked()` usa `FOR UPDATE` em `editar`, `enviar`, `reenviar`; upload, PATCH e remoção de anexo usam `SELECT ... FROM atividades ... FOR SHARE`. Contam também as travas implícitas `FOR KEY SHARE` das verificações de FK ao inserir linhas que referenciam `atividades` (`notificacoes`, `atividade_versoes`, `favoritos`).
2. Travas consultivas, sempre na forma de dois inteiros e sempre depois da trava de `atividades`: cota da instituição `pg_advisory_xact_lock(7411, hashtext(instituicao_id::text))`; notificação de A2 por atividade `pg_advisory_xact_lock(7412, hashtext(atividade_id::text))`; conteúdo por hash `pg_advisory_xact_lock(7414, hashtext(encode(sha256, 'hex')))`, que vem depois de `atividades` e antes das linhas de `anexo_objetos`. Colisão de `hashtext` só serializa sem prejuízo de correção.
3. `atividade_versoes` (G1 com `FOR SHARE`, ou UPDATE de status).
4. `anexo_objetos` (G1, G3 e herança com `FOR SHARE`; worker, expurgo e lotes com UPDATE). Quando uma transação trava mais de uma linha, trava em ordem crescente de `id`.

Regras que tornam essa ordem verdadeira:

- O worker e o expurgo de retenção só travam `anexo_objetos`, uma linha por transação. O expurgo de retenção não pega trava consultiva; o worker, na conclusão (passo 3), pega somente a trava 7414 do hash do próprio objeto, antes de travar a linha. Na mesma transação não inserem nem alteram nada que referencie `atividades` (em particular, não criam notificações).
- A trava 7414 (conteúdo por hash) é usada em três transações, e somente nelas: a conclusão do worker (conferência antes de liberar), a propagação de bloqueio por malware (inclusive o bloqueio central por hash) e o expurgo central de falso positivo. Cada uma pega uma única chave 7414, como primeira trava da transação, e depois trava apenas linhas de `anexo_objetos` com aquele hash (uma linha, ou um lote pela função L1). Nenhuma delas trava `atividades` ou `atividade_versoes`, nem pega 7411 ou 7412.
- Por que a 7414 não forma ciclo: quem espera por uma chave 7414 ainda não detém nenhuma outra trava (ela é a primeira da transação), portanto essa espera não pode fechar um ciclo. Depois de obtida, a transação só disputa linhas de `anexo_objetos`, sempre em ordem crescente de `id` (L1) ou uma única linha, a mesma regra seguida por G1, G3, herança e expurgo, que nunca pedem a 7414. Duas transações com hashes diferentes travam conjuntos de linhas disjuntos, porque cada objeto tem um único hash.
- As notificações de A2 rodam em transação própria, depois de confirmada a transição para `bloqueado`, sem travar `anexo_objetos` (ver "Portões de enviar-curadoria e de distribuição").
- A herança (`editar`, `reenviar`) trava com `SELECT ... FROM anexo_objetos ... ORDER BY id FOR SHARE` os objetos dos itens ativos antes de filtrar quais herdar; assim o filtro vê o estado confirmado e um bloqueio concorrente faz o item ser pulado, em vez de abortar a transação com OM004.
- O G3 trava os objetos da versão com `ORDER BY o.id FOR SHARE`.
- Operações em lote sobre `anexo_objetos` (propagação de bloqueio por SHA-256, extensão de `prazo_inspecao`, reconciliação) usam obrigatoriamente a função única `anexo_travar_lote(ids)` (L1), em instrução própria e antes do UPDATE: `SELECT anexo_travar_lote($1::uuid[])` e, na mesma transação, `UPDATE anexo_objetos ... WHERE id = ANY($1)`. A função trava em ordem crescente de `id` qualquer que seja a ordem recebida e recusa mais de 100 objetos (OM013); lotes maiores são divididos em transações sucessivas, ou se usa uma linha por transação. Um `UPDATE ... WHERE` sem a função não é permitido, porque a ordem física de varredura não é garantida. O banco não impede o uso fora da regra: a revisão de código deve exigir a função, e o teste negativo de aceite (lote em ordem inversa sem a função, esperado `40P01`) documenta por que ela existe.
- Nenhum caminho trava `atividades` depois de `anexo_objetos`. Uma submissão concorrente com upload aguarda a trava de `atividades`; ao prosseguir, o G3 já enxerga o item inserido.
- Opcional, fora do escopo: `locked()` com `FOR NO KEY UPDATE` deixaria de conflitar com `FOR KEY SHARE` das FKs e reduziria esperas. Altera código certificado e não é necessária para eliminar o ciclo, porque as regras acima já o eliminam.

### Repetição em deadlock

Defesa residual: se, apesar das regras, uma transação receber `40P01`, o serviço repete a transação inteira uma única vez, desde o início (nova leitura, novas travas), e só para operações seguras para repetir. Em `40P01` o PostgreSQL desfaz toda a transação; uma operação é segura quando todos os seus efeitos estão dentro dela e a segunda tentativa reavalia o estado. Efeitos fora do banco (promover ou apagar arquivo, chamar o scanner) ficam sempre fora da transação repetida. Se a segunda tentativa também falhar com `40P01`, a API responde 503 `CONFLITO_TEMPORARIO` com `Retry-After`, e o evento é registrado em auditoria.

Seguras para repetir:

- `enviar` e `reenviar`: a segunda tentativa revalida status e G3 e devolve sucesso, 409 ou 422.
- `editar`: repete com o mesmo conteúdo enviado; a herança é recalculada sob nova trava.
- PATCH de texto alternativo e remoção de item: revalidam versão atual e rascunho.
- Confirmação de upload (inserção de objeto e item) com a mesma chave de operação, usando o temporário já recebido; a unicidade `(versao_id, operacao)` impede duplicar.
- Transições do worker (conclusão com `lease_token`, sob a trava 7414), extensão de prazo e propagação de bloqueio via `anexo_travar_lote` (sob a trava 7414), expurgo central de falso positivo e a transação 2 das notificações (`NOT EXISTS` sob trava consultiva).
- Expurgo da linha no banco; o arquivo só é removido depois do commit.
- Designação de revisor: o token `esperada` torna a repetição segura (resultado igual ou 409).

Não repetir automaticamente: qualquer transação que tenha disparado efeito externo antes do commit (deve ser reestruturada para não fazê-lo) e as rotas certificadas existentes fora da fase 4 (por exemplo, `POST /api/aplicacoes`, que cria aplicação e notificações), até aprovação específica, porque a repetição muda o comportamento de código certificado. Em Prisma, a repetição envolve a transação interativa inteira do manipulador, que não pode ter efeito externo antes do commit.

### Herança entre versões

Itens ativos (`removido_em IS NULL`) da versão anterior cujo objeto esteja em `quarentena` ou `liberado`, verificado depois de travar esses objetos com `ORDER BY id FOR SHARE`, são herdados como novas linhas de `versao_anexos` que apontam para o mesmo `objeto_id`, com `herdado_de`, mesmo `slot`, `nome`, `alternativo` e `operacao`. Itens com objeto `bloqueado` ou `expurgado` não são herdados (M2): o slot fica livre na nova versão, a interface informa o professor e G1 recusa qualquer tentativa com OM004. Ordem obrigatória dentro de `locked()`:

1. `editar`: criar a versão N+1 (status `'rascunho'`), incrementar `atividades.ultima_versao`, inserir as linhas herdadas. G1 aceita porque N+1 é a mais recente e está em rascunho.
2. `reenviar`: criar a versão N+1 **com status `'rascunho'`** (mudança em relação ao código atual), incrementar `ultima_versao`, inserir as linhas herdadas e então `UPDATE` para `status = 'em_analise', enviada_em = now()`. G1 aceita as inserções; G3 valida o conjunto antes da mudança de status. Resultado externo idêntico ao atual, em uma única transação.

Alternativa descartada: permitir no G1 inserção em versão `em_analise` criada na própria transação (comparando `xmin`). Funciona, mas acopla o gatilho a detalhes internos do PostgreSQL e abre exceção difícil de auditar.

A versão anterior continua com seus próprios itens; distribuições e publicações dela não mudam. Herança não consome cota.

Remoção de item: o serviço grava `removido_em = greatest(clock_timestamp(), criado_em)`. `now()` é o instante de início da transação e pode anteceder o `criado_em` de um item confirmado por outra transação depois desse início (por exemplo, um item herdado por um `editar` concorrente), o que violaria a CHECK `removido_em >= criado_em`. O G1 aplica a mesma normalização (`greatest(NEW.removido_em, OLD.criado_em)`) como defesa final, antes da verificação da CHECK.

### Portões de enviar-curadoria e de distribuição

No serviço (`enviar` e `reenviar`), dentro de `locked()`, antes da mudança de status: listar itens ativos com `ORDER BY id FOR SHARE` em `anexo_objetos`; se algum objeto não estiver `liberado`, 409 `ANEXO_PENDENTE` com a lista de itens; se alguma imagem (`image/png`, `image/jpeg`) não tiver `alternativo`, 422 `TEXTO_ALTERNATIVO_OBRIGATORIO`. G3 repete as duas regras no banco (OM009, OM010).

Objeto que passa a `bloqueado` depois da submissão ou da validação (A2): a transição é feita pelo worker ou por decisão administrativa, sempre permitida pelo G2, em uma transação que só trava a linha do objeto. O G2 grava `inspecionado_em = clock_timestamp()` em toda transição para `bloqueado` (de `quarentena` ou de `liberado`), sobrepondo qualquer valor enviado; o serviço não precisa preenchê-lo. As notificações vêm em uma segunda transação, confirmada a primeira, sem travar `anexo_objetos`:

1. Ler (sem trava) as atividades cujas versões submetidas ou validadas referenciam o objeto.
2. `SELECT id FROM atividades WHERE id = ANY(...) ORDER BY id FOR KEY SHARE`.
3. Para cada atividade, em ordem de `id`: `pg_advisory_xact_lock(7412, hashtext(atividade_id::text))` e `INSERT INTO notificacoes ... WHERE NOT EXISTS` (mesmo `usuario_id`, `tipo = 'anexo_indisponivel'`, `atividade_id`, com `criada_em >= date_trunc('milliseconds', inspecionado_em)` do objeto, valor gravado pelo G2 no bloqueio; como a transação 2 começa depois do commit da transação 1, sua `criada_em` é sempre posterior a esse instante; o truncamento é necessário porque `notificacoes.criada_em` é `timestamptz(3)` e arredonda para milissegundos).

A condição `NOT EXISTS` sob a trava consultiva torna a etapa idempotente: repetir após falha, ou rodar em dois workers, não duplica a notificação. Objetos bloqueados cuja segunda transação não chegou a rodar (queda entre as duas) são encontrados pela varredura periódica: bloqueados recentes (por exemplo, `inspecionado_em` nos últimos 7 dias) com atividade sem notificação posterior ao bloqueio. Dois bloqueios da mesma atividade antes da notificação geram uma única notificação, o que é aceitável porque a mensagem é genérica. Mensagem sem nome de arquivo nem motivo técnico; orientação para criar nova versão. Nova distribuição dessa versão é recusada com 409 `ANEXO_INDISPONIVEL` (verificação em `POST /api/aplicacoes`, com `ORDER BY id FOR SHARE` nos objetos da versão, e esta rota certificada fica fora da repetição em deadlock até aprovação específica). Distribuições existentes continuam válidas; o aluno vê o item como "indisponível", sem link, e a rota de conteúdo responde 409 `ANEXO_INDISPONIVEL`. O psicólogo vê o item como indisponível na revisão. A regra de distribuição fica no serviço, sem gatilho em `aplicacoes`, para não alterar outra tabela certificada.

## Worker de inspeção

Fila na própria tabela `anexo_objetos` (sem dependência nova), processo separado do servidor HTTP, N instâncias seguras.

1. Reivindicar (transação curta):
   ```sql
   UPDATE anexo_objetos o
      SET lease_token = $token, lease_ate = now() + interval '10 minutes', tentativas = tentativas + 1
    WHERE o.id = (SELECT id FROM anexo_objetos
                   WHERE estado = 'quarentena' AND (lease_ate IS NULL OR lease_ate < now()) AND tentativas < 5
                   ORDER BY prazo_inspecao
                   FOR UPDATE SKIP LOCKED LIMIT 1)
   RETURNING id, instituicao_id, mime, bytes, sha256;
   ```
2. Processar fora de transação: reler o temporário, recalcular tamanho e SHA-256, verificar assinatura e estrutura do formato, enviar ao scanner com tempo máximo de 60 s, promover para a chave final (nome = `id`; promoção idempotente).
3. Concluir (transação curta): primeiro `pg_advisory_xact_lock(7414, hashtext(encode($sha256, 'hex')))`; depois a conferência de hash (abaixo) e `UPDATE ... SET estado = $resultado, motivo = $motivo, inspecionado_em = now(), lease_token = NULL, lease_ate = NULL WHERE id = $id AND lease_token = $token AND estado = 'quarentena'`. Zero linhas significa lease perdida: descartar o resultado sem efeito.

Propagação de bloqueio por SHA-256 (alcance aprovado em 04/12/2026): a comparação de hash entre instituições vale **somente** para `motivo = 'malware'` definido pelo scanner ou por operador central. Administrador de escola não define `malware` (suas decisões usam `revisao_manual`), e decisão dele nunca bloqueia objeto de outra instituição nem entra na conferência abaixo. O banco não distingue a origem do `malware`; a regra fica no serviço (somente o worker e a rota do operador central gravam esse motivo) e na auditoria.

- Conferência antes de liberar: na transação do passo 3, sob a trava 7414 do hash, o worker confere (índice `anexo_objetos_sha256`) se existe objeto `bloqueado` com `motivo = 'malware'` e o mesmo `sha256`, de qualquer instituição; se existir, conclui o novo objeto como `bloqueado` com motivo `malware`, e não como `liberado`. Objetos `expurgado` não entram na conferência. A consulta só compara hashes e não revela a outra instituição nem o objeto.
- Propagação: quando um objeto passa a `bloqueado` por malware (veredito do scanner, confirmado em transação própria de uma linha), uma segunda transação pega a trava 7414 do hash, captura os demais objetos em `quarentena` ou `liberado` com esse hash, trava-os pela função L1 e faz `UPDATE ... SET estado = 'bloqueado', motivo = 'malware' WHERE id = ANY($ids) AND estado IN ('quarentena','liberado')`, em lotes de até 100. O bloqueio central por hash (operador central marca um conteúdo como malware) é a mesma transação, sem o objeto de partida.
- Por que a trava 7414: sem ela, um objeto X que entra em quarentena depois da captura dos IDs não está no lote, e se o worker o conferir antes do commit do bloqueio (bloqueio central por hash, em que bloqueio e captura são a mesma transação) a conferência não vê nenhum objeto bloqueado e X é liberado. Com a trava, a conferência de X espera o commit da propagação e então vê o hash bloqueado. Quando o bloqueio de partida já foi confirmado antes da captura (veredito do scanner), a conferência sozinha já cobre X; a trava mantém a regra única para os dois casos. Ver o resultado do ensaio 3J em "Aceite".

Procedimento de falso positivo (somente operador central): quando o conteúdo marcado como malware se mostra legítimo, o operador central, sob a trava 7414 do hash, trava pela função L1 todos os objetos `bloqueado` com `motivo = 'malware'` e esse hash, de qualquer instituição, e os passa a `expurgado` (transição sempre permitida pelo G2; o arquivo é removido depois do commit). Como objetos `expurgado` não entram na conferência, um novo envio do mesmo conteúdo segue a inspeção normal e pode ser liberado. As linhas históricas de `versao_anexos` continuam apontando para os objetos expurgados ("material não mais disponível"); o professor envia o arquivo de novo em nova versão. Auditoria obrigatória: operador, hash, quantidade de objetos e instituições afetadas, justificativa e instante, sem nomes de arquivo nem conteúdo. Não há "desbloqueio" (`bloqueado` → `liberado` continua proibido pelo G2).

Regras de recuperação:

- Lease expirada (falha ou queda do worker) torna o objeto reivindicável de novo.
- Scanner indisponível não é culpa do arquivo: o worker devolve a lease com `tentativas = tentativas - 1` e espera com recuo exponencial. Erros do próprio arquivo contam tentativa.
- Prazo máximo em quarentena (M1): `prazo_inspecao`, inicialmente 24 horas após a criação, conta apenas tempo com scanner disponível. O prazo (24 horas) e o número de tentativas (5) são parâmetros de configuração; os valores atuais valem só para o piloto (decisão de 04/12/2026). O serviço grava `prazo_inspecao` explicitamente na criação com o valor configurado; o padrão da coluna é só reserva. A configuração de tentativas não pode passar de 10 (CHECK da coluna).
  - O worker registra o último instante saudável do scanner a cada verificação de saúde bem-sucedida (intervalo nominal de 1 minuto).
  - Antes de qualquer expiração, sob `pg_advisory_xact_lock(7413, 0)` (crédito de prazo), o worker lê o último instante saudável registrado; se o intervalo até agora exceder duas verificações, credita esse intervalo a todos os objetos em quarentena, estendendo `prazo_inspecao` em lotes ordenados por `id` (regra de lotes acima, permitido pelo G2), e só então atualiza o registro.
  - A varredura de expiração só roda quando a verificação de saúde passa no momento e o crédito já foi aplicado no mesmo ciclo; se o registro estiver ausente ou ilegível, nada expira (falha fechada). Ao recriar o arquivo de estado (ausente ou ilegível), o worker aplica `prazo_inspecao = greatest(prazo_inspecao, now()) + interval '24 hours'` (24 horas = prazo configurado) a todos os objetos em quarentena, em lotes pela função L1 (`anexo_travar_lote`), antes de voltar a permitir expiração, porque o intervalo em que o registro esteve perdido não pode ser medido. O `greatest` garante pelo menos o prazo inteiro a partir de agora, inclusive para objetos cujo prazo já tinha vencido enquanto o registro estava perdido.
  - O crédito é aplicado em várias transações (uma por lote) e, em falha ou queda no meio, workers em sequência podem aplicá-lo mais de uma vez sobre os mesmos objetos; isso só estende o prazo (nunca o encurta nem expira objeto antes da hora), e é aceito como custo da falha fechada.
  - Expirado o prazo ou atingidas 5 tentativas, a varredura, sem lease ativa, marca `bloqueado` com motivo `prazo_expirado` ou `inspecao_falhou`; o professor vê o erro e pode reenviar o arquivo.
  - Decisão registrada: o último instante saudável fica em arquivo de estado na raiz privada do armazenamento (`estado/scanner-saudavel`), fora do Git e de qualquer área servida, gravado por escrita atômica (arquivo temporário no mesmo diretório e renomeação). Arquivo ausente ou ilegível significa que nada expira até ser recriado, e a recriação aplica `greatest(prazo_inspecao, now()) + 24 horas` a todos os objetos em quarentena (regra acima). Sem tabela nova; a contagem continua em 28 tabelas.
  - Dívida para produção com vários servidores: o arquivo local só é compartilhado por workers no mesmo armazenamento. Com mais de um servidor, o registro precisa ir para o armazenamento de objetos privado com escrita condicional (por versão ou ETag) ou para o banco, mediante nova aprovação; os relógios dos servidores precisam de sincronização (NTP), porque o crédito usa diferenças de tempo; e o crédito continua serializado pela trava consultiva 7413 no banco compartilhado.
- Reconciliação na inicialização e a cada hora: temporário sem linha com mais de 1 hora é apagado; linha `liberado` sem arquivo final ou com hash divergente passa a `bloqueado` (`revisao_manual`) e gera alerta; arquivo final de objeto `bloqueado` é movido para área isolada não servida.
- Nova versão de assinaturas pode reinspecionar objetos `liberado` (G2 permite liberado → bloqueado em qualquer status de versão), com a notificação de A2.

## Cota por objeto distinto

Uso da instituição = `SUM(bytes)` de `anexo_objetos` com `estado <> 'expurgado'` e `instituicao_id` da instituição. Herança entre versões não soma (mesmo objeto). Objetos bloqueados contam até o expurgo. Cópia pela biblioteca soma na escola destino. Não há deduplicação por hash nesta fase: dois uploads iguais geram dois objetos.

Verificação: antes de receber, conferir `uso + 10.000.000 <= cota` e o limite de duas transferências simultâneas por usuário (limita o excesso transitório em disco); ao concluir o streaming, na transação que já detém a trava de `atividades`, pegar `pg_advisory_xact_lock(7411, hashtext(instituicao_id::text))`, recalcular o uso com o tamanho real e inserir objeto e item, ou recusar com 409 `COTA_EXCEDIDA` e apagar o temporário. O bloqueio consultivo evita travar a linha de `instituicoes`, que é alvo de FKs. A cota é parâmetro de configuração (decisão de 04/12/2026); o valor de 1 GB (1.000.000.000 bytes) por instituição vale só para o piloto, e produção depende de medição.

## Retenção de rascunhos substituídos

Linhas de `versao_anexos` e `anexo_objetos` nunca são apagadas. Os bytes de um objeto podem ser expurgados (estado `expurgado`, arquivo removido) quando nenhuma versão submetida o referencia e ele não está ativo na versão mais recente, isto é, quando só aparece em rascunhos substituídos ou foi removido do rascunho atual. Carência de 30 dias (parâmetro de configuração; valor do piloto, decisão de 04/12/2026) contada da criação da versão sucessora ou da remoção, segunda verificação no momento do expurgo (G2 reavalia sob trava) e registro em auditoria. Objetos bloqueados podem ser expurgados a qualquer momento por decisão administrativa registrada. A interface mostra item expurgado de rascunho antigo como "material não mais disponível".

## Cópia pela biblioteca: objeto compartilhado ou cópia física

| | Compartilhar o objeto de origem | Cópia física na escola destino (recomendado) |
|---|---|---|
| Armazenamento | Sem duplicação de bytes | Duplica bytes |
| Inspeção | Sem reinspeção | Novo objeto entra em quarentena e passa pelo worker |
| Bloqueio por ameaça | Propaga automaticamente | Propagação por `anexo_objetos_sha256` entre instituições, só para `malware` do scanner ou do operador central, e conferência de hash na liberação |
| Isolamento institucional | Objeto deixa de pertencer a uma única escola; FK composta `(instituicao_id, objeto_id)` não se aplica; erro de autorização pode vazar entre escolas | Mantém o modelo atual: todo objeto tem uma escola e FKs compostas |
| Ciclo de vida | Expurgo, retenção e pedido de eliminação da origem ficam presos às cópias de terceiros, ou quebram a promessa de que a cópia mantém seus bytes | Cada escola controla seus bytes; a cópia sobrevive à retirada da publicação |
| Cota | Atribuição ambígua | Conta na escola destino, onde o material passa a ser usado |
| Backup/restauração | Restaurar uma instituição exige objetos de outra | Por instituição, independente |

Decisão de 04/12/2026: cópia física no MVP, criando objeto da escola destino com o mesmo SHA-256, estado `quarentena` e nova inspeção, dentro do mesmo ato lógico que cria `biblioteca_origens` e `anexo_proveniencias`. Revisitar compartilhamento só se o volume medido justificar.

## Armazenamento, integridade e operação

Interface mínima de armazenamento privado com gravar temporário, promover, ler e remover. Decisão de 04/12/2026: a primeira implementação é disco local privado atrás dessa interface. Desenvolvimento usa diretório privado fora da árvore pública e do Git, testes usam área efêmera exclusiva e produção pode trocar para adaptador de objetos privados sem mudar o serviço. Separar raízes, chaves e identidades por ambiente. O único endereço entregue aponta ao backend autenticado. Gerar a chave física no servidor (o `id` do objeto); rejeitar separadores, controles e nomes ambíguos, usar nome limpo apenas para exibição. Proibir execução no volume, seguir menor privilégio e impedir links simbólicos. Entregar com tipo validado, nosniff, cache privado sem armazenamento e Content-Disposition seguro. Decisão de 04/12/2026: PNG, JPEG e TXT podem ser exibidos inline, sempre com `X-Content-Type-Options: nosniff` e `Content-Security-Policy` restritiva na resposta do conteúdo (por exemplo `default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox`); TXT servido como `text/plain; charset=utf-8`, imagem decodificada com limites de dimensões. PDF só como download (`Content-Disposition: attachment`) até haver verificador estrutural homologado; sem prévia ativa.

Aplicar no cliente e no servidor a lista PDF, PNG, JPEG e TXT e limites de tamanho/quantidade. No servidor contar bytes durante streaming independentemente de Content-Length, verificar assinatura e decodificação, PDF estruturalmente válido, TXT UTF-8 sem binário ou conteúdo ativo identificável. Rejeitar executáveis, scripts, HTML, SVG e compactados, inclusive renomeados. Extensão, MIME declarado e hash isoladamente não garantem segurança. Quarentena fechada por padrão até verificação por ferramenta local aprovada; erro ou indisponibilidade do verificador mantém bloqueio. Decisão de 04/12/2026: scanner ClamAV executado em contêiner Docker, acessado pelo worker por uma interface de scanner substituível (verificar arquivo, verificar saúde); os testes usam o arquivo de teste EICAR, nunca malware real. Avaliar licenças, manutenção, memória e compatibilidade com Node antes de aprovar pacotes. Sem downloads de dependências nesta fase.

Calcular SHA-256 durante recepção. Temporário não é servido. Após inspeção, promover para chave imutável e liberar no banco somente após confirmar gravação e hash. Auditar ator interno, operação, IDs, resultado e instante; omitir conteúdo, caminhos, tokens e nomes de arquivo nos logs.

Backup coordenado: pausar escrita, worker e expurgo, capturar PostgreSQL e objetos no mesmo ponto lógico, gerar manifesto de IDs, tamanho e hash, cifrar e proteger as duas partes. Restaurar ambas em ambiente separado, comparar manifesto, verificar ausência de referências quebradas (todo objeto não expurgado tem arquivo; todo arquivo tem linha) e repetir leitura autorizada e bloqueios; aprovar retenção e metas de recuperação após medição.

## Aceite, acessibilidade e ordem dos ensaios

Primeiro passo de implementação: antes de qualquer código de serviço, um teste do mapeamento de erros do `@prisma/adapter-pg` (e do cliente Prisma sobre ele) contra um PostgreSQL descartável, que provoque `40P01` e cada regra `OM001` a `OM013` e registre qual SQLSTATE, mensagem e metadados chegam ao tratamento central de erros. A tabela de mapeamento HTTP e a repetição em deadlock dependem desse resultado e só são válidas depois dele.

1. Validar DER, direitos e armazenamento. Em teste vazio e legado, preservar integridade e obter zero anexos antigos. Testar FKs cruzadas, dois envios concorrentes ao quinto slot, repetição idempotente, corrida entre upload e submissão, inserção em rascunho substituído (deve falhar com OM002), herança em `editar` e `reenviar`, herança que pula objeto bloqueado ou expurgado (M2, OM004), G2 (cada transição permitida e proibida, liberado → bloqueado após validação), G3 (quarentena e bloqueado com OM009, imagem sem texto alternativo com OM010; atividade sem anexos não muda de comportamento), G4 (OM011), G5 (TRUNCATE em cascata e em tabela sem referências com OM012; sem CASCADE em tabela referenciada com 0A000), remoção de item criado por transação concorrente sem erro de CHECK, `inspecionado_em` gravado pelo banco em toda transição para `bloqueado` (inclusive quando o serviço envia outro valor), lote via `anexo_travar_lote` sem deadlock mesmo com IDs recebidos em ordem inversa, teste negativo de lote em ordem inversa sem a função (esperado `40P01`, documenta a regra L1), repetição única em `40P01` que conclui na segunda tentativa, expurgo concorrente com herança e ordem de travas sem deadlock. Conferir que cada regra devolve o SQLSTATE próprio.
2. Corrida entre upload e nova versão (A1): com a interface, "Salvar" fica desabilitado durante a transferência. Pela API, em duas sessões, salvar o texto enquanto um upload está em andamento: o upload recebe 409 `VERSAO_DESATUALIZADA` com `versaoAtual`; repetir com a mesma chave na versão atual cria o item uma única vez; se o item tinha sido confirmado antes do salvamento, a repetição devolve o item herdado sem duplicar objeto nem consumir cota.
3. Implementar armazenamento privado, filtros e worker; ensaiar PDF, PNG, JPEG e TXT sintéticos, conteúdo disfarçado, limites exatos e um byte acima, cancelamento, repetição, scanner indisponível (sem consumir tentativas nem prazo, M1), recriação do arquivo de estado com prazo já vencido (`greatest(prazo_inspecao, now()) + 24 horas`), lease expirada, dois workers simultâneos, prazo de 24 horas, falta de espaço, cota no limite e recuperação após falha. Detecção com o arquivo EICAR no ClamAV em contêiner, scanner substituído por implementação de teste pela interface. Objeto bloqueado jamais deve chegar ao navegador. Respostas de conteúdo: PNG, JPEG e TXT inline com `nosniff` e CSP restritiva; PDF somente com `Content-Disposition: attachment`.
   - Corrida da trava 7414, em duas sessões: o bloqueio central por hash captura os IDs e, antes do commit, um objeto X com o mesmo hash entra em quarentena e é concluído pelo worker. Sem a trava, X é liberado (escapa); com a trava, a conclusão de X espera o commit e X fica `bloqueado` com motivo `malware`, sem `40P01`. Repetir com o bloqueio de partida já confirmado antes da captura (veredito do scanner): X é bloqueado pela conferência mesmo sem a trava.
   - Alcance: malware do scanner em uma escola bloqueia o objeto de mesmo hash de outra escola (propagação e conferência); bloqueio por `revisao_manual` de administrador de escola não bloqueia nem impede a liberação do objeto de mesmo hash de outra escola.
   - Falso positivo: o operador central expurga todos os objetos `bloqueado`/`malware` do hash, a auditoria registra a operação, e um novo envio do mesmo conteúdo é liberado pela conferência; `bloqueado` → `liberado` continua recusado (OM008).
   - Resultado do ensaio 3J (04/12/2026, banco descartável, regras simuladas em SQL, não o código do serviço): sem a trava, X foi liberado e escapou; com a trava, a conclusão de X esperou cerca de 1,5 s e X ficou `bloqueado`/`malware`, sem `40P01`; com o veredito confirmado antes da captura, X foi bloqueado pela conferência mesmo sem a trava. Alcance e falso positivo conforme o esperado (objeto da outra escola bloqueado só por `malware`; expurgo de 2 objetos em 2 instituições, auditoria registrada, novo envio liberado). Regressão completa (T01–T65, C1–C7, estresse, D1–D4 e testes da 3H) sem falhas e sem alteração no bloco SQL.
4. Professor cria sem anexo, envia múltiplos, remove após confirmação, recarrega e consulta estado. Psicólogo designado consulta; substituído perde acesso. Nova versão exige nova revisão e a distribuição anterior preserva o material original.
5. Aluno acessa somente a versão recebida; revogação ou encerramento impede novo acesso, inclusive com sessão aberta. Bloqueio após validação (A2): nova distribuição recusada com 409, aluno com distribuição existente vê o item como indisponível, professor recebe a notificação. Ensaiar dois alunos, duas escolas e administrador sem privilégio pedagógico.
6. Publicar somente subconjunto autorizado e liberado, conferir leitura/download/cópia por direito, crédito, cópia física com nova inspeção e nova curadoria, e retirada/suspensão com sessão aberta. Demonstrar ausência de progresso global, preservação histórica e recuperação por backup. Teste de ordem de travas da cópia pela biblioteca, em duas sessões e sem deadlock: cópia × retirada da publicação, cópia × upload e cota na escola destino, duas cópias simultâneas da mesma publicação, e cópia × bloqueio em lote por SHA-256 (via L1) do objeto de origem e do objeto copiado. O teste deve primeiro mapear as travas do fluxo de cópia já certificado (publicação, vínculo, versão) e mostrar que sua combinação com as travas novas (cota 7411, `atividade_versoes`, `anexo_objetos` em ordem de `id`) não forma ciclo; se formar, a rota certificada precisa de ajuste com aprovação específica. Testar também que a conferência de hash bloqueado por malware na liberação bloqueia o objeto copiado, e que a cópia física passa por nova inspeção na escola destino.
7. Playwright e axe nos três temas, 320 pixels CSS, fonte Muito grande e espaçamento ampliado. Seleção por teclado com input rotulado; arrastar apenas como alternativa. Progresso por item com nome e valor, anúncios moderados, erros associados ao item, foco previsível e confirmação de remoção. "Salvar" desabilitado durante transferência deve ter motivo anunciado. Solicitar texto alternativo para imagens pedagógicas (obrigatório para enviar à curadoria) e descrição equivalente quando a imagem contiver texto essencial. Complementar com leitor de tela e inspeção humana de PDFs e materiais enviados.
8. Executar regressão integral da fase 3 e fases anteriores, com atenção a `reenviar` (ordem de criação alterada) e ao novo gatilho em `atividade_versoes`. Critérios de liberação incluem zero leitura indevida nos cenários, histórico preservado e restauração verificável. Homologação acadêmica, segurança do conteúdo e acessibilidade dos materiais exigem avaliação própria.

## Decisões registradas

- A1: upload vinculado à versão; "Salvar" bloqueado durante transferência; 409 `VERSAO_DESATUALIZADA` com `versaoAtual` e repetição com a mesma chave na versão atual.
- A2: bloqueio após submissão ou validação recusa nova distribuição com 409, mostra o item como indisponível ao aluno e notifica o professor autor.
- M1: o prazo de quarentena não corre enquanto o scanner estiver indisponível.
- M2: objeto bloqueado ou expurgado não é herdado por nova versão.
- G2 grava `inspecionado_em = clock_timestamp()` em toda transição para `bloqueado`.
- M1: registro do último instante saudável do scanner em arquivo de estado na raiz privada do armazenamento, com escrita atômica; ausente ou ilegível, nada expira. Dívida registrada para produção com vários servidores.
- Repetição única da transação inteira em `40P01`, só para operações seguras listadas em "Repetição em deadlock".
- Lotes sobre `anexo_objetos` somente via `anexo_travar_lote` (L1).

Decisões aprovadas pelo usuário em 04/12/2026 ("aprovo todas as recomendações"), Portão 1:

- Comparação de hash entre instituições aceita, restrita a `motivo = 'malware'` definido pelo scanner ou por operador central; decisão de administrador de escola nunca bloqueia objetos de outra instituição. Conferência antes de liberar e propagação sob a trava consultiva 7414 por hash; falso positivo resolvido por expurgo central auditado.
- MB decimal: 10.000.000 bytes, exibidos como "10 MB" na interface.
- Cota (1 GB por instituição), prazo de quarentena (24 horas), tentativas (5) e carência de expurgo (30 dias) são parâmetros configuráveis; os valores atuais valem só para o piloto.
- M1: ao recriar o arquivo de estado ausente ou ilegível, `prazo_inspecao = greatest(prazo_inspecao, now()) + interval '24 hours'` em todos os objetos em quarentena, em lotes pela L1.
- Scanner: ClamAV em contêiner Docker atrás de uma interface substituível; EICAR nos testes; versão a confirmar na fonte oficial antes de fixar.
- Entrega: PNG, JPEG e TXT inline com `nosniff` e CSP restritiva; PDF só como download até haver verificador estrutural.
- Armazenamento em disco local privado atrás da interface de armazenamento.
- Cópia pela biblioteca: cópia física na escola destino, com nova inspeção.
- A2: opção (a), já registrada acima (409, item indisponível ao aluno, notificação ao professor).
- Limpeza de sessões: adiada (backlog fora da fase 4).
- O SQL da 11ª migração será aprovado depois desta etapa; a 11ª migração continua não autorizada.

## Dependências e decisões pendentes

Componentes do protótipo: busboy 1.6.0 para multipart em fluxo com limites explícitos e ClamAV em contêiner Docker (linha LTS, decisão de 04/12/2026), com atualização de assinaturas e leitura em quarentena. Node fornece crypto e fs para hash, UUID e escrita privada; a fila do worker usa o PostgreSQL existente. Nenhum desses componentes foi instalado. Antes de habilitar PDF e imagens, homologar um verificador estrutural em sandbox para cada formato e fixar a respectiva versão corrigida; um resultado negativo do antivírus não substitui essa verificação. Revalidar versões e avisos de segurança na data da implementação; a versão de correção exata do ClamAV citada anteriormente (1.4.7) não foi confirmada nesta revisão e só será fixada depois de conferida na fonte oficial. [busboy](https://www.npmjs.com/package/busboy).

Decisões pendentes:

- Aprovar o SQL da 11ª migração (quatro tabelas, gatilhos G1–G5, função L1, gatilho novo em tabela certificada) e a mudança de ordem em `reenviar`; a etapa 3J não alterou o bloco SQL. A 11ª migração não está autorizada.
- Versão do ClamAV, a confirmar na fonte oficial antes de fixar a imagem do contêiner.
- Escolha do verificador estrutural de PDF (até lá, PDF só como download).
- Dívidas para produção, dependentes de infraestrutura: separação de papéis de banco e registro compartilhado do scanner para vários servidores (M1).
