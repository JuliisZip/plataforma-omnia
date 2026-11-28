BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE instituicoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL, codigo_origem text UNIQUE,
 ativa boolean NOT NULL DEFAULT true, criada_em timestamptz(3) NOT NULL DEFAULT now(), encerrada_em timestamptz(3),
 CHECK (ativa = (encerrada_em IS NULL))
);
ALTER TABLE usuarios ADD UNIQUE(id,perfil);
CREATE TABLE vinculos_institucionais (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instituicao_id uuid NOT NULL REFERENCES instituicoes,
 usuario_id uuid NOT NULL, papel perfil NOT NULL, referencia_fonte text NOT NULL CHECK (length(trim(referencia_fonte)) > 0),
 inicio_em timestamptz(3) NOT NULL DEFAULT now(), confirmado_em timestamptz(3), fim_em timestamptz(3),
 confirmado_por uuid REFERENCES usuarios, encerrado_por uuid REFERENCES usuarios,
 FOREIGN KEY(usuario_id,papel) REFERENCES usuarios(id,perfil), UNIQUE(instituicao_id,id),
 UNIQUE(instituicao_id,id,usuario_id,papel), CHECK(fim_em IS NULL OR fim_em > inicio_em),
 EXCLUDE USING gist(instituicao_id WITH =, usuario_id WITH =, tstzrange(inicio_em,fim_em,'[)') WITH &&) WHERE (confirmado_em IS NOT NULL)
);
CREATE INDEX vinculos_usuario_escola ON vinculos_institucionais(usuario_id,instituicao_id,papel,fim_em);
ALTER TABLE turmas ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id), ADD UNIQUE(instituicao_id,id);
ALTER TABLE atividades ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id), ADD UNIQUE(instituicao_id,id);
ALTER TABLE atividade_versoes ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id), ADD UNIQUE(instituicao_id,id);
ALTER TABLE curadorias ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id);
ALTER TABLE aplicacoes ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id), ADD UNIQUE(instituicao_id,id);
ALTER TABLE aplicacao_alunos ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id);
ALTER TABLE progresso_atividades ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id);
ALTER TABLE respostas ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id);
ALTER TABLE feedbacks ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id);
ALTER TABLE notificacoes ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id);
ALTER TABLE favoritos ADD COLUMN instituicao_id uuid REFERENCES instituicoes(id);

-- Dados não classificados preservam sua instituição nula.
ALTER TABLE atividades ADD autor_vinculo_id uuid, ADD papel_autor perfil GENERATED ALWAYS AS ('professor'::perfil) STORED,
 ADD FOREIGN KEY(instituicao_id,autor_vinculo_id,autor_id,papel_autor)
 REFERENCES vinculos_institucionais(instituicao_id,id,usuario_id,papel),
 ADD CHECK ((autor_vinculo_id IS NULL) = (instituicao_id IS NULL));
ALTER TABLE atividade_versoes ADD FOREIGN KEY(instituicao_id,atividade_id) REFERENCES atividades(instituicao_id,id);

CREATE TABLE responsabilidades_docentes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instituicao_id uuid NOT NULL REFERENCES instituicoes,
 turma_id uuid NOT NULL, vinculo_docente_id uuid NOT NULL, professor_id uuid NOT NULL REFERENCES usuarios,
 papel perfil GENERATED ALWAYS AS ('professor'::perfil) STORED,
 inicio_em timestamptz(3) NOT NULL DEFAULT now(), fim_em timestamptz(3), motivo_fim text,
 FOREIGN KEY(instituicao_id,turma_id) REFERENCES turmas(instituicao_id,id),
 FOREIGN KEY(instituicao_id,vinculo_docente_id,professor_id,papel) REFERENCES vinculos_institucionais(instituicao_id,id,usuario_id,papel),
 UNIQUE(instituicao_id,turma_id,professor_id,id), CHECK(fim_em IS NULL OR fim_em > inicio_em),
 EXCLUDE USING gist(instituicao_id WITH =, turma_id WITH =, tstzrange(inicio_em,fim_em,'[)') WITH &&)
);
CREATE INDEX responsabilidades_docentes_por_vinculo ON responsabilidades_docentes(instituicao_id,vinculo_docente_id,fim_em);
CREATE TABLE periodos_matricula (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instituicao_id uuid NOT NULL REFERENCES instituicoes,
 turma_id uuid NOT NULL, vinculo_discente_id uuid NOT NULL, aluno_id uuid NOT NULL REFERENCES usuarios,
 papel perfil GENERATED ALWAYS AS ('aluno'::perfil) STORED,
 inicio_em timestamptz(3) NOT NULL DEFAULT now(), fim_em timestamptz(3), motivo_fim text,
 em_acompanhamento boolean NOT NULL DEFAULT false,
 FOREIGN KEY(instituicao_id,turma_id) REFERENCES turmas(instituicao_id,id),
 FOREIGN KEY(instituicao_id,vinculo_discente_id,aluno_id,papel) REFERENCES vinculos_institucionais(instituicao_id,id,usuario_id,papel),
 UNIQUE(instituicao_id,turma_id,aluno_id,id), CHECK(fim_em IS NULL OR fim_em > inicio_em),
 EXCLUDE USING gist(instituicao_id WITH =, turma_id WITH =, aluno_id WITH =, tstzrange(inicio_em,fim_em,'[)') WITH &&)
);
CREATE INDEX periodos_matricula_por_vinculo ON periodos_matricula(instituicao_id,vinculo_discente_id,fim_em);
CREATE TABLE designacoes_curadoria (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instituicao_id uuid NOT NULL REFERENCES instituicoes,
 versao_id uuid NOT NULL, vinculo_psicologo_id uuid NOT NULL, psicologo_id uuid NOT NULL REFERENCES usuarios,
 papel perfil GENERATED ALWAYS AS ('psicologo'::perfil) STORED,
 inicio_em timestamptz(3) NOT NULL DEFAULT now(), fim_em timestamptz(3), motivo_fim text,
 designado_por_vinculo_id uuid NOT NULL, FOREIGN KEY(instituicao_id,designado_por_vinculo_id) REFERENCES vinculos_institucionais(instituicao_id,id),
 FOREIGN KEY(instituicao_id,versao_id) REFERENCES atividade_versoes(instituicao_id,id),
 FOREIGN KEY(instituicao_id,vinculo_psicologo_id,psicologo_id,papel) REFERENCES vinculos_institucionais(instituicao_id,id,usuario_id,papel),
 UNIQUE(instituicao_id,versao_id,psicologo_id,id), CHECK(fim_em IS NULL OR fim_em > inicio_em),
 EXCLUDE USING gist(instituicao_id WITH =, versao_id WITH =, tstzrange(inicio_em,fim_em,'[)') WITH &&)
);
CREATE INDEX designacoes_curadoria_por_vinculo ON designacoes_curadoria(instituicao_id,vinculo_psicologo_id,fim_em);
ALTER TABLE curadorias ADD designacao_id uuid UNIQUE,
 ADD FOREIGN KEY(instituicao_id,versao_id,psicologo_id,designacao_id)
 REFERENCES designacoes_curadoria(instituicao_id,versao_id,psicologo_id,id),
 ADD CHECK ((instituicao_id IS NULL) = (designacao_id IS NULL));
ALTER TABLE aplicacoes ADD responsabilidade_id uuid,
 ADD FOREIGN KEY(instituicao_id,turma_id,professor_id,responsabilidade_id) REFERENCES responsabilidades_docentes(instituicao_id,turma_id,professor_id,id),
 ADD FOREIGN KEY(instituicao_id,versao_id) REFERENCES atividade_versoes(instituicao_id,id),
 ADD UNIQUE(instituicao_id,turma_id,id), ADD CHECK ((instituicao_id IS NULL) = (responsabilidade_id IS NULL));
ALTER TABLE aplicacao_alunos ADD turma_id uuid, ADD periodo_matricula_id uuid,
 ADD FOREIGN KEY(instituicao_id,turma_id,aplicacao_id) REFERENCES aplicacoes(instituicao_id,turma_id,id),
 ADD FOREIGN KEY(instituicao_id,turma_id,aluno_id,periodo_matricula_id) REFERENCES periodos_matricula(instituicao_id,turma_id,aluno_id,id),
 ADD UNIQUE(instituicao_id,aplicacao_id,aluno_id),
 ADD CHECK (num_nonnulls(instituicao_id,turma_id,periodo_matricula_id) IN (0,3));
CREATE INDEX destinatarios_periodo ON aplicacao_alunos(periodo_matricula_id,revogado_em);
CREATE INDEX destinatarios_escola ON aplicacao_alunos(instituicao_id,aluno_id,revogado_em);
ALTER TABLE progresso_atividades ADD FOREIGN KEY(instituicao_id,aplicacao_id,aluno_id) REFERENCES aplicacao_alunos(instituicao_id,aplicacao_id,aluno_id);
ALTER TABLE respostas ADD FOREIGN KEY(instituicao_id,aplicacao_id,aluno_id) REFERENCES aplicacao_alunos(instituicao_id,aplicacao_id,aluno_id);
ALTER TABLE feedbacks ADD FOREIGN KEY(instituicao_id,aplicacao_id,aluno_id) REFERENCES aplicacao_alunos(instituicao_id,aplicacao_id,aluno_id);
ALTER TABLE notificacoes ADD aplicacao_id uuid,
 ADD FOREIGN KEY(instituicao_id,aplicacao_id,usuario_id) REFERENCES aplicacao_alunos(instituicao_id,aplicacao_id,aluno_id),
 ADD FOREIGN KEY(instituicao_id,atividade_id) REFERENCES atividades(instituicao_id,id);
ALTER TABLE favoritos ADD FOREIGN KEY(instituicao_id,atividade_id) REFERENCES atividades(instituicao_id,id);
CREATE TABLE eventos_gestao (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instituicao_id uuid NOT NULL REFERENCES instituicoes,
 ator_usuario_id uuid NOT NULL REFERENCES usuarios, ator_vinculo_id uuid, operacao text NOT NULL,
 entidade text NOT NULL, chave_recurso text NOT NULL, motivo text NOT NULL, ocorrido_em timestamptz(3) NOT NULL DEFAULT now(),
 referencia_lote uuid, FOREIGN KEY(instituicao_id,ator_vinculo_id) REFERENCES vinculos_institucionais(instituicao_id,id)
);
CREATE TABLE conciliacao_legado (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lote_id uuid NOT NULL, tabela_origem text NOT NULL, chave_origem text NOT NULL,
 estado text NOT NULL CHECK (estado IN ('pendente','confirmado','conflito')), instituicao_candidata_id uuid REFERENCES instituicoes,
 referencia_fonte text, revisor_id uuid REFERENCES usuarios, registrado_em timestamptz(3) NOT NULL DEFAULT now(),
 UNIQUE(lote_id,tabela_origem,chave_origem), CHECK(estado <> 'confirmado' OR
 (instituicao_candidata_id IS NOT NULL AND referencia_fonte IS NOT NULL AND revisor_id IS NOT NULL))
);
CREATE INDEX eventos_escola ON eventos_gestao(instituicao_id,ocorrido_em);
CREATE INDEX conciliacao_estado ON conciliacao_legado(estado,lote_id);
COMMIT;
