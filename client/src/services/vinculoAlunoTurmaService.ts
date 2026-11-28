import api from './api';
import { listarTodasPaginas } from './turmaService';
import type { AlunoResumo } from '../types/turma.types';

export type AlunoDisponivel = Pick<AlunoResumo, 'id' | 'nome'>;
// Apenas alunos ativos que ainda não estão matriculados na turma autorizada.
export function getAlunosDisponiveisParaTurma(turmaId: string) {
  return listarTodasPaginas<AlunoDisponivel>(`/turmas/${turmaId}/alunos/disponiveis`);
}
export async function adicionarAlunoNaTurma(turmaId: string, alunoId: string) {
  await api.post(`/turmas/${turmaId}/alunos`, { alunoId });
  return true;
}
