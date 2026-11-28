import api from './api';
import type { AtividadeDetalhada } from '../types/atividade.types';
export async function getAtividadeById(aplicacaoId: string) {
  return (await api.get<{ data: AtividadeDetalhada }>('/aluno/aplicacoes/' + aplicacaoId)).data.data;
}
