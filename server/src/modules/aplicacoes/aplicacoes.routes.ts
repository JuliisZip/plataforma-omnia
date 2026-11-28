import type { Aplicacao, Prisma } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z, uuidSchema } from '../../shared/validation.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { db } from '../../shared/database.js';
import { AppError } from '../../shared/errors.js';

const uuid = uuidSchema;
const payload = z
  .object({
    atividadeId: uuid,
    versaoId: uuid,
    turmaId: uuid,
    tipoDestinatario: z.enum(['turma_completa', 'alunos_especificos']),
    alunosIds: z.array(uuid).max(500),
    dataInicio: z.coerce.date(),
    dataEncerramento: z.coerce.date(),
    enviarNotificacao: z.boolean().default(true),
    observacoes: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((v) => v.dataEncerramento > v.dataInicio, {
    message: 'Encerramento posterior ao início.',
    path: ['dataEncerramento'],
  })
  .refine((v) => v.tipoDestinatario !== 'alunos_especificos' || v.alunosIds.length > 0, {
    message: 'Selecione alunos.',
    path: ['alunosIds'],
  });
export const aplicacoesRouter = Router();
aplicacoesRouter.use(requireAuth);
aplicacoesRouter.post('/', requireRole('professor'), async (req, res) => {
  const input = payload.parse(req.body),
    professorId = res.locals.auth.usuario.id;
  const { row, ids, version } = await db.$transaction(async (tx) => {
    const turma = await tx.turma.findFirst({
      where: { id: input.turmaId, professorId },
      select: { id: true },
    });
    if (!turma) throw new AppError(404, 'NOT_FOUND', 'Turma não encontrada.');
    const version = await tx.atividadeVersao.findFirst({
      where: {
        id: input.versaoId,
        status: 'validada',
        atividade: { id: input.atividadeId, autorId: professorId },
      },
      select: { id: true, atividadeId: true, titulo: true },
    });
    if (!version) throw new AppError(422, 'INVALID_VERSION', 'A versão aprovada não pertence ao professor.');
    // Compartilha o lock com distribuições e o mantém até a criação dos destinatários.
    const ativas = await tx.$queryRaw<{ alunoId: string }[]>`
    SELECT aluno_id AS "alunoId" FROM turma_alunos
    WHERE turma_id = ${turma.id}::uuid AND ativa ORDER BY aluno_id FOR SHARE
  `;
    const enrolled = new Set(ativas.map((m) => m.alunoId));
    const ids = input.tipoDestinatario === 'turma_completa' ? [...enrolled] : input.alunosIds;
    if (new Set(ids).size !== ids.length || ids.some((id) => !enrolled.has(id)))
      throw new AppError(422, 'INVALID_RECIPIENT', 'Destinatários devem estar matriculados na turma.');
    const created = await tx.aplicacao.create({
      data: {
        versaoId: version.id,
        turmaId: turma.id,
        professorId,
        tipoDestinatario: input.tipoDestinatario,
        dataInicio: input.dataInicio,
        dataEncerramento: input.dataEncerramento,
        observacoes: input.observacoes,
        alunos: { create: ids.map((alunoId) => ({ alunoId })) },
      },
    });
    await tx.progressoAtividade.createMany({
      data: ids.map((alunoId) => ({ aplicacaoId: created.id, alunoId })),
    });
    if (input.enviarNotificacao && ids.length)
      await tx.notificacao.createMany({
        data: ids.map((usuarioId) => ({
          usuarioId,
          tipo: 'atividade_disponibilizada',
          titulo: 'Nova atividade disponível',
          mensagem: `A atividade "${version.titulo}" foi disponibilizada para sua turma.`,
          atividadeId: version.atividadeId,
        })),
      });
    return { row: created, ids, version };
  });
  res
    .status(201)
    .json({
      success: true,
      data: {
        id: row.id,
        atividadeId: version.atividadeId,
        versaoId: version.id,
        turmaId: row.turmaId,
        tipoDestinatario: row.tipoDestinatario,
        alunosIds: ids,
        dataInicio: row.dataInicio.toISOString(),
        dataEncerramento: row.dataEncerramento.toISOString(),
        observacoes: row.observacoes,
        aplicadaEm: row.aplicadaEm.toISOString(),
      },
    });
});
aplicacoesRouter.get('/', requireRole('professor'), async (_req, res) => {
  const rows = await db.aplicacao.findMany({
    where: { professorId: res.locals.auth.usuario.id },
    include: { alunos: { select: { alunoId: true } }, versao: { select: { atividadeId: true } } },
    orderBy: { aplicadaEm: 'desc' },
  });
  res.json({
    success: true,
    data: rows.map((a) => ({
      id: a.id,
      atividadeId: a.versao.atividadeId,
      versaoId: a.versaoId,
      turmaId: a.turmaId,
      tipoDestinatario: a.tipoDestinatario,
      alunosIds: a.alunos.map((x) => x.alunoId),
      dataInicio: a.dataInicio.toISOString(),
      dataEncerramento: a.dataEncerramento.toISOString(),
      observacoes: a.observacoes,
      aplicadaEm: a.aplicadaEm.toISOString(),
    })),
  });
});
export const alunoRouter = Router();
alunoRouter.use(requireAuth, requireRole('aluno'));
alunoRouter.get('/painel', async (_req, res) => {
  const alunoId = res.locals.auth.usuario.id,
    now = new Date();
  const rows = await db.aplicacao.findMany({
    where: elegivel(alunoId, now),
    include: {
      versao: true,
      turma: true,
      professor: { select: { nome: true } },
      progressos: { where: { alunoId } },
      feedbacks: { where: { alunoId } },
    },
    orderBy: { dataEncerramento: 'asc' },
  });
  const atividades = rows.map((a) => {
    const p = a.progressos[0];
    const total = Math.max(a.versao.instrucoesAplicacao.length, 1);
    return {
      aplicacaoId: a.id,
      atividadeId: a.versao.atividadeId,
      titulo: a.versao.titulo,
      disciplina: a.versao.disciplina,
      tempoEstimadoMinutos: a.versao.tempoEstimadoMinutos,
      atipicidade: a.versao.atipicidade,
      professorNome: a.professor.nome,
      dataInicio: a.dataInicio.toISOString(),
      dataEncerramento: a.dataEncerramento.toISOString(),
      observacoesProfessor: a.observacoes,
      status: p?.status === 'concluida' ? 'concluida' : p?.passoAtual ? 'em_andamento' : 'pendente',
      progressoPercentual:
        p?.status === 'concluida' ? 100 : Math.min(99, Math.round(((p?.passoAtual ?? 0) / total) * 100)),
      passoAtual: p?.passoAtual ?? 0,
      totalPassos: total,
      feedbackEnviado: a.feedbacks.length > 0,
    };
  });
  const membership = await db.matricula.findFirst({
    where: { alunoId, ativa: true },
    include: { turma: true },
    orderBy: { criadoEm: 'asc' },
  });
  res.json({
    success: true,
    data: {
      aluno: {
        id: alunoId,
        nome: res.locals.auth.usuario.nome,
        turmaId: membership?.turmaId ?? '',
        turmaNome: membership?.turma.nome ?? '',
      },
      atividades,
      resumo: {
        totalAtividades: atividades.length,
        pendentes: atividades.filter((a) => a.status === 'pendente').length,
        emAndamento: atividades.filter((a) => a.status === 'em_andamento').length,
        concluidas: atividades.filter((a) => a.status === 'concluida').length,
        progressoGeralPercentual: atividades.length
          ? Math.round(atividades.reduce((n, a) => n + a.progressoPercentual, 0) / atividades.length)
          : 0,
      },
    },
  });
});

function elegivel(alunoId: string, agora = new Date()): Prisma.AplicacaoWhereInput {
  return {
    alunos: { some: { alunoId, revogadoEm: null } },
    turma: { matriculas: { some: { alunoId, ativa: true } } },
    dataInicio: { lte: agora },
    dataEncerramento: { gte: agora },
  };
}

type Contexto = {
  tx: Prisma.TransactionClient;
  app: Aplicacao;
  id: string;
  alunoId: string;
  body: unknown;
};

function naAplicacao(operacao: (contexto: Contexto) => Promise<unknown>, status = 200): RequestHandler {
  return async (req, res) => {
    const id = uuid.parse(req.params.id);
    const alunoId: string = res.locals.auth.usuario.id;
    const indisponivel = () => new AppError(404, 'NOT_FOUND', 'Atividade não disponível para este aluno.');
    const data = await db.$transaction(
      async (tx) => {
        const app = await tx.aplicacao.findFirst({
          where: { versao: { atividadeId: id }, ...elegivel(alunoId) },
          orderBy: [{ aplicadaEm: 'desc' }, { id: 'desc' }],
        });
        if (!app) throw indisponivel();

        // Mesmo lock tomado pelo UPDATE que encerra a matrícula. A segunda leitura
        // enxerga a revogação confirmada enquanto esta transação esperava.
        const matricula = await tx.$queryRaw<{ ativa: boolean }[]>`
        SELECT ativa FROM turma_alunos WHERE turma_id = ${app.turmaId}::uuid
          AND aluno_id = ${alunoId}::uuid FOR UPDATE
      `;
        if (
          !matricula[0]?.ativa ||
          !(await tx.aplicacao.count({ where: { id: app.id, ...elegivel(alunoId) } }))
        ) {
          throw indisponivel();
        }
        return operacao({ tx, app, alunoId, id, body: req.body });
      },
      { isolationLevel: 'ReadCommitted' },
    );
    res.status(status).json({ success: true, data });
  };
}

function progressoDto(
  alunoId: string,
  atividadeId: string,
  passoAtual: number,
  totalPassos: number,
  status: string,
  atualizadoEm: Date,
  feedbackEnviado: boolean,
) {
  return {
    alunoId,
    atividadeId,
    passoAtual,
    totalPassos,
    concluida: status === 'concluida',
    feedbackEnviado,
    atualizadoEm: atualizadoEm.toISOString(),
  };
}
alunoRouter.get(
  '/atividades/:id',
  naAplicacao(async ({ tx, app, id }) => {
    const v = await tx.atividadeVersao.findUniqueOrThrow({ where: { id: app.versaoId } });
    return {
      id,
      versaoId: v.id,
      numeroVersao: v.numero,
      titulo: v.titulo,
      disciplina: v.disciplina,
      nivelEnsino: v.nivelEnsino,
      tempoEstimadoMinutos: v.tempoEstimadoMinutos,
      atipicidade: v.atipicidade,
      descricao: v.descricao,
      objetivosAprendizagem: v.objetivosAprendizagem,
      instrucoesAplicacao: v.instrucoesAplicacao,
      adaptacoesPropostas: v.adaptacoesPropostas,
      status: v.status,
      enviadaEm: app.aplicadaEm.toISOString(),
      anexos: [],
    };
  }),
);
alunoRouter.post(
  '/atividades/:id/iniciar',
  naAplicacao(async ({ tx, app, id, alunoId }) => {
    const v = await tx.atividadeVersao.findUniqueOrThrow({ where: { id: app.versaoId } });
    // Retomar uma atividade preserva o passo salvo e a conclusão.
    await tx.progressoAtividade.updateMany({
      where: { aplicacaoId: app.id, alunoId, status: 'pendente' },
      data: { passoAtual: 1, status: 'em_andamento' },
    });
    const r = await tx.progressoAtividade.upsert({
        where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
        create: { aplicacaoId: app.id, alunoId, passoAtual: 1, status: 'em_andamento' },
        update: {},
      }),
      feedback = await tx.feedbackAtividade.findUnique({
        where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      });
    return progressoDto(
      alunoId,
      id,
      r.passoAtual,
      v.instrucoesAplicacao.length,
      r.status,
      r.atualizadoEm,
      !!feedback,
    );
  }),
);
alunoRouter.patch(
  '/atividades/:id/progresso',
  naAplicacao(async ({ tx, app, id, alunoId, body }) => {
    const { passoAtual, totalPassos } = z
      .object({
        passoAtual: z.number().refine(Number.isInteger, 'Expected integer, received float').min(1),
        totalPassos: z.number().refine(Number.isInteger, 'Expected integer, received float').min(1),
      })
      .strict()
      .parse(body);
    if (passoAtual > totalPassos) throw new AppError(422, 'INVALID_STEP', 'Etapa inválida.');
    const r = await tx.progressoAtividade.upsert({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      create: { aplicacaoId: app.id, alunoId, passoAtual, status: 'em_andamento' },
      update: { passoAtual, status: 'em_andamento' },
    });
    return progressoDto(alunoId, id, r.passoAtual, totalPassos, r.status, r.atualizadoEm, false);
  }),
);
alunoRouter.patch(
  '/atividades/:id/concluir',
  naAplicacao(async ({ tx, app, id, alunoId }) => {
    const v = await tx.atividadeVersao.findUniqueOrThrow({ where: { id: app.versaoId } }),
      total = Math.max(1, v.instrucoesAplicacao.length),
      r = await tx.progressoAtividade.upsert({
        where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
        create: {
          aplicacaoId: app.id,
          alunoId,
          passoAtual: total,
          status: 'concluida',
          concluidaEm: new Date(),
        },
        update: { passoAtual: total, status: 'concluida', concluidaEm: new Date() },
      }),
      feedback = await tx.feedbackAtividade.findUnique({
        where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      });
    return progressoDto(alunoId, id, total, total, r.status, r.atualizadoEm, !!feedback);
  }),
);
alunoRouter.get(
  '/atividades/:id/resposta',
  naAplicacao(async ({ tx, app, id, alunoId }) => {
    const r = await tx.respostaAtividade.findUnique({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
    });
    return r
      ? {
          alunoId,
          atividadeId: id,
          texto: r.texto,
          anexos: [],
          finalizada: r.finalizada,
          atualizadoEm: r.atualizadoEm.toISOString(),
        }
      : null;
  }),
);
alunoRouter.put(
  '/atividades/:id/resposta',
  naAplicacao(async ({ tx, app, id, alunoId, body }) => {
    const { texto } = z
      .object({ texto: z.string().max(10000), anexos: z.array(z.unknown()).max(0).optional() })
      .strict()
      .parse(body);
    const old = await tx.respostaAtividade.findUnique({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
    });
    if (old?.finalizada) throw new AppError(409, 'ANSWER_FINALIZED', 'Resposta já finalizada.');
    const r = await tx.respostaAtividade.upsert({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      create: { aplicacaoId: app.id, alunoId, texto },
      update: { texto },
    });
    return {
      alunoId,
      atividadeId: id,
      texto: r.texto,
      anexos: [],
      finalizada: r.finalizada,
      atualizadoEm: r.atualizadoEm.toISOString(),
    };
  }),
);
alunoRouter.patch(
  '/atividades/:id/resposta/finalizar',
  naAplicacao(async ({ tx, app, id, alunoId }) => {
    const r = await tx.respostaAtividade.upsert({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      create: { aplicacaoId: app.id, alunoId, finalizada: true },
      update: { finalizada: true },
    });
    return {
      alunoId,
      atividadeId: id,
      texto: r.texto,
      anexos: [],
      finalizada: true,
      atualizadoEm: r.atualizadoEm.toISOString(),
    };
  }),
);
alunoRouter.get(
  '/atividades/:id/feedback',
  naAplicacao(async ({ tx, app, id, alunoId }) => {
    const f = await tx.feedbackAtividade.findUnique({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
    });
    return f
      ? {
          id: app.id,
          alunoId,
          atividadeId: id,
          sentimento: f.sentimento,
          nivelAjuda: f.nivelAjuda,
          recursosAjudaram: f.recursosAjudaram,
          comentario: f.comentario,
          enviadoEm: f.enviadoEm.toISOString(),
        }
      : null;
  }),
);
alunoRouter.post(
  '/atividades/:id/feedback',
  naAplicacao(async ({ tx, app, id, alunoId, body }) => {
    const input = z
      .object({
        sentimento: z.enum(['muito_bem', 'bem', 'mais_ou_menos', 'dificil']),
        nivelAjuda: z.enum(['nao_precisei', 'um_pouco', 'precisei']),
        recursosAjudaram: z.array(z.string()).max(10),
        comentario: z.string().max(2000).optional(),
      })
      .strict()
      .parse(body);
    const progress = await tx.progressoAtividade.findUnique({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
    });
    if (progress?.status !== 'concluida')
      throw new AppError(422, 'NOT_COMPLETED', 'Conclua a atividade antes de enviar feedback.');
    const f = await tx.feedbackAtividade.upsert({
      where: { aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      create: { ...input, aplicacaoId: app.id, alunoId },
      update: { ...input },
    });
    return { id: app.id, alunoId, atividadeId: id, ...input, enviadoEm: f.enviadoEm.toISOString() };
  }, 201),
);
