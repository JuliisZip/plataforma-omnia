import { Prisma } from '@prisma/client';
import { db } from '../../shared/database.js';
import { AppError } from '../../shared/errors.js';

const alunoSelect = { id: true, nome: true } as const;
const include = { matriculas: { where: { ativa: true }, include: { aluno: { select: alunoSelect } }, orderBy: { aluno: { nome: 'asc' as const } } } };
type TurmaCompleta = Prisma.TurmaGetPayload<{ include: typeof include }>;
export interface DadosTurma { nome: string; serie: string; anoLetivo: number }

// A API mantém o DTO usado nas telas. Não inventa diagnóstico ou matrícula acadêmica.
function alunoResumo(aluno: { id: string; nome: string }, emAcompanhamento = false) {
  return { ...aluno, matricula: '', atipicidade: 'geral' as const, emAcompanhamento };
}
function dto(turma: TurmaCompleta) {
  return { id: turma.id, nome: turma.nome, serie: turma.serie, anoLetivo: turma.anoLetivo,
    quantidadeAlunos: turma.matriculas.length,
    alunos: turma.matriculas.map(m => alunoResumo(m.aluno, m.emAcompanhamento)) };
}
const notFound = () => new AppError(404, 'NOT_FOUND', 'Turma ou matrícula não encontrada.');

async function propria(professorId: string, id: string) {
  const turma = await db.turma.findFirst({ where: { id, professorId }, include });
  if (!turma) throw notFound();
  return turma;
}
export async function listar(professorId: string, page: number, pageSize: number) {
  const where = { professorId };
  const [turmas, total] = await db.$transaction([
    db.turma.findMany({ where, include, orderBy: [{ anoLetivo: 'desc' }, { nome: 'asc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
    db.turma.count({ where }),
  ]);
  return { data: turmas.map(dto), meta: { page, pageSize, total } };
}
export async function obter(professorId: string, id: string) { return dto(await propria(professorId, id)); }
export async function criar(professorId: string, data: DadosTurma) {
  return dto(await db.turma.create({ data: { ...data, professorId }, include }));
}
export async function editar(professorId: string, id: string, data: Partial<DadosTurma>) {
  const result = await db.turma.updateMany({ where: { id, professorId }, data });
  if (!result.count) throw notFound();
  return obter(professorId, id);
}
export async function disponiveis(professorId: string, turmaId: string, page: number, pageSize: number) {
  await propria(professorId, turmaId);
  // Diretório mínimo de alunos ativos do MVP de uma instituição: sem e-mails,
  // credenciais ou informações clínicas. Escopo institucional será necessário para multi-escola.
  const where: Prisma.UsuarioWhereInput = { perfil: 'aluno', ativo: true, matriculas: { none: { turmaId, ativa: true } } };
  const [alunos, total] = await db.$transaction([
    db.usuario.findMany({ where, select: alunoSelect, orderBy: [{ nome: 'asc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
    db.usuario.count({ where }),
  ]);
  return { data: alunos.map(a => alunoResumo(a)), meta: { page, pageSize, total } };
}
export async function matricular(professorId: string, turmaId: string, alunoId: string) {
  await propria(professorId, turmaId);
  const aluno = await db.usuario.findFirst({ where: { id: alunoId, perfil: 'aluno', ativo: true }, select: { id: true } });
  if (!aluno) throw new AppError(422, 'INVALID_STUDENT', 'Selecione um aluno ativo cadastrado.');
  // Inclusão repetida é idempotente; reativação não recupera acompanhamento antigo.
  await db.matricula.upsert({ where: { turmaId_alunoId: { turmaId, alunoId } }, create: { turmaId, alunoId }, update: { ativa: true } });
  return obter(professorId, turmaId);
}
export async function remover(professorId: string, turmaId: string, alunoId: string) {
  await propria(professorId, turmaId);
  await db.$transaction(async tx => {
    const result = await tx.matricula.updateMany({
      where: { turmaId, alunoId, ativa: true },
      data: { ativa: false, emAcompanhamento: false },
    });
    if (!result.count) throw notFound();
    await tx.aplicacaoAluno.updateMany({
      where: { alunoId, revogadoEm: null, aplicacao: { turmaId } },
      data: { revogadoEm: new Date() },
    });
  }, { isolationLevel: 'ReadCommitted' });
}
export async function acompanhar(professorId: string, turmaId: string, alunoId: string, emAcompanhamento: boolean) {
  await propria(professorId, turmaId);
  const result = await db.matricula.updateMany({ where: { turmaId, alunoId, ativa: true }, data: { emAcompanhamento } });
  if (!result.count) throw notFound();
  const turma = await obter(professorId, turmaId);
  return { turma, aluno: turma.alunos.find(a => a.id === alunoId)! };
}
