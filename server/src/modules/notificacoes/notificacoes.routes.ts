import { escolar } from '../instituicoes/contexto.js';
import { Router } from 'express';
import { z, uuidSchema } from '../../shared/validation.js';
import { requireAuth } from '../auth/auth.middleware.js';
import { contexto } from '../instituicoes/contexto.js';
import { AppError } from '../../shared/errors.js';
export const notificacoesRouter = Router();
notificacoesRouter.use(requireAuth);
const campos = {
  id: true,
  tipo: true,
  titulo: true,
  mensagem: true,
  atividadeId: true,
  aplicacao_id: true,
  lida: true,
  criadaEm: true,
} as const;
notificacoesRouter.get(
  '/nao-lidas/quantidade',
  escolar(async (_req, res) => {
    const quantidade = await contexto().tx.notificacao.count({
      where: { instituicao_id: contexto().escola, usuarioId: res.locals.auth.usuario.id, lida: false },
    });
    res.json({ success: true, data: { quantidade } });
  }),
);
notificacoesRouter.get(
  '/',
  escolar(async (req, res) => {
    const q = z
      .object({ lida: z.enum(['true', 'false']).optional() })
      .strict()
      .parse(req.query);
    const rows = await contexto().tx.notificacao.findMany({
      where: {
        instituicao_id: contexto().escola,
        usuarioId: res.locals.auth.usuario.id,
        ...(q.lida ? { lida: q.lida === 'true' } : {}),
      },
      select: campos,
      orderBy: [{ criadaEm: 'desc' }, { id: 'desc' }],
    });
    res.json({
      success: true,
      data: rows.map((n) => ({
        id: n.id,
        perfilDestino: res.locals.auth.usuario.perfil,
        tipo: n.tipo,
        titulo: n.titulo,
        mensagem:
          n.tipo === 'atividade_disponibilizada'
            ? 'Consulte as atividades disponíveis no seu painel.'
            : n.mensagem,
        aplicacaoId: n.aplicacao_id ?? undefined,
        atividadeId: n.atividadeId ?? undefined,
        lida: n.lida,
        criadaEm: n.criadaEm.toISOString(),
      })),
    });
  }),
);
notificacoesRouter.patch(
  '/:id/lida',
  escolar(async (req, res) => {
    const id = uuidSchema.parse(req.params.id),
      usuarioId = res.locals.auth.usuario.id;
    const r = await contexto().tx.notificacao.updateMany({
      where: { instituicao_id: contexto().escola, id, usuarioId },
      data: { lida: true },
    });
    if (!r.count) throw new AppError(404, 'NOT_FOUND', 'Notificação não encontrada.');
    const n = await contexto().tx.notificacao.findFirstOrThrow({
      select: campos,
      where: { instituicao_id: contexto().escola, id, usuarioId },
    });
    res.json({
      success: true,
      data: {
        id: n.id,
        perfilDestino: res.locals.auth.usuario.perfil,
        tipo: n.tipo,
        titulo: n.titulo,
        mensagem:
          n.tipo === 'atividade_disponibilizada'
            ? 'Consulte as atividades disponíveis no seu painel.'
            : n.mensagem,
        aplicacaoId: n.aplicacao_id ?? undefined,
        atividadeId: n.atividadeId ?? undefined,
        lida: n.lida,
        criadaEm: n.criadaEm.toISOString(),
      },
    });
  }),
);
notificacoesRouter.patch(
  '/marcar-todas-lidas',
  escolar(async (_req, res) => {
    await contexto().tx.notificacao.updateMany({
      where: { instituicao_id: contexto().escola, usuarioId: res.locals.auth.usuario.id, lida: false },
      data: { lida: true },
    });
    res.json({ success: true, data: { atualizadas: true } });
  }),
);
