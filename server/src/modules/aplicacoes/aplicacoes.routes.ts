import { creditoDaCopia } from '../biblioteca/origem.js';
import { escolar } from '../instituicoes/contexto.js';
import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z, uuidSchema } from '../../shared/validation.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { contexto, vigente, type OperacaoEscolar } from '../instituicoes/contexto.js';
import { AppError } from '../../shared/errors.js';
import { exigirAnexosDisponiveis } from '../anexos/anexos.heranca.js';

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
aplicacoesRouter.post(
  '/',
  requireRole('professor'),
  escolar(async (req, res) => {
    const input = payload.parse(req.body),
      professorId = res.locals.auth.usuario.id;
    const { row, ids, version } = await (async (tx) => {
      const resp = await tx.responsabilidades_docentes.findFirst({
        where: {
          instituicao_id: contexto().escola,
          turma_id: input.turmaId,
          vinculo_docente_id: contexto().vinculo,
          ...vigente(),
        },
      });
      if (!resp) throw new AppError(404, 'NOT_FOUND', 'Turma não encontrada.');
      const turma = await tx.turma.findFirst({
        where: { id: input.turmaId, instituicao_id: contexto().escola },
        select: { id: true },
      });
      if (!turma) throw new AppError(404, 'NOT_FOUND', 'Turma não encontrada.');
      const version = await tx.atividadeVersao.findFirst({
        where: {
          id: input.versaoId,
          instituicao_id: contexto().escola,
          status: 'validada',
          atividade: { id: input.atividadeId, autorId: professorId, autor_vinculo_id: contexto().vinculo },
        },
        select: { id: true, atividadeId: true, titulo: true },
      });
      if (!version)
        throw new AppError(422, 'INVALID_VERSION', 'A versão aprovada não pertence ao professor.');
      // A2: versão com algum anexo ativo não liberado não pode ser distribuída (409). Esta rota NÃO usa a repetição em deadlock.
      await exigirAnexosDisponiveis(tx, contexto().escola, version.id);
      // Compartilha o lock com distribuições e o mantém até a criação dos destinatários.
      const ativas = await tx.$queryRaw<{ alunoId: string; periodo: string }[]>`
    SELECT m.aluno_id AS "alunoId", p.id AS periodo FROM turma_alunos m JOIN periodos_matricula p USING(turma_id,aluno_id) JOIN vinculos_institucionais v ON v.id=p.vinculo_discente_id
    WHERE turma_id = ${turma.id}::uuid AND m.ativa AND p.instituicao_id=${contexto().escola}::uuid AND p.inicio_em<=now() AND (p.fim_em IS NULL OR p.fim_em>now()) AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()) ORDER BY m.aluno_id FOR SHARE OF m,p
  `;
      const periodos = new Map(ativas.map((m) => [m.alunoId, m.periodo]));
      const enrolled = new Set(ativas.map((m) => m.alunoId));
      const ids = input.tipoDestinatario === 'turma_completa' ? [...enrolled] : input.alunosIds;
      if (new Set(ids).size !== ids.length || ids.some((id) => !enrolled.has(id)))
        throw new AppError(422, 'INVALID_RECIPIENT', 'Destinatários devem estar matriculados na turma.');
      const created = await tx.aplicacao.create({
        data: {
          instituicao_id: contexto().escola,
          responsabilidade_id: resp.id,
          versaoId: version.id,
          turmaId: turma.id,
          professorId,
          tipoDestinatario: input.tipoDestinatario,
          dataInicio: input.dataInicio,
          dataEncerramento: input.dataEncerramento,
          observacoes: input.observacoes,
          alunos: {
            create: ids.map((alunoId) => ({
              alunoId,
              instituicao_id: contexto().escola,
              turma_id: turma.id,
              periodo_matricula_id: periodos.get(alunoId)!,
            })),
          },
        },
      });
      await tx.progressoAtividade.createMany({
        data: ids.map((alunoId) => ({ instituicao_id: contexto().escola, aplicacaoId: created.id, alunoId })),
      });
      if (input.enviarNotificacao && ids.length)
        await tx.notificacao.createMany({
          data: ids.map((usuarioId) => ({
            instituicao_id: contexto().escola,
            aplicacao_id: created.id,
            usuarioId,
            tipo: 'atividade_disponibilizada',
            titulo: 'Nova atividade disponível',
            mensagem: 'Consulte as atividades disponíveis no seu painel.',
            atividadeId: version.atividadeId,
          })),
        });
      return { row: created, ids, version };
    })(contexto().tx);
    res.status(201).json({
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
  }),
);
aplicacoesRouter.get(
  '/',
  requireRole('professor'),
  escolar(async (req, res) => {
    const { atividadeId } = z.object({ atividadeId: uuid.optional() }).strict().parse(req.query);
    const escopo = {
      instituicao_id: contexto().escola,
      professorId: res.locals.auth.usuario.id,
      responsabilidades_docentes: { vinculo_docente_id: contexto().vinculo, ...vigente() },
    };
    if (!atividadeId) {
      const rows = await contexto().tx.aplicacao.findMany({
        where: escopo,
        select: { versao: { select: { atividadeId: true } } },
      });
      res.json({
        success: true,
        data: [...new Set(rows.map((a) => a.versao.atividadeId))].map((atividadeId) => ({ atividadeId })),
      });
      return;
    }
    const rows = await contexto().tx.aplicacao.findMany({
      where: { ...escopo, versao: { atividadeId } },
      include: {
        alunos: { where: { instituicao_id: contexto().escola }, select: { alunoId: true } },
        versao: { select: { atividadeId: true } },
      },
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
  }),
);
export const alunoRouter = Router();
alunoRouter.use(requireAuth, requireRole('aluno'));
alunoRouter.get(
  '/painel',
  escolar(async (_req, res) => {
    const alunoId = res.locals.auth.usuario.id,
      now = new Date();
    const rows = await contexto().tx.aplicacao.findMany({
      where: elegivel(alunoId, now),
      select: {
        id: true,
        dataInicio: true,
        dataEncerramento: true,
        observacoes: true,
        versao: {
          select: {
            atividadeId: true,
            titulo: true,
            disciplina: true,
            tempoEstimadoMinutos: true,
            atipicidade: true,
            instrucoesAplicacao: true,
          },
        },
        professor: { select: { nome: true } },
        progressos: {
          select: { status: true, passoAtual: true },
          where: { alunoId, instituicao_id: contexto().escola },
        },
        feedbacks: { select: { aplicacaoId: true }, where: { alunoId, instituicao_id: contexto().escola } },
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
    const membership = await contexto().tx.periodos_matricula.findFirst({
      where: {
        aluno_id: alunoId,
        instituicao_id: contexto().escola,
        vinculo_discente_id: contexto().vinculo,
        ...vigente(),
      },
      select: { turma_id: true, turmas: { select: { nome: true } } },
      orderBy: { inicio_em: 'asc' },
    });
    res.json({
      success: true,
      data: {
        aluno: {
          id: alunoId,
          nome: res.locals.auth.usuario.nome,
          turmaId: membership?.turma_id ?? '',
          turmaNome: membership?.turmas.nome ?? '',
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
  }),
);

export function elegivel(alunoId: string, agora = new Date()): Prisma.AplicacaoWhereInput {
  return {
    instituicao_id: contexto().escola,
    alunos: {
      some: {
        alunoId,
        instituicao_id: contexto().escola,
        revogadoEm: null,
        periodos_matricula: { vinculo_discente_id: contexto().vinculo, ...vigente() },
      },
    },
    turma: { matriculas: { some: { alunoId, ativa: true } } },
    dataInicio: { lte: agora },
    dataEncerramento: { gte: agora },
  };
}

alunoRouter.get(
  '/atividades/:id/aplicacoes',
  escolar(async (req, res) => {
    const atividadeId = uuid.parse(req.params.id);
    const opcoes = await contexto().tx.aplicacao.findMany({
      where: { ...elegivel(res.locals.auth.usuario.id), versao: { atividadeId } },
      select: {
        id: true,
        dataInicio: true,
        dataEncerramento: true,
        aplicadaEm: true,
        turma: { select: { nome: true } },
      },
      orderBy: [{ dataInicio: 'asc' }, { id: 'asc' }],
    });
    if (!opcoes.length) throw new AppError(404, 'NOT_FOUND', 'Atividade não disponível para este aluno.');
    res.json({
      success: true,
      data: opcoes.map((a) => ({
        aplicacaoId: a.id,
        turma: a.turma.nome,
        dataInicio: a.dataInicio,
        dataEncerramento: a.dataEncerramento,
        aplicadaEm: a.aplicadaEm,
      })),
    });
  }),
);

type Contexto = {
  tx: Prisma.TransactionClient;
  app: { id: string; turmaId: string; versaoId: string; aplicadaEm: Date };
  id: string;
  alunoId: string;
  body: unknown;
};

function naAplicacao(operacao: (contexto: Contexto) => Promise<unknown>, status = 200): OperacaoEscolar {
  return async (req, res) => {
    const id = uuid.parse(req.params.id);
    const alunoId: string = res.locals.auth.usuario.id;
    const indisponivel = () => new AppError(404, 'NOT_FOUND', 'Atividade não disponível para este aluno.');
    const data = await (async (tx) => {
      const app = await tx.aplicacao.findFirst({
        where: { id, ...elegivel(alunoId) },
        select: {
          id: true,
          turmaId: true,
          versaoId: true,
          aplicadaEm: true,
          versao: { select: { atividadeId: true } },
        },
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
      return operacao({ tx, app, alunoId, id: app.versao.atividadeId, body: req.body });
    })(contexto().tx);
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
  '/aplicacoes/:id',
  escolar(
    naAplicacao(async ({ tx, app, id }) => {
      const v = await tx.atividadeVersao.findUniqueOrThrow({ where: { id: app.versaoId } });
      return {
        id,
        atividadeId: id,
        aplicacaoId: app.id,
        versaoId: v.id,
        numeroVersao: v.numero,
        origem: await creditoDaCopia(tx,contexto().escola,v.atividadeId),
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
  ),
);
alunoRouter.post(
  '/aplicacoes/:id/iniciar',
  escolar(
    naAplicacao(async ({ tx, app, id, alunoId }) => {
      const v = await tx.atividadeVersao.findUniqueOrThrow({ where: { id: app.versaoId } });
      // Retomar uma atividade preserva o passo salvo e a conclusão.
      await tx.progressoAtividade.updateMany({
        where: { instituicao_id: contexto().escola, aplicacaoId: app.id, alunoId, status: 'pendente' },
        data: { passoAtual: 1, status: 'em_andamento' },
      });
      const r = await tx.progressoAtividade.upsert({
          where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
          create: {
            instituicao_id: contexto().escola,
            aplicacaoId: app.id,
            alunoId,
            passoAtual: 1,
            status: 'em_andamento',
          },
          update: {},
        }),
        feedback = await tx.feedbackAtividade.findUnique({
          where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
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
  ),
);
alunoRouter.patch(
  '/aplicacoes/:id/progresso',
  escolar(
    naAplicacao(async ({ tx, app, id, alunoId, body }) => {
      const { passoAtual, totalPassos } = z
        .object({
          passoAtual: z.number().refine(Number.isInteger, 'Expected integer, received float').min(1),
          totalPassos: z.number().refine(Number.isInteger, 'Expected integer, received float').min(1),
        })
        .strict()
        .parse(body);
      const versao = await tx.atividadeVersao.findUniqueOrThrow({
        where: { id: app.versaoId },
        select: { instrucoesAplicacao: true },
      });
      const completo = await tx.progressoAtividade.count({
        where: { instituicao_id: contexto().escola, aplicacaoId: app.id, alunoId, status: 'concluida' },
      });
      if (completo) throw new AppError(409, 'ALREADY_COMPLETED', 'Atividade já concluída.');
      if (totalPassos !== Math.max(1, versao.instrucoesAplicacao.length) || passoAtual > totalPassos)
        throw new AppError(422, 'INVALID_STEP', 'Etapa inválida.');
      const r = await tx.progressoAtividade.upsert({
        where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
        create: {
          instituicao_id: contexto().escola,
          aplicacaoId: app.id,
          alunoId,
          passoAtual,
          status: 'em_andamento',
        },
        update: { passoAtual, status: 'em_andamento' },
      });
      return progressoDto(alunoId, id, r.passoAtual, totalPassos, r.status, r.atualizadoEm, false);
    }),
  ),
);
alunoRouter.patch(
  '/aplicacoes/:id/concluir',
  escolar(
    naAplicacao(async ({ tx, app, id, alunoId, body }) => {
      const { texto } = z
        .object({ texto: z.string().max(10000) })
        .strict()
        .parse(body);
      if (!texto.trim()) throw new AppError(422, 'ANSWER_REQUIRED', 'Escreva a resposta antes de concluir.');
      const where = {
        instituicao_id: contexto().escola,
        aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId },
      };
      const anterior = await tx.respostaAtividade.findUnique({
        where,
        select: { texto: true, finalizada: true },
      });
      if (anterior?.finalizada && anterior.texto !== texto)
        throw new AppError(409, 'ANSWER_FINALIZED', 'Resposta já finalizada.');
      const versao = await tx.atividadeVersao.findUniqueOrThrow({
        where: { id: app.versaoId },
        select: { instrucoesAplicacao: true },
      });
      const total = Math.max(1, versao.instrucoesAplicacao.length);
      const chave = { instituicao_id: contexto().escola, aplicacaoId: app.id, alunoId };
      let registro = await tx.progressoAtividade.findUnique({ where });
      if (registro?.status === 'concluida' && !anterior?.finalizada)
        throw new AppError(409, 'ALREADY_COMPLETED', 'Atividade já concluída.');
      if (!anterior?.finalizada)
        await tx.respostaAtividade.upsert({
          where,
          create: { ...chave, texto, finalizada: true },
          update: { texto, finalizada: true },
        });
      if (registro?.status !== 'concluida') {
        const fim = { passoAtual: total, status: 'concluida' as const, concluidaEm: new Date() };
        registro = await tx.progressoAtividade.upsert({ where, create: { ...chave, ...fim }, update: fim });
      }
      const feedback = await tx.feedbackAtividade.count({ where: chave });
      return progressoDto(alunoId, id, total, total, registro.status, registro.atualizadoEm, feedback > 0);
    }),
  ),
);
alunoRouter.get(
  '/aplicacoes/:id/resposta',
  escolar(
    naAplicacao(async ({ tx, app, id, alunoId }) => {
      const r = await tx.respostaAtividade.findUnique({
        where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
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
  ),
);
alunoRouter.put(
  '/aplicacoes/:id/resposta',
  escolar(
    naAplicacao(async ({ tx, app, id, alunoId, body }) => {
      const { texto } = z
        .object({ texto: z.string().max(10000), anexos: z.array(z.unknown()).max(0).optional() })
        .strict()
        .parse(body);
      const old = await tx.respostaAtividade.findUnique({
        where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      });
      const completa = await tx.progressoAtividade.count({
        where: { instituicao_id: contexto().escola, aplicacaoId: app.id, alunoId, status: 'concluida' },
      });
      if (completa || old?.finalizada) throw new AppError(409, 'ANSWER_FINALIZED', 'Resposta já finalizada.');
      const r = await tx.respostaAtividade.upsert({
        where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
        create: { instituicao_id: contexto().escola, aplicacaoId: app.id, alunoId, texto },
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
  ),
);
alunoRouter.get(
  '/aplicacoes/:id/feedback',
  escolar(
    naAplicacao(async ({ tx, app, id, alunoId }) => {
      const f = await tx.feedbackAtividade.findUnique({
        where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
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
  ),
);
alunoRouter.post(
  '/aplicacoes/:id/feedback',
  escolar(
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
        where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
      });
      if (progress?.status !== 'concluida')
        throw new AppError(422, 'NOT_COMPLETED', 'Conclua a atividade antes de enviar feedback.');
      const f = await tx.feedbackAtividade.upsert({
        where: { instituicao_id: contexto().escola, aplicacaoId_alunoId: { aplicacaoId: app.id, alunoId } },
        create: { ...input, instituicao_id: contexto().escola, aplicacaoId: app.id, alunoId },
        update: { ...input },
      });
      return { id: app.id, alunoId, atividadeId: id, ...input, enviadoEm: f.enviadoEm.toISOString() };
    }, 201),
  ),
);
