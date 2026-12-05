import api from './api';
import type { FeedbackAtividadeAluno, EnviarFeedbackAtividadeAlunoPayload } from '../types/aluno.types';
export async function getFeedbackAtividadeAluno(id: string) {
  return (await api.get<{ data: FeedbackAtividadeAluno | null }>('/aluno/aplicacoes/' + id + '/feedback'))
    .data.data;
}
export async function enviarFeedbackAtividadeAluno({
  aplicacaoId,
  ...dados
}: EnviarFeedbackAtividadeAlunoPayload) {
  return (
    await api.post<{ data: FeedbackAtividadeAluno }>('/aluno/aplicacoes/' + aplicacaoId + '/feedback', dados)
  ).data.data;
}
