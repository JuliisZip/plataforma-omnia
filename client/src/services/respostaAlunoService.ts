import api from './api';
import type { RespostaAtividadeAluno, SalvarRespostaAtividadeAlunoPayload } from '../types/aluno.types';
export async function getRespostaAtividadeAluno(id: string) {
  return (await api.get<{ data: RespostaAtividadeAluno | null }>('/aluno/aplicacoes/' + id + '/resposta'))
    .data.data;
}
export async function salvarRespostaAtividadeAluno({
  aplicacaoId,
  texto,
  anexos,
}: SalvarRespostaAtividadeAlunoPayload) {
  return (
    await api.put<{ data: RespostaAtividadeAluno }>('/aluno/aplicacoes/' + aplicacaoId + '/resposta', {
      texto,
      anexos,
    })
  ).data.data;
}
