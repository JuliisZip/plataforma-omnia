-- Retorno descrito no cabeçalho da 12ª migração (comandos copiados dele), para ensaiar em banco descartável.
DROP INDEX public.biblioteca_busca_pt2_gin;
ALTER TABLE public.biblioteca_publicacoes DROP COLUMN vetor_busca;
CREATE OR REPLACE FUNCTION impedir_mutacao_biblioteca() RETURNS trigger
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
DROP FUNCTION public.biblioteca_vetor_pt_v2(text, text[], text, text, text, text[]);
DROP FUNCTION public.biblioteca_tsvector_pt(text);
DROP FUNCTION public.biblioteca_dobrar_pt(text);
DROP FUNCTION public.biblioteca_preparar_pt(text);