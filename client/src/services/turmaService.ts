import axios from 'axios';
import api from './api';
import type { AlunoResumo, SerieComTurmas, Turma, TurmaResumo } from '../types/turma.types';

export interface AlunoComTurma {
  aluno: AlunoResumo;
  turma: Turma;
}
export interface DadosTurma {
  nome: string;
  serie: string;
  anoLetivo: number;
}

// Turmas sempre usam API real, independentemente do modo mock dos outros módulos.
// Mantém arrays nos consumidores atuais enquanto percorre as páginas do servidor.
export async function listarTodasPaginas<T>(path: string): Promise<T[]> {
  const result: T[] = [];
  for (let page = 1; ; page++) {
    const response = await api.get<{ data: T[]; meta: { total: number } }>(path, {
      params: { page, pageSize: 100 },
    });
    result.push(...response.data.data);
    if (result.length >= response.data.meta.total || response.data.data.length === 0) return result;
  }
}
export function getTurmas() {
  return listarTodasPaginas<TurmaResumo>('/turmas');
}
export async function getTurmaPorId(id: string): Promise<Turma | null> {
  try {
    return (await api.get<{ data: Turma }>(`/turmas/${id}`)).data.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return null;
    throw error; // Falha de rede não significa ausência de turma.
  }
}
export async function criarTurma(dados: DadosTurma) {
  return (await api.post<{ data: Turma }>('/turmas', dados)).data.data;
}
export async function editarTurma(id: string, dados: DadosTurma) {
  return (await api.patch<{ data: Turma }>(`/turmas/${id}`, dados)).data.data;
}
export async function getAlunoPorId(alunoId: string, turmaId: string): Promise<AlunoComTurma | null> {
  const turma = await getTurmaPorId(turmaId);
  const aluno = turma?.alunos.find((a) => a.id === alunoId);
  return turma && aluno ? { turma, aluno } : null;
}
export async function adicionarAlunoNaTurma(turmaId: string, aluno: AlunoResumo) {
  await api.post(`/turmas/${turmaId}/alunos`, { alunoId: aluno.id });
  return true;
}
export async function removerAlunoDaTurma(turmaId: string, alunoId: string) {
  await api.delete(`/turmas/${turmaId}/alunos/${alunoId}`);
}
export async function getTurmasPorSerie(): Promise<SerieComTurmas[]> {
  const turmas = await getTurmas();
  const grupos = new Map<string, TurmaResumo[]>();
  for (const turma of turmas) grupos.set(turma.serie, [...(grupos.get(turma.serie) ?? []), turma]);
  return Array.from(grupos, ([serie, itens]) => ({
    serie,
    turmas: itens,
    quantidadeTurmas: itens.length,
    quantidadeAlunos: itens.reduce((total, turma) => total + turma.quantidadeAlunos, 0),
  }));
}
export type Acompanhado = { aluno: Pick<AlunoResumo, 'id' | 'nome'>; turma: Pick<Turma, 'id' | 'nome'> };
export function getAlunosEmAcompanhamento() {
  return listarTodasPaginas<Acompanhado>('/turmas/acompanhamento');
}
export async function getQuantidadeAlunosEmAcompanhamento() {
  return (
    await api.get<{ data: { quantidade: number } }>('/turmas/acompanhamento', { params: { contar: 'true' } })
  ).data.data.quantidade;
}
export async function getDestinatarios(id: string) {
  return (await api.get<{ data: Pick<AlunoResumo, 'id' | 'nome'>[] }>('/turmas/' + id + '/destinatarios'))
    .data.data;
}
export async function atualizarAcompanhamentoAluno(
  alunoId: string,
  emAcompanhamento: boolean,
  turmaId: string,
): Promise<AlunoComTurma> {
  return (
    await api.patch<{ data: AlunoComTurma }>(`/turmas/${turmaId}/alunos/${alunoId}/acompanhamento`, {
      emAcompanhamento,
    })
  ).data.data;
}
