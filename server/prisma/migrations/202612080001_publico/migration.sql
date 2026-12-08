BEGIN;
CREATE TABLE recuperacoes_senha (
  usuario_id uuid PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expira_em timestamptz(3) NOT NULL
);
CREATE TABLE solicitacoes_acesso (
  usuario_id uuid PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE,
  instituicao_id uuid NOT NULL REFERENCES instituicoes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  criada_em timestamptz(3) NOT NULL DEFAULT now(),
  situacao text NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente','aprovada','recusada')),
  decidida_em timestamptz(3),
  decidida_por uuid REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE,
  motivo text
);
CREATE INDEX solicitacoes_acesso_instituicao_id_situacao_idx ON solicitacoes_acesso(instituicao_id,situacao);
COMMIT;
