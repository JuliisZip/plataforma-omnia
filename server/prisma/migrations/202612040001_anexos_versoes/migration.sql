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
