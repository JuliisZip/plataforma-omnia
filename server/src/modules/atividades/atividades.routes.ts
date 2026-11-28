import { escolar } from '../instituicoes/contexto.js';
import { Router } from 'express';
import { z, uuidSchema } from '../../shared/validation.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import * as s from './atividades.service.js';
import { conteudo, edicao, parecer, reenvio, versao } from './atividades.schemas.js';

const uuid = uuidSchema;
export const atividadesRouter = Router();
atividadesRouter.use(requireAuth, requireRole('professor', 'psicologo'));
atividadesRouter.get(
  '/',
  requireRole('professor'),
  escolar(async (req, res) => {
    const q = z
      .object({
        status: z
          .enum(['todas', 'rascunho', 'em_analise', 'ajustes_solicitados', 'validada', 'recusada'])
          .optional(),
        busca: z.string().trim().max(200).optional(),
      })
      .strict()
      .parse(req.query);
    res.json({ success: true, data: await s.listar(res.locals.auth.usuario, q.status, q.busca) });
  }),
);
atividadesRouter.post(
  '/',
  requireRole('professor'),
  escolar(async (req, res) =>
    res
      .status(201)
      .json({ success: true, data: await s.criar(res.locals.auth.usuario, conteudo.parse(req.body)) }),
  ),
);
atividadesRouter.get(
  '/:id',
  escolar(async (req, res) =>
    res.json({ success: true, data: await s.obter(res.locals.auth.usuario, uuid.parse(req.params.id)) }),
  ),
);
atividadesRouter.get(
  '/:id/versoes',
  escolar(async (req, res) =>
    res.json({ success: true, data: await s.versoes(res.locals.auth.usuario, uuid.parse(req.params.id)) }),
  ),
);
atividadesRouter.patch(
  '/:id',
  requireRole('professor'),
  escolar(async (req, res) => {
    const { versaoId, ...data } = edicao.parse(req.body);
    res.json({
      success: true,
      data: await s.editar(res.locals.auth.usuario, uuid.parse(req.params.id), versaoId, data),
    });
  }),
);
atividadesRouter.patch(
  '/:id/enviar-curadoria',
  requireRole('professor'),
  escolar(async (req, res) =>
    res.json({
      success: true,
      data: await s.enviar(
        res.locals.auth.usuario,
        uuid.parse(req.params.id),
        versao.parse(req.body).versaoId,
      ),
    }),
  ),
);
atividadesRouter.get(
  '/:id/ajustes-pendentes',
  requireRole('professor'),
  escolar(async (req, res) =>
    res.json({ success: true, data: await s.ajustes(res.locals.auth.usuario, uuid.parse(req.params.id)) }),
  ),
);
atividadesRouter.post(
  '/:id/reenviar',
  requireRole('professor'),
  escolar(async (req, res) =>
    res.json({
      success: true,
      data: await s.reenviar(res.locals.auth.usuario, uuid.parse(req.params.id), reenvio.parse(req.body)),
    }),
  ),
);

export const curadoriaRouter = Router();
curadoriaRouter.use(requireAuth, requireRole('professor', 'psicologo'));
curadoriaRouter.get(
  '/historico',
  escolar(async (req, res) => {
    const { atividadeId } = z.object({ atividadeId: uuid.optional() }).strict().parse(req.query);
    res.json({ success: true, data: await s.historico(res.locals.auth.usuario, atividadeId) });
  }),
);
curadoriaRouter.get(
  '/fila',
  requireRole('psicologo'),
  escolar(async (req, res) => {
    const { atipicidade } = z
      .object({ atipicidade: z.enum(['todas', 'tdah', 'tea', 'dislexia', 'geral']).optional() })
      .strict()
      .parse(req.query);
    res.json({ success: true, data: await s.fila(atipicidade) });
  }),
);
curadoriaRouter.get(
  '/atividades/:id',
  requireRole('psicologo'),
  escolar(async (req, res) =>
    res.json({ success: true, data: await s.revisao(res.locals.auth.usuario, uuid.parse(req.params.id)) }),
  ),
);
for (const [path, decision] of [
  ['aprovar', 'aprovada'],
  ['recusar', 'recusada'],
  ['solicitar-ajustes', 'ajustes_solicitados'],
] as const) {
  curadoriaRouter.post(
    `/:id/${path}`,
    requireRole('psicologo'),
    escolar(async (req, res) =>
      res.json({
        success: true,
        data: await s.decidir(
          res.locals.auth.usuario,
          uuid.parse(req.params.id),
          decision,
          parecer.parse(req.body),
        ),
      }),
    ),
  );
}
