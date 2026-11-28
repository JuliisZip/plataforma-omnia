import api from './api';
import type { RegistroProgressoAluno } from '../types/aluno.types';
type Resultado = { data: RegistroProgressoAluno };
export async function iniciarOuObterProgressoAtividadeAluno(id: string) {
  return (await api.post<Resultado>('/aluno/aplicacoes/' + id + '/iniciar')).data.data;
}
export async function salvarPassoAtualAtividadeAluno(id: string, passoAtual: number, totalPassos: number) {
  return (await api.patch<Resultado>('/aluno/aplicacoes/' + id + '/progresso', { passoAtual, totalPassos }))
    .data.data;
}
export async function concluirAtividadeAluno(id: string, texto: string) {
  return (await api.patch<Resultado>('/aluno/aplicacoes/' + id + '/concluir', { texto })).data.data;
}
