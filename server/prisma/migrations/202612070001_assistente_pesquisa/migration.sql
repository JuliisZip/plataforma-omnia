-- 13ª migração: tabelas de apoio ao assistente de pesquisa da biblioteca (Fase 5, Fatia 1).
--
-- OBJETIVO. Criar o espaço no banco para (1) listas de sinônimos versionadas e imutáveis depois de publicadas,
-- (2) o contador de uso por usuário (limite por minuto e por dia) e (3) a trilha de auditoria SEM texto livre.
-- Esta migração só ACRESCENTA: 4 tabelas, 1 função de gatilho (public.impedir_mutacao_assistente) e 3 gatilhos.
-- Não altera, não remove e não lê nenhum objeto existente, exceto: as chaves estrangeiras para public.usuarios e o uso de
-- public.biblioteca_dobrar_pt (criada na 12ª migração, 202612060001_normalizacao_busca) numa restrição CHECK.
-- Não instala extensão, não cria tipo e não grava dado. NADA no aplicativo passa a usar estes objetos até que outra
-- etapa, com outra aprovação, acrescente a rota e o código. Depende da 12ª migração (a função de dobra de acentos).
--
-- TABELAS.
--   assistente_sinonimo_versoes  versões da lista de sinônimos: estado rascunho -> publicada -> arquivada.
--   assistente_sinonimo_termos   termos de cada versão, já normalizados, agrupados por "grupo" (termos do mesmo grupo são sinônimos).
--   assistente_uso               contador por usuário e janela ('minuto' ou 'dia').
--   assistente_auditoria         uma linha por consulta ao assistente: só números, resultado e papel; sem consulta, sem termos, sem hash.
--
-- GATILHOS (função única public.impedir_mutacao_assistente, mensagens de erro em português, como impedir_mutacao_biblioteca):
--   Versões:   INSERT só em rascunho. DELETE só de rascunho. UPDATE só rascunho -> publicada (preenchendo publicada_em) ou publicada -> arquivada
--              (preenchendo arquivada_em), com todas as outras colunas iguais; ou a troca de criada_por de preenchido para NULL
--              (efeito do ON DELETE SET NULL). Qualquer outra mudança é recusada.
--   Termos:    INSERT, UPDATE e DELETE só quando a versão pai está em rascunho (lida com FOR SHARE, sem corrida com a publicação).
--   Auditoria: UPDATE só da troca de usuario_id de preenchido para NULL; DELETE só de linhas com mais de 180 dias.
--
-- RETENÇÃO. A auditoria é mantida por 180 dias: o gatilho só permite apagar linhas com ocorrida_em anterior a now() - 180 dias.
-- O apagamento é feito por um script de manutenção (não faz parte desta migração). As linhas de assistente_uso com mais de
-- 7 dias também são removidas por script, não nesta migração; o gatilho não protege essa tabela.
--
-- INCREMENTO ATÔMICO DO USO (padrão para o código futuro, uma única instrução, sem ler antes de gravar):
--   INSERT INTO public.assistente_uso (usuario_id, janela, inicio, contagem) VALUES ($1, $2, $3, 1)
--   ON CONFLICT (usuario_id, janela, inicio) DO UPDATE SET contagem = assistente_uso.contagem + 1 RETURNING contagem;
-- "inicio" é o começo da janela (minuto ou dia) calculado pelo aplicativo sempre da mesma forma; o aplicativo compara a
-- contagem devolvida com o limite. A contagem registra as tentativas, inclusive as acima do limite.
--
-- COMO PUBLICAR UMA VERSÃO. O índice único parcial assistente_sinonimo_uma_publicada admite NO MÁXIMO UMA versão publicada.
-- Como ele é verificado a cada instrução, a ordem tem de ser: primeiro ARQUIVAR a publicada anterior e depois PUBLICAR a nova,
-- na MESMA transação (publicar primeiro violaria o índice). Rascunhos podem coexistir sem limite.
--
-- BLOQUEIOS. Criar tabelas novas não bloqueia as existentes, com uma exceção: as chaves estrangeiras para public.usuarios
-- (criada_por, assistente_uso.usuario_id, assistente_auditoria.usuario_id) tomam, durante a criação, um bloqueio breve na tabela
-- de usuários (no PostgreSQL, SHARE ROW EXCLUSIVE: leituras continuam, escritas esperam alguns milissegundos). Nenhuma tabela
-- existente é reescrita. A medição do bloqueio fica para o ensaio.
--
-- FORA DESTA MIGRAÇÃO. Os sinônimos reais (o conteúdo da lista), o filtro de dados pessoais na consulta, qualquer lista ou
-- tratamento de termos de saúde, a rota do assistente e as variáveis de configuração. Também não há rotina de expurgo.
--
-- OBSERVAÇÃO PARA A ETAPA DE APLICAÇÃO. As quatro tabelas não estão no schema.prisma de propósito (só o SQL cru as usará).
-- Por isso, depois que esta migração for aplicada, o teste server/tests/prisma-diff.integration.test.ts (guarda do
-- prisma migrate diff) passará a divergir: o diff proporá remover estas tabelas. Isso será tratado na etapa de aplicação,
-- não agora.
--
-- LIMITAÇÕES CONHECIDAS.
--   * O ON DELETE SET NULL (criada_por, auditoria) e o ON DELETE CASCADE (uso) só ocorrem se um usuário for apagado de verdade.
--     Hoje o aplicativo não apaga usuários e, nas demais tabelas, as chaves para usuários são ON DELETE RESTRICT.
--   * Os gatilhos são por linha e não impedem TRUNCATE, DROP TABLE, o superusuário nem session_replication_role = replica
--     (recurso usado só nas limpezas de teste).
--   * O gatilho de auditoria não cobre INSERT: uma linha de auditoria pode ser inserida com qualquer data.
--   * O banco não exige que uma versão tenha termos, nem que cada grupo tenha 2 ou mais termos, nem que arquivada_em seja
--     posterior a publicada_em; isso é tarefa do passo de publicação do código futuro.
--   * A restrição de termo normalizado depende de public.biblioteca_dobrar_pt, cujo lower() depende do agrupamento (collation)
--     do banco. Se o agrupamento mudar, as linhas existentes devem ser revalidadas.
--   * O CHECK de papel da auditoria aceita só 'professor' e 'aluno' (os papéis que usam o assistente); aceitar outro papel
--     exige uma nova migração.
--   * Uma versão em rascunho não pode ser editada diretamente (nem o número): corrige-se apagando o rascunho e criando outro.
--
-- RETORNO (se a migração for aplicada e depois descartada, e nada a usar; os dados das tabelas são perdidos):
--   DROP TRIGGER proteger_assistente_auditoria ON public.assistente_auditoria;
--   DROP TRIGGER proteger_assistente_termo ON public.assistente_sinonimo_termos;
--   DROP TRIGGER proteger_assistente_versao ON public.assistente_sinonimo_versoes;
--   DROP FUNCTION public.impedir_mutacao_assistente();
--   DROP TABLE public.assistente_auditoria;
--   DROP TABLE public.assistente_uso;
--   DROP TABLE public.assistente_sinonimo_termos;
--   DROP TABLE public.assistente_sinonimo_versoes;

CREATE TABLE public.assistente_sinonimo_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero integer NOT NULL,
  estado text NOT NULL DEFAULT 'rascunho',
  criada_em timestamptz(3) NOT NULL DEFAULT now(),
  publicada_em timestamptz(3),
  arquivada_em timestamptz(3),
  criada_por uuid,
  CONSTRAINT assistente_sinonimo_versoes_numero_key UNIQUE (numero),
  CONSTRAINT assistente_sinonimo_versoes_numero_positivo CHECK (numero > 0),
  CONSTRAINT assistente_sinonimo_versoes_estado CHECK (estado IN ('rascunho', 'publicada', 'arquivada')),
  CONSTRAINT assistente_sinonimo_versoes_datas CHECK (
    (estado = 'rascunho' AND publicada_em IS NULL AND arquivada_em IS NULL)
    OR (estado = 'publicada' AND publicada_em IS NOT NULL AND arquivada_em IS NULL)
    OR (estado = 'arquivada' AND publicada_em IS NOT NULL AND arquivada_em IS NOT NULL)
  ),
  CONSTRAINT assistente_sinonimo_versoes_criada_por_fkey
    FOREIGN KEY (criada_por) REFERENCES public.usuarios(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX assistente_sinonimo_uma_publicada
  ON public.assistente_sinonimo_versoes (estado) WHERE estado = 'publicada';

CREATE TABLE public.assistente_sinonimo_termos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  versao_id uuid NOT NULL,
  grupo integer NOT NULL,
  termo text NOT NULL,
  CONSTRAINT assistente_sinonimo_termos_versao_fkey
    FOREIGN KEY (versao_id) REFERENCES public.assistente_sinonimo_versoes(id) ON DELETE RESTRICT,
  CONSTRAINT assistente_sinonimo_termos_grupo_positivo CHECK (grupo > 0),
  CONSTRAINT assistente_sinonimo_termos_normalizado CHECK (termo = public.biblioteca_dobrar_pt(termo)),
  CONSTRAINT assistente_sinonimo_termos_aparado CHECK (termo = btrim(termo)),
  CONSTRAINT assistente_sinonimo_termos_tamanho CHECK (char_length(termo) BETWEEN 2 AND 60),
  CONSTRAINT assistente_sinonimo_termos_versao_termo_key UNIQUE (versao_id, termo)
);
CREATE INDEX assistente_sinonimo_termos_grupo
  ON public.assistente_sinonimo_termos (versao_id, grupo);

CREATE TABLE public.assistente_uso (
  usuario_id uuid NOT NULL,
  janela text NOT NULL,
  inicio timestamptz(3) NOT NULL,
  contagem integer NOT NULL DEFAULT 0,
  CONSTRAINT assistente_uso_pkey PRIMARY KEY (usuario_id, janela, inicio),
  CONSTRAINT assistente_uso_usuario_fkey
    FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE,
  CONSTRAINT assistente_uso_janela CHECK (janela IN ('minuto', 'dia')),
  CONSTRAINT assistente_uso_contagem_nao_negativa CHECK (contagem >= 0)
);
CREATE INDEX assistente_uso_inicio ON public.assistente_uso (inicio);

CREATE TABLE public.assistente_auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ocorrida_em timestamptz(3) NOT NULL DEFAULT now(),
  usuario_id uuid,
  papel text NOT NULL,
  resultado text NOT NULL,
  tamanho_consulta integer,
  n_termos integer,
  duracao_ms integer,
  n_internos integer NOT NULL DEFAULT 0,
  n_externos integer NOT NULL DEFAULT 0,
  versao_sinonimos_id uuid,
  CONSTRAINT assistente_auditoria_usuario_fkey
    FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE SET NULL,
  CONSTRAINT assistente_auditoria_versao_sinonimos_fkey
    FOREIGN KEY (versao_sinonimos_id) REFERENCES public.assistente_sinonimo_versoes(id) ON DELETE RESTRICT,
  CONSTRAINT assistente_auditoria_papel CHECK (papel IN ('professor', 'aluno')),
  CONSTRAINT assistente_auditoria_resultado CHECK (
    resultado IN ('atendida', 'sem_resultado', 'recusada_dado_pessoal', 'limite_minuto', 'limite_dia', 'erro')
  ),
  CONSTRAINT assistente_auditoria_tamanho_consulta_nao_negativo CHECK (tamanho_consulta >= 0),
  CONSTRAINT assistente_auditoria_n_termos_nao_negativo CHECK (n_termos >= 0),
  CONSTRAINT assistente_auditoria_duracao_nao_negativa CHECK (duracao_ms >= 0),
  CONSTRAINT assistente_auditoria_n_internos_nao_negativo CHECK (n_internos >= 0),
  CONSTRAINT assistente_auditoria_n_externos_nao_negativo CHECK (n_externos >= 0)
);
CREATE INDEX assistente_auditoria_ocorrida ON public.assistente_auditoria (ocorrida_em);
CREATE INDEX assistente_auditoria_usuario ON public.assistente_auditoria (usuario_id, ocorrida_em);

CREATE FUNCTION public.impedir_mutacao_assistente() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  estado_pai text;
BEGIN
  IF TG_TABLE_NAME = 'assistente_sinonimo_versoes' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.estado = 'rascunho' THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'Uma versão de sinônimos só pode ser criada em rascunho';
    END IF;
    IF TG_OP = 'DELETE' THEN
      IF OLD.estado = 'rascunho' THEN
        RETURN OLD;
      END IF;
      RAISE EXCEPTION 'Só é possível apagar uma versão de sinônimos que está em rascunho';
    END IF;
    -- UPDATE (a): publicar (rascunho -> publicada) ou arquivar (publicada -> arquivada), sem mudar mais nada.
    IF (to_jsonb(OLD) - 'estado' - 'publicada_em' - 'arquivada_em') = (to_jsonb(NEW) - 'estado' - 'publicada_em' - 'arquivada_em') THEN
      IF OLD.estado = 'rascunho' AND NEW.estado = 'publicada'
         AND OLD.publicada_em IS NULL AND NEW.publicada_em IS NOT NULL
         AND OLD.arquivada_em IS NULL AND NEW.arquivada_em IS NULL THEN
        RETURN NEW;
      END IF;
      IF OLD.estado = 'publicada' AND NEW.estado = 'arquivada'
         AND NEW.publicada_em IS NOT DISTINCT FROM OLD.publicada_em
         AND OLD.arquivada_em IS NULL AND NEW.arquivada_em IS NOT NULL THEN
        RETURN NEW;
      END IF;
    END IF;
    -- UPDATE (b): a identificação de quem criou some (efeito do ON DELETE SET NULL), sem mudar mais nada.
    IF OLD.criada_por IS NOT NULL AND NEW.criada_por IS NULL
       AND (to_jsonb(OLD) - 'criada_por') = (to_jsonb(NEW) - 'criada_por') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Versão de sinônimos só pode ser publicada, arquivada ou perder a identificação de quem a criou';
  END IF;

  IF TG_TABLE_NAME = 'assistente_sinonimo_termos' THEN
    -- FOR SHARE: a publicação da versão (UPDATE do estado) espera esta transação e, ao contrário, esta espera a publicação
    -- e então enxerga o estado novo; assim nenhum termo entra ou sai de uma versão que acabou de ser publicada.
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
      SELECT v.estado INTO estado_pai FROM public.assistente_sinonimo_versoes v WHERE v.id = NEW.versao_id FOR SHARE;
      IF estado_pai IS DISTINCT FROM 'rascunho' THEN
        RAISE EXCEPTION 'Os termos só podem mudar em uma versão de sinônimos que existe e está em rascunho';
      END IF;
    END IF;
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
      SELECT v.estado INTO estado_pai FROM public.assistente_sinonimo_versoes v WHERE v.id = OLD.versao_id FOR SHARE;
      IF estado_pai IS DISTINCT FROM 'rascunho' THEN
        RAISE EXCEPTION 'Os termos só podem mudar em uma versão de sinônimos que existe e está em rascunho';
      END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'assistente_auditoria' THEN
    IF TG_OP = 'UPDATE' THEN
      IF OLD.usuario_id IS NOT NULL AND NEW.usuario_id IS NULL
         AND (to_jsonb(OLD) - 'usuario_id') = (to_jsonb(NEW) - 'usuario_id') THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'O registro de auditoria do assistente só pode perder a identificação do usuário';
    END IF;
    IF OLD.ocorrida_em < now() - interval '180 days' THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'O registro de auditoria do assistente só pode ser apagado depois de 180 dias';
  END IF;

  RAISE EXCEPTION 'Tabela sem regra de proteção do assistente';
END;
$$;

CREATE TRIGGER proteger_assistente_versao BEFORE INSERT OR UPDATE OR DELETE ON public.assistente_sinonimo_versoes
  FOR EACH ROW EXECUTE FUNCTION public.impedir_mutacao_assistente();
CREATE TRIGGER proteger_assistente_termo BEFORE INSERT OR UPDATE OR DELETE ON public.assistente_sinonimo_termos
  FOR EACH ROW EXECUTE FUNCTION public.impedir_mutacao_assistente();
CREATE TRIGGER proteger_assistente_auditoria BEFORE UPDATE OR DELETE ON public.assistente_auditoria
  FOR EACH ROW EXECUTE FUNCTION public.impedir_mutacao_assistente();
