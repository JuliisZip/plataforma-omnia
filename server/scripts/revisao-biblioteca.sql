-- Executar exclusivamente em sessão psql autorizada da operação central.
-- Fornecer via -v: publicacao, responsavel (UUID da conta do operador), motivo,
-- acao (suspender, manter_suspensao, liberar_nova_autorizacao, preservar_derivado)
-- e derivado (vazio exceto para decisão individual). Revisar a identidade do
-- operador antes do acesso ao banco. Nenhuma rota HTTP concede esta capacidade.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('omnia.revisao.publicacao', :'publicacao', true),
       set_config('omnia.revisao.ator', :'responsavel', true),
       set_config('omnia.revisao.acao', :'acao', true),
       set_config('omnia.revisao.derivado', :'derivado', true);
SELECT set_config('omnia.revisao.motivo', :'motivo', true) IS NOT NULL AS motivo_recebido;
DO $revisao$
DECLARE
 p biblioteca_publicacoes%ROWTYPE;
 ator uuid := current_setting('omnia.revisao.ator')::uuid;
 acao text := current_setting('omnia.revisao.acao');
 motivo text := trim(current_setting('omnia.revisao.motivo'));
 alvo text;
 destino uuid;
BEGIN
 IF session_user::text <> 'omnia_revisor_' || ator::text
 THEN RAISE EXCEPTION 'Use o login PostgreSQL individual associado ao responsável'; END IF;
 IF length(motivo) NOT BETWEEN 3 AND 500 OR NOT EXISTS(SELECT FROM usuarios WHERE id=ator AND ativo)
 THEN RAISE EXCEPTION 'Responsável e justificativa obrigatórios'; END IF;
 SELECT * INTO STRICT p FROM biblioteca_publicacoes WHERE id=current_setting('omnia.revisao.publicacao')::uuid;
 PERFORM id FROM atividade_versoes WHERE id=p.versao_origem FOR UPDATE;
 PERFORM id FROM biblioteca_publicacoes WHERE id=p.id FOR UPDATE;
 alvo:=p.versao_origem::text; destino:=p.escola_origem;
 IF acao='suspender' THEN
   UPDATE biblioteca_publicacoes SET retirada_em=clock_timestamp()
   WHERE versao_origem=p.versao_origem AND retirada_em IS NULL;
 ELSIF acao IN ('manter_suspensao','liberar_nova_autorizacao','preservar_derivado') THEN
   IF NOT EXISTS(SELECT FROM eventos_gestao WHERE entidade='biblioteca_versao' AND operacao='suspender' AND chave_recurso=alvo)
   THEN RAISE EXCEPTION 'Caso sem suspensão registrada'; END IF;
   IF acao='preservar_derivado' THEN
     SELECT atividade_derivada::text, escola_destino INTO STRICT alvo,destino FROM biblioteca_origens
     WHERE publicacao_id=p.id AND atividade_derivada=current_setting('omnia.revisao.derivado')::uuid;
   END IF;
 ELSE RAISE EXCEPTION 'Decisão inválida'; END IF;
 INSERT INTO eventos_gestao(instituicao_id,ator_usuario_id,operacao,entidade,chave_recurso,motivo,ocorrido_em)
 VALUES(destino,ator,acao,CASE WHEN acao='preservar_derivado' THEN 'biblioteca_derivado' ELSE 'biblioteca_versao' END,
 alvo,format('[sessão %s; publicação %s] %s',session_user,p.id,motivo),clock_timestamp());
END;
$revisao$;
COMMIT;
