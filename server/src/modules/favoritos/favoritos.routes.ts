import { escolar } from '../instituicoes/contexto.js';
import { Router } from 'express';
import { uuidSchema } from '../../shared/validation.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { contexto } from '../instituicoes/contexto.js';
import { AppError } from '../../shared/errors.js';
export const favoritosRouter = Router();
favoritosRouter.use(requireAuth, requireRole('professor'));
favoritosRouter.get(
  '/',
  escolar(async (_req, res) => {
    const rows = await contexto().tx.favorito.findMany({
      where: {
        instituicao_id: contexto().escola,
        usuarioId: res.locals.auth.usuario.id,
        atividade: { autor_vinculo_id: contexto().vinculo },
      },
      select: { atividadeId: true },
    });
    res.json({ success: true, data: rows.map((r) => r.atividadeId) });
  }),
);
favoritosRouter.put(
  '/:atividadeId',
  escolar(async (req, res) => {
    const atividadeId = uuidSchema.parse(req.params.atividadeId),
      usuarioId = res.locals.auth.usuario.id;
    const a = await contexto().tx.atividade.findFirst({
      where: {
        instituicao_id: contexto().escola,
        id: atividadeId,
        autorId: usuarioId,
        autor_vinculo_id: contexto().vinculo,
      },
      select: { id: true },
    });
    if (!a) throw new AppError(404, 'NOT_FOUND', 'Atividade não encontrada.');
    await contexto().tx.favorito.upsert({
      where: { instituicao_id: contexto().escola, usuarioId_atividadeId: { usuarioId, atividadeId } },
      create: { instituicao_id: contexto().escola, usuarioId, atividadeId },
      update: {},
    });
    res.json({ success: true, data: { atividadeId, favorita: true } });
  }),
);
favoritosRouter.delete(
  '/:atividadeId',
  escolar(async (req, res) => {
    const atividadeId = uuidSchema.parse(req.params.atividadeId);
    await contexto().tx.favorito.deleteMany({
      where: { instituicao_id: contexto().escola, usuarioId: res.locals.auth.usuario.id, atividadeId },
    });
    res.status(204).end();
  }),
);
