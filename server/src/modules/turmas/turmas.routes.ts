import { Router } from 'express';
import { z, uuidSchema } from '../../shared/validation.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import * as service from './turmas.service.js';

export const turmasRouter = Router();
turmasRouter.use(requireAuth, requireRole('professor'));
const id = uuidSchema;
const dados = z.object({ nome: z.string().trim().min(1).max(120), serie: z.string().trim().min(1).max(80), anoLetivo: z.number().refine(Number.isInteger, 'Expected integer, received float').min(2000).max(2100) }).strict();
const paginacao = z.object({ page: z.coerce.number().refine(Number.isInteger, 'Expected integer, received float').min(1).max(100000).default(1), pageSize: z.coerce.number().refine(Number.isInteger, 'Expected integer, received float').min(1).max(100).default(50) }).strict();
turmasRouter.get('/', async (req, res) => {
  const { page, pageSize } = paginacao.parse(req.query);
  res.json({ success: true, ...await service.listar(res.locals.auth.usuario.id, page, pageSize) });
});
turmasRouter.post('/', async (req, res) => res.status(201).json({ success: true, data: await service.criar(res.locals.auth.usuario.id, dados.parse(req.body)) }));
turmasRouter.get('/:id', async (req, res) => res.json({ success: true, data: await service.obter(res.locals.auth.usuario.id, id.parse(req.params.id)) }));
turmasRouter.patch('/:id', async (req, res) => {
  const input = dados.partial().refine(value => Object.keys(value).length > 0, 'Informe pelo menos um campo.').parse(req.body);
  res.json({ success: true, data: await service.editar(res.locals.auth.usuario.id, id.parse(req.params.id), input) });
});
turmasRouter.get('/:id/alunos/disponiveis', async (req, res) => {
  const { page, pageSize } = paginacao.parse(req.query);
  res.json({ success: true, ...await service.disponiveis(res.locals.auth.usuario.id, id.parse(req.params.id), page, pageSize) });
});
turmasRouter.post('/:id/alunos', async (req, res) => {
  const { alunoId } = z.object({ alunoId: id }).strict().parse(req.body);
  res.json({ success: true, data: await service.matricular(res.locals.auth.usuario.id, id.parse(req.params.id), alunoId) });
});
turmasRouter.delete('/:id/alunos/:alunoId', async (req, res) => {
  await service.remover(res.locals.auth.usuario.id, id.parse(req.params.id), id.parse(req.params.alunoId));
  res.status(204).end();
});
turmasRouter.patch('/:id/alunos/:alunoId/acompanhamento', async (req, res) => {
  const { emAcompanhamento } = z.object({ emAcompanhamento: z.boolean() }).strict().parse(req.body);
  res.json({ success: true, data: await service.acompanhar(res.locals.auth.usuario.id, id.parse(req.params.id), id.parse(req.params.alunoId), emAcompanhamento) });
});
