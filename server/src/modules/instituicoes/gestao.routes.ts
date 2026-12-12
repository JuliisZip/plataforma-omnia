import { Router } from 'express';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { z, uuidSchema as uuid } from '../../shared/validation.js';
import { AppError } from '../../shared/errors.js';
import { contexto, escolar, confirmado, vigente } from './contexto.js';
import { matricular, remover } from '../turmas/turmas.service.js';
import { aprovarLote } from './legado.js';

export const gestaoRouter = Router();
gestaoRouter.use(requireAuth, requireRole('admin'));
const motivo = z.string().trim().min(3).max(500);
const ausente = () => new AppError(404, 'NOT_FOUND', 'Registro institucional não encontrado.');
async function evento(operacao: string, entidade: string, chave: string, razao: string) {
  const { tx, escola, ator, vinculo } = contexto();
  await tx.eventos_gestao.create({
    data: {
      instituicao_id: escola,
      ator_usuario_id: ator,
      ator_vinculo_id: vinculo,
      operacao,
      entidade,
      chave_recurso: chave,
      motivo: razao,
    },
  });
}
async function alvo(id: string, papel: 'professor' | 'psicologo') {
  const { tx, escola } = contexto();
  const v = await tx.vinculos_institucionais.findFirst({
    where: { id, instituicao_id: escola, papel, ...confirmado() },
  });
  if (!v) throw ausente();
  return v;
}
// Apenas administradores confirmados da instituição selecionada podem decidir.
gestaoRouter.get('/solicitacoes-acesso', escolar(async (_req, res) => {
  const {tx, escola} = contexto();
  const rows = await tx.solicitacaoAcesso.findMany({where: {instituicaoId: escola, situacao: 'pendente'}, select: {usuarioId: true, criadaEm: true, usuario: {select: {nome: true, email: true, perfil: true}}}, orderBy: {criadaEm: 'asc'}});
  res.json({success: true, data: rows});
}));
gestaoRouter.patch('/solicitacoes-acesso/:id', escolar(async (req, res) => {
  const {tx, escola, ator} = contexto();
  const id = uuid.parse(req.params.id);
  const {decisao, motivo: razao} = z.object({decisao: z.enum(['aprovar','recusar']), motivo}).strict().parse(req.body);
  const pedido = await tx.solicitacaoAcesso.findFirst({where: {usuarioId: id, instituicaoId: escola, situacao: 'pendente'}, include: {usuario: true}});
  if (!pedido || pedido.usuario.ativo || !['professor','psicologo'].includes(pedido.usuario.perfil)) throw ausente();
  const agora = new Date();
  if (decisao === 'aprovar') {
    await tx.vinculos_institucionais.create({data: {instituicao_id: escola, usuario_id: id, papel: pedido.usuario.perfil, referencia_fonte: 'Solicitação pública de acesso', inicio_em: agora, confirmado_em: agora, confirmado_por: ator}});
    await tx.usuario.update({where: {id}, data: {ativo: true}});
  }
  await tx.solicitacaoAcesso.update({where: {usuarioId: id}, data: {situacao: decisao === 'aprovar' ? 'aprovada' : 'recusada', decididaEm: agora, decididaPor: ator, motivo: razao}});
  await evento(decisao, 'solicitacao_acesso', id, razao);
  res.status(204).end();
}));
gestaoRouter.get(
  '/vinculos',
  escolar(async (_req, res) => {
    const { tx, escola } = contexto();
    const rows = await tx.vinculos_institucionais.findMany({
      where: { instituicao_id: escola },
      select: { id: true, usuario_id: true, papel: true, confirmado_em: true, inicio_em: true, fim_em: true },
    });
    res.json({ success: true, data: rows });
  }),
);
gestaoRouter.patch(
  '/vinculos/:id/confirmar',
  escolar(async (req, res) => {
    const { tx, escola, ator } = contexto(),
      { motivo: razao } = z.object({ motivo }).strict().parse(req.body);
    const id = uuid.parse(req.params.id);
    // Somente registros previamente importados por procedimento controlado.
    const r = await tx.vinculos_institucionais.updateMany({
      where: {
        id,
        instituicao_id: escola,
        usuario_id: { not: ator },
        papel: { not: 'admin' },
        confirmado_em: null,
        fim_em: null,
      },
      data: { confirmado_em: new Date(), confirmado_por: ator },
    });
    if (!r.count) throw ausente();
    await evento('confirmar', 'vinculo', id, razao);
    res.status(204).end();
  }),
);
gestaoRouter.patch(
  '/vinculos/:id/encerrar',
  escolar(async (req, res) => {
    const { tx, escola, ator } = contexto(),
      id = uuid.parse(req.params.id),
      { motivo: razao } = z.object({ motivo }).strict().parse(req.body);
    const v = await tx.vinculos_institucionais.findFirst({
      where: { id, instituicao_id: escola, usuario_id: { not: ator }, papel: { not: 'admin' }, ...vigente() },
    });
    if (!v) throw ausente();
    const fim = new Date();
    const periodos = await tx.periodos_matricula.findMany({
      where: { instituicao_id: escola, vinculo_discente_id: id, ...vigente() },
    });
    for (const periodo of periodos) await remover(ator, periodo.turma_id, periodo.aluno_id);
    await tx.designacoes_curadoria.updateMany({
      where: { instituicao_id: escola, vinculo_psicologo_id: id, fim_em: null },
      data: { fim_em: fim, motivo_fim: razao },
    });
    await tx.responsabilidades_docentes.updateMany({
      where: { instituicao_id: escola, vinculo_docente_id: id, fim_em: null },
      data: { fim_em: fim, motivo_fim: razao },
    });
    await tx.vinculos_institucionais.update({
      where: { id },
      data: { fim_em: new Date(), encerrado_por: ator },
    });
    const retiradas = await tx.$queryRaw<{id:string}[]>`UPDATE biblioteca_publicacoes SET retirada_em=clock_timestamp()
      WHERE escola_origem=${escola}::uuid AND vinculo_publicador=${id}::uuid AND retirada_em IS NULL RETURNING id`;
    for(const p of retiradas) await evento('retirar','biblioteca_publicacao',p.id,'Encerramento do vínculo: '+razao);
    await evento('encerrar', 'vinculo', id, razao);
    res.status(204).end();
  }),
);
gestaoRouter.put(
  '/turmas/:id/responsabilidade',
  escolar(async (req, res) => {
    const { tx, escola } = contexto(),
      turma_id = uuid.parse(req.params.id),
      { vinculoId, motivo: razao } = z.object({ vinculoId: uuid, motivo }).strict().parse(req.body);
    const novo = await alvo(vinculoId, 'professor');
    if (!(await tx.turma.count({ where: { id: turma_id, instituicao_id: escola } }))) throw ausente();
    const fim = new Date();
    await tx.responsabilidades_docentes.updateMany({
      where: { instituicao_id: escola, turma_id, fim_em: null },
      data: { fim_em: fim, motivo_fim: razao },
    });
    await tx.responsabilidades_docentes.create({
      data: {
        instituicao_id: escola,
        turma_id,
        inicio_em: fim,
        professor_id: novo.usuario_id,
        vinculo_docente_id: novo.id,
      },
    });
    await evento('transferir', 'turma', turma_id, razao);
    res.status(204).end();
  }),
);
// O token inclui a última designação encerrada para distinguir dois períodos sem revisor.
function tokenDesignacao(d?: { id: string; fim_em: Date | null }) {
  return d ? d.id + (d.fim_em ? '/' + d.fim_em.toISOString() : '') : null;
}
const ordemDesignacao = [{ inicio_em: 'desc' }, { id: 'desc' }] as const;
gestaoRouter.get('/psicologos-elegiveis', escolar(async (_req, res) => {
  const { tx, escola } = contexto();
  const candidatos = await tx.vinculos_institucionais.findMany({
    where: { instituicao_id: escola, papel: 'psicologo', ...confirmado(),
      usuarios_vinculos_institucionais_usuario_id_papelTousuarios: { ativo: true, perfil: 'psicologo' } },
    select: { id: true, usuarios_vinculos_institucionais_usuario_id_papelTousuarios: { select: { nome: true } } },
    orderBy: { id: 'asc' },
  });
  res.json({success:true,data:candidatos.map(v => ({id:v.id,nome:v.usuarios_vinculos_institucionais_usuario_id_papelTousuarios.nome}))});
}));
gestaoRouter.get(
  '/versoes-pendentes',
  escolar(async (_req, res) => {
    const { tx, escola } = contexto();
    const rows = await tx.atividadeVersao.findMany({
      where: { instituicao_id: escola, status: 'em_analise' },
      select: {
        id: true,
        atividadeId: true,
        numero: true,
        enviadaEm: true,
        titulo: true, status: true,
        designacoes_curadoria: { take: 1, orderBy: [...ordemDesignacao],
          select: { id:true, fim_em:true, vinculo_psicologo_id:true, usuarios:{select:{nome:true}} } },
      },
    });
    res.json({ success: true, data: rows.map(({ designacoes_curadoria, ...v }) => {
      const d = designacoes_curadoria[0];
      return { ...v, esperada: tokenDesignacao(d), revisor: d && !d.fim_em ? {id:d.vinculo_psicologo_id,nome:d.usuarios.nome} : null };
    }) });
  }),
);
gestaoRouter.put(
  '/versoes/:id/designacao',
  escolar(async (req, res) => {
    const { tx, escola, vinculo } = contexto(),
      versao_id = uuid.parse(req.params.id),
      { vinculoId, motivo: razao, esperada } = z.object({ vinculoId: uuid, motivo, esperada:z.string().max(80).nullable() }).strict().parse(req.body);
    const novo = await alvo(vinculoId, 'psicologo');
    const elegivel = await tx.$queryRaw<{id:string}[]>`SELECT id FROM usuarios WHERE id=${novo.usuario_id}::uuid AND ativo AND perfil='psicologo' FOR SHARE`;
    if (!elegivel.length) throw ausente();
    const versao = await tx.atividadeVersao.findFirst({
      where: { id: versao_id, instituicao_id: escola, status: 'em_analise' },
      select: { atividadeId: true },
    });
    if (!versao) throw ausente();
    const anterior = await tx.designacoes_curadoria.findFirst({
      where:{instituicao_id:escola,versao_id}, orderBy:[...ordemDesignacao], select:{id:true,fim_em:true,inicio_em:true},
    });
    if (tokenDesignacao(anterior ?? undefined) !== esperada)
      throw new AppError(409,'CONFLICT','A designação mudou. Confira a fila atualizada.');
    const fim = new Date(Math.max(Date.now(), (anterior?.inicio_em.getTime() ?? 0) + 1));
    await tx.designacoes_curadoria.updateMany({
      where: { instituicao_id: escola, versao_id, fim_em: null },
      data: { fim_em: fim, motivo_fim: razao },
    });
    await tx.designacoes_curadoria.create({
      data: {
        instituicao_id: escola,
        versao_id,
        inicio_em: fim,
        vinculo_psicologo_id: novo.id,
        psicologo_id: novo.usuario_id,
        designado_por_vinculo_id: vinculo,
      },
    });
    // Aviso para o revisor efetivamente designado; a fila continua validando o vínculo vigente.
    await tx.notificacao.create({ data: {
      instituicao_id: escola, usuarioId: novo.usuario_id, atividadeId: versao.atividadeId,
      tipo: 'curadoria_designada', titulo: 'Atividade designada para revisão',
      mensagem: 'Você recebeu uma atividade para revisar. Consulte sua fila de curadoria.',
    } });
    await evento('designar', 'versao', versao_id, razao);
    res.status(204).end();
  }),
);
gestaoRouter.put(
  '/turmas/:id/matriculas/:aluno',
  escolar(async (req, res) => {
    const turma = uuid.parse(req.params.id),
      aluno = uuid.parse(req.params.aluno),
      { motivo: razao } = z.object({ motivo }).strict().parse(req.body);
    await matricular(contexto().ator, turma, aluno);
    await evento('matricular', 'turma/aluno', turma + '/' + aluno, razao);
    res.status(204).end();
  }),
);
gestaoRouter.delete(
  '/turmas/:id/matriculas/:aluno',
  escolar(async (req, res) => {
    const turma = uuid.parse(req.params.id),
      aluno = uuid.parse(req.params.aluno),
      { motivo: razao } = z.object({ motivo }).strict().parse(req.body);
    await remover(contexto().ator, turma, aluno);
    await evento('desvincular', 'turma/aluno', turma + '/' + aluno, razao);
    res.status(204).end();
  }),
);
gestaoRouter.post(
  '/lotes/:id/aprovar',
  escolar(async (req, res) => {
    const lote = uuid.parse(req.params.id);
    const quantidade = await aprovarLote(lote);
    res.json({ success: true, data: { quantidade } });
  }),
);
