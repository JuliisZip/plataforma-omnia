import { getAtividadeById as getReal } from './atividadeService';
import api from './api';
// Atividades de aluno sempre vêm da aplicação real, na versão distribuída.
export async function getAtividadeById(id: string) {
  try { return await api.get(`/aluno/atividades/${id}`).then(r => r.data.data); }
  catch { return getReal(id); }
}
