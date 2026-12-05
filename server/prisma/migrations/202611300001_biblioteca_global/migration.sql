CREATE TABLE biblioteca_publicacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_origem uuid NOT NULL,
  versao_origem uuid NOT NULL,
  vinculo_publicador uuid NOT NULL,
  chave_operacao uuid NOT NULL,
  versao_numero integer NOT NULL CHECK (versao_numero > 0),
  credito text NOT NULL CHECK (btrim(credito) <> ''),
  origem_publica text NOT NULL CHECK (btrim(origem_publica) <> ''),
  termos_versao text NOT NULL CHECK (btrim(termos_versao) <> ''),
  termos_aceitos text NOT NULL CHECK (btrim(termos_aceitos) <> ''),
  permite_copia_adaptacao boolean NOT NULL,
  titulo text NOT NULL CHECK (btrim(titulo) <> ''),
  descricao text NOT NULL, disciplina text NOT NULL, nivel text NOT NULL,
  objetivos text[] NOT NULL, instrucoes text[] NOT NULL,
  publicada_em timestamptz(3) NOT NULL DEFAULT now(),
  retirada_em timestamptz(3),
  CHECK (retirada_em IS NULL OR retirada_em >= publicada_em),
  UNIQUE (escola_origem, vinculo_publicador, chave_operacao),
  UNIQUE (id, permite_copia_adaptacao),
  FOREIGN KEY (escola_origem, versao_origem)
    REFERENCES atividade_versoes(instituicao_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (escola_origem, vinculo_publicador)
    REFERENCES vinculos_institucionais(instituicao_id,id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX biblioteca_episodio_aberto
  ON biblioteca_publicacoes(escola_origem,versao_origem) WHERE retirada_em IS NULL;
CREATE INDEX biblioteca_catalogo_global
  ON biblioteca_publicacoes(publicada_em DESC,id) WHERE retirada_em IS NULL;

CREATE TABLE biblioteca_origens (
  atividade_derivada uuid PRIMARY KEY,
  escola_destino uuid NOT NULL, vinculo_destino uuid NOT NULL,
  publicacao_id uuid NOT NULL, chave_operacao uuid NOT NULL,
  direito_copia boolean NOT NULL DEFAULT true CHECK (direito_copia),
  criada_em timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (escola_destino,vinculo_destino,chave_operacao),
  FOREIGN KEY (escola_destino,atividade_derivada)
    REFERENCES atividades(instituicao_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (escola_destino,vinculo_destino)
    REFERENCES vinculos_institucionais(instituicao_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (publicacao_id,direito_copia)
    REFERENCES biblioteca_publicacoes(id,permite_copia_adaptacao) ON DELETE RESTRICT
);
CREATE INDEX biblioteca_derivacoes ON biblioteca_origens(publicacao_id);

CREATE TABLE biblioteca_favoritos (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  publicacao_id uuid NOT NULL REFERENCES biblioteca_publicacoes(id) ON DELETE RESTRICT,
  PRIMARY KEY (usuario_id,publicacao_id)
);

CREATE FUNCTION impedir_mutacao_biblioteca() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'biblioteca_publicacoes' AND TG_OP = 'UPDATE' THEN
    IF OLD.retirada_em IS NULL AND NEW.retirada_em IS NOT NULL
       AND (to_jsonb(OLD) - 'retirada_em') = (to_jsonb(NEW) - 'retirada_em') THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Registro histórico protegido';
END;
$$;
CREATE TRIGGER proteger_publicacao BEFORE UPDATE OR DELETE ON biblioteca_publicacoes
  FOR EACH ROW EXECUTE FUNCTION impedir_mutacao_biblioteca();
CREATE TRIGGER proteger_origem BEFORE UPDATE OR DELETE ON biblioteca_origens
  FOR EACH ROW EXECUTE FUNCTION impedir_mutacao_biblioteca();
