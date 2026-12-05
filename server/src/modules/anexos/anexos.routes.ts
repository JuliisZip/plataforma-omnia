import { Router } from 'express';
import { z, uuidSchema } from '../../shared/validation.js';
import { AppError } from '../../shared/errors.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { contexto, emEscola } from '../instituicoes/contexto.js';
import { elegivel } from '../aplicacoes/aplicacoes.routes.js';
import { listarItens } from './anexos.base.js';
import * as s from './anexos.service.js';

// /api/versoes/:v/anexos (autor e psicólogo designado) e /api/minhas-aplicacoes/:ap/anexos (aluno).
export const versoesAnexosRouter = Router();
versoesAnexosRouter.use(requireAuth, requireRole('professor', 'psicologo'));

versoesAnexosRouter.get('/:v/anexos', async (req, res) => {
  res.json({ success: true, data: await s.listar({ req, res }, uuidSchema.parse(req.params.v)) });
});
versoesAnexosRouter.post('/:v/anexos', requireRole('professor'), async (req, res) => {
  const { status, item } = await s.enviar({ req, res }, uuidSchema.parse(req.params.v));
  res.status(status).json({ success: true, data: item });
});
versoesAnexosRouter.patch('/:v/anexos/:id', requireRole('professor'), async (req, res) => {
  const { alternativo } = z.object({ alternativo: z.string().trim().min(1).max(1000) }).strict().parse(req.body);
  res.json({ success: true, data: await s.atualizarAlternativo({ req, res }, uuidSchema.parse(req.params.v), uuidSchema.parse(req.params.id), alternativo) });
});
versoesAnexosRouter.delete('/:v/anexos/:id', requireRole('professor'), async (req, res) => {
  await s.remover({ req, res }, uuidSchema.parse(req.params.v), uuidSchema.parse(req.params.id));
  res.status(204).end();
});
versoesAnexosRouter.get('/:v/anexos/:id/conteudo', async (req, res) => {
  const c = await s.conteudoDaVersao({ req, res }, uuidSchema.parse(req.params.v), uuidSchema.parse(req.params.id));
  await s.entregar(res, c);
});

export const minhasAplicacoesRouter = Router();
minhasAplicacoesRouter.use(requireAuth, requireRole('aluno'));

// Aplicação elegível agora (matrícula vigente, aplicação não revogada, dentro do período), revalidada a cada leitura. A linha da
// matrícula é travada com FOR SHARE: a revogação (UPDATE) espera e a segunda leitura enxerga o resultado confirmado.
async function versaoDaAplicacao(aplicacaoId: string): Promise<string> {
  const { tx, escola, ator } = contexto();
  const indisponivel = () => new AppError(404, 'NOT_FOUND', 'Atividade não disponível para este aluno.');
  const app = await tx.aplicacao.findFirst({ where: { id: aplicacaoId, ...elegivel(ator) }, select: { id: true, turmaId: true, versaoId: true } });
  if (!app) throw indisponivel();
  const matricula = await tx.$queryRaw<{ ativa: boolean }[]>`SELECT ativa FROM turma_alunos WHERE turma_id = ${app.turmaId}::uuid AND aluno_id = ${ator}::uuid FOR SHARE`;
  if (!matricula[0]?.ativa || !(await tx.aplicacao.count({ where: { id: app.id, ...elegivel(ator) } }))) throw indisponivel();
  void escola;
  return app.versaoId;
}
minhasAplicacoesRouter.get('/:ap/anexos', async (req, res) => {
  const ap = uuidSchema.parse(req.params.ap);
  res.json({
    success: true,
    data: await emEscola(req, res, async () => listarItens(contexto().tx, contexto().escola, await versaoDaAplicacao(ap), 'leitor')),
  });
});
minhasAplicacoesRouter.get('/:ap/anexos/:id/conteudo', async (req, res) => {
  const ap = uuidSchema.parse(req.params.ap);
  const id = uuidSchema.parse(req.params.id);
  const c = await emEscola(req, res, async () => s.liberado(contexto().tx, contexto().escola, await versaoDaAplicacao(ap), id));
  await s.entregar(res, c);
});
