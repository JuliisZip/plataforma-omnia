import api from './api';
import type { PainelAluno } from '../types/aluno.types';
export async function getPainelAluno() {
  return (await api.get<{ data: PainelAluno }>('/aluno/painel')).data.data;
}
