import { Prisma } from '@prisma/client';
import { contexto, vigente, confirmado } from '../instituicoes/contexto.js';
import { AppError } from '../../shared/errors.js';

const alunoSelect = { id: true, nome: true } as const;
function incluir() {
  return {
    periodos_matricula: {
      where: { instituicao_id: contexto().escola, ...vigente() },
      select: { em_acompanhamento: true, usuarios: { select: alunoSelect } },
      orderBy: { aluno_id: 'asc' as const },
    },
  };
}
type TurmaCompleta = Prisma.TurmaGetPayload<{ include: ReturnType<typeof incluir> }>;
export interface DadosTurma {
  nome: string;
  serie: string;
  anoLetivo: number;
}

// A API mantém o DTO usado nas telas. Não inventa diagnóstico ou matrícula acadêmica.
function alunoResumo(aluno: { id: string; nome: string }, emAcompanhamento = false) {
  return { ...aluno, matricula: '', atipicidade: 'geral' as const, emAcompanhamento };
}
function dto(turma: TurmaCompleta) {
  return {
    id: turma.id,
    nome: turma.nome,
    serie: turma.serie,
    anoLetivo: turma.anoLetivo,
    quantidadeAlunos: turma.periodos_matricula.length,
    alunos: turma.periodos_matricula.map((m) => alunoResumo(m.usuarios, m.em_acompanhamento)),
  };
}
const notFound = () => new AppError(404, 'NOT_FOUND', 'Turma ou matrícula não encontrada.');

function escopo(professorId: string) {
  const { escola, papel, vinculo } = contexto();
  return {
    instituicao_id: escola,
    ...(papel === 'admin'
      ? {}
      : {
          responsabilidades_docentes: {
            some: { professor_id: professorId, vinculo_docente_id: vinculo, ...vigente() },
          },
        }),
  };
}
async function propria(professorId: string, id: string) {
  const turma = await contexto().tx.turma.findFirst({
    where: { id, ...escopo(professorId) },
    include: incluir(),
  });
  if (!turma) throw notFound();
  return turma;
}
export async function listar(professorId: string, page: number, pageSize: number) {
  const where = escopo(professorId);
  const [turmas, total] = await Promise.all([
    contexto().tx.turma.findMany({
      where,
      select: {
        id: true,
        nome: true,
        serie: true,
        anoLetivo: true,
        _count: {
          select: { periodos_matricula: { where: { instituicao_id: contexto().escola, ...vigente() } } },
        },
      },
      orderBy: [{ anoLetivo: 'desc' }, { nome: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    contexto().tx.turma.count({ where }),
  ]);
  return {
    data: turmas.map(({ _count, ...turma }) => ({ ...turma, quantidadeAlunos: _count.periodos_matricula })),
    meta: { page, pageSize, total },
  };
}
export async function obter(professorId: string, id: string) {
  return dto(await propria(professorId, id));
}
export async function criar(professorId: string, data: DadosTurma) {
  const { tx, escola, vinculo } = contexto();
  const turma = await tx.turma.create({ data: { ...data, professorId, instituicao_id: escola } });
  await tx.responsabilidades_docentes.create({
    data: {
      instituicao_id: escola,
      turma_id: turma.id,
      professor_id: professorId,
      vinculo_docente_id: vinculo,
    },
  });
  return obter(professorId, turma.id);
}
// Consulta somente leitura: o professor vê apenas as próprias aplicações na turma,
// para o aluno com matrícula e vínculo vigentes na instituição selecionada.
export async function atividadesDoAluno(professorId: string, turmaId: string, alunoId: string) {
  await propria(professorId, turmaId);
  const { tx, escola, vinculo } = contexto();
  const agora = new Date();
  const matricula = {
    instituicao_id: escola,
    turma_id: turmaId,
    aluno_id: alunoId,
    ...vigente(agora),
    vinculos_institucionais: { ...confirmado(), papel: 'aluno' as const },
  };
  if (!(await tx.periodos_matricula.count({ where: matricula }))) throw notFound();
  const rows = await tx.aplicacaoAluno.findMany({
    where: {
      instituicao_id: escola,
      turma_id: turmaId,
      alunoId,
      revogadoEm: null,
      periodos_matricula: matricula,
      aplicacao: {
        instituicao_id: escola,
        turmaId,
        professorId,
        responsabilidades_docentes: { vinculo_docente_id: vinculo, ...vigente(agora) },
        turma: { matriculas: { some: { alunoId, ativa: true } } },
      },
    },
    select: {
      aplicacaoId: true,
      aplicacao: {
        select: {
          aplicadaEm: true,
          dataInicio: true,
          dataEncerramento: true,
          versao: { select: { titulo: true, disciplina: true } },
        },
      },
      progresso_atividades: { select: { status: true, concluidaEm: true } },
    },
    orderBy: [{ aplicacao: { aplicadaEm: 'desc' } }, { aplicacaoId: 'asc' }],
  });
  const atividades = rows.map(({ aplicacaoId, aplicacao, progresso_atividades: progresso }) => ({
    aplicacaoId,
    titulo: aplicacao.versao.titulo,
    disciplina: aplicacao.versao.disciplina,
    aplicadaEm: aplicacao.aplicadaEm.toISOString(),
    dataInicio: aplicacao.dataInicio.toISOString(),
    dataEncerramento: aplicacao.dataEncerramento.toISOString(),
    status: progresso?.status ?? 'pendente',
    concluidaEm: progresso?.concluidaEm?.toISOString() ?? null,
  }));
  return {
    recebidas: atividades.length,
    emAndamento: atividades.filter((a) => a.status === 'em_andamento').length,
    concluidas: atividades.filter((a) => a.status === 'concluida').length,
    atividades,
  };
}

export async function editar(professorId: string, id: string, data: Partial<DadosTurma>) {
  const result = await contexto().tx.turma.updateMany({ where: { id, ...escopo(professorId) }, data });
  if (!result.count) throw notFound();
  return obter(professorId, id);
}
export async function disponiveis(professorId: string, turmaId: string, page: number, pageSize: number) {
  await propria(professorId, turmaId);
  // A busca e a contagem usam o mesmo vínculo confirmado na escola da turma.
  const where: Prisma.UsuarioWhereInput = {
    perfil: 'aluno',
    ativo: true,
    vinculos_institucionais_vinculos_institucionais_usuario_id_papelTousuarios: {
      some: { instituicao_id: contexto().escola, ...confirmado() },
    },
    matriculas: { none: { turmaId, ativa: true } },
  };
  const [alunos, total] = await Promise.all([
    contexto().tx.usuario.findMany({
      where,
      select: alunoSelect,
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    contexto().tx.usuario.count({ where }),
  ]);
  return { data: alunos, meta: { page, pageSize, total } };
}
export async function matricular(professorId: string, turmaId: string, alunoId: string) {
  await propria(professorId, turmaId);
  const { tx, escola } = contexto();
  const titular = await tx.vinculos_institucionais.findFirst({
    where: {
      instituicao_id: escola,
      usuario_id: alunoId,
      papel: 'aluno',
      usuarios_vinculos_institucionais_usuario_id_papelTousuarios: { ativo: true },
      ...confirmado(),
    },
  });
  if (!titular) throw new AppError(422, 'INVALID_STUDENT', 'Selecione um aluno elegível.');
  // Inclusão repetida é idempotente; reativação não recupera acompanhamento antigo.
  await contexto().tx.matricula.upsert({
    where: { turmaId_alunoId: { turmaId, alunoId } },
    create: { turmaId, alunoId },
    update: { ativa: true },
  });
  const existente = await tx.periodos_matricula.findFirst({
    where: { instituicao_id: escola, turma_id: turmaId, aluno_id: alunoId, ...vigente() },
  });
  if (!existente)
    await tx.periodos_matricula.create({
      data: { instituicao_id: escola, turma_id: turmaId, aluno_id: alunoId, vinculo_discente_id: titular.id },
    });
  return obter(professorId, turmaId);
}
export async function remover(professorId: string, turmaId: string, alunoId: string) {
  await propria(professorId, turmaId);
  const { tx, escola } = contexto();
  {
    const result = await tx.matricula.updateMany({
      where: { turmaId, alunoId, ativa: true },
      data: { ativa: false, emAcompanhamento: false },
    });
    if (!result.count) throw notFound();
    const periodo = await tx.periodos_matricula.findFirst({
      where: { instituicao_id: escola, turma_id: turmaId, aluno_id: alunoId, ...vigente() },
    });
    if (!periodo) throw notFound();
    await tx.periodos_matricula.update({
      where: { id: periodo.id },
      data: { fim_em: new Date(), motivo_fim: 'Encerramento da matrícula' },
    });
    await tx.aplicacaoAluno.updateMany({
      where: { instituicao_id: escola, periodo_matricula_id: periodo.id, alunoId, revogadoEm: null },
      data: { revogadoEm: new Date() },
    });
  }
}
export async function acompanhar(
  professorId: string,
  turmaId: string,
  alunoId: string,
  emAcompanhamento: boolean,
) {
  await propria(professorId, turmaId);
  const result = await contexto().tx.matricula.updateMany({
    where: { turmaId, alunoId, ativa: true },
    data: { emAcompanhamento },
  });
  if (!result.count) throw notFound();
  const mudou = await contexto().tx.periodos_matricula.updateMany({
    where: { instituicao_id: contexto().escola, turma_id: turmaId, aluno_id: alunoId, ...vigente() },
    data: { em_acompanhamento: emAcompanhamento },
  });
  if (!mudou.count) throw notFound();
  const turma = await obter(professorId, turmaId);
  return { turma, aluno: turma.alunos.find((a) => a.id === alunoId)! };
}

export async function acompanhamento(professor: string, page: number, pageSize: number, contar: boolean) {
  const { tx, escola } = contexto();
  const where = { instituicao_id: escola, ...vigente(), em_acompanhamento: true, turmas: escopo(professor) };
  const total = await tx.periodos_matricula.count({ where });
  if (contar) return { data: { quantidade: total } };
  const rows = await tx.periodos_matricula.findMany({
    where,
    select: { usuarios: { select: alunoSelect }, turmas: { select: { id: true, nome: true } } },
    orderBy: [{ turma_id: 'asc' }, { aluno_id: 'asc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { data: rows.map((p) => ({ aluno: p.usuarios, turma: p.turmas })), meta: { total, page, pageSize } };
}
export async function destinatarios(professor: string, id: string) {
  const t = await contexto().tx.turma.findFirst({
    where: { id, ...escopo(professor) },
    select: {
      periodos_matricula: {
        where: { instituicao_id: contexto().escola, ...vigente() },
        select: { usuarios: { select: alunoSelect } },
        orderBy: { aluno_id: 'asc' },
      },
    },
  });
  if (!t) throw notFound();
  return t.periodos_matricula.map((p) => p.usuarios);
}
