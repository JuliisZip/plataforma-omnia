import api from './api';
import type { Notificacao } from '../types/notificacao.types';
export const EVENTO_NOTIFICACOES_ATUALIZADAS = 'omnia:notificacoes-atualizadas';
export async function getNotificacoes(signal?: AbortSignal) {
  return (await api.get<{ data: Notificacao[] }>('/notificacoes', { signal })).data.data;
}
export async function getQuantidadeNotificacoesNaoLidas(signal?: AbortSignal) {
  return (await api.get<{ data: { quantidade: number } }>('/notificacoes/nao-lidas/quantidade', { signal })).data.data
    .quantidade;
}
export async function marcarNotificacaoComoLida(id: string) {
  const r = await api.patch<{ data: Notificacao }>('/notificacoes/' + id + '/lida');
  window.dispatchEvent(new Event(EVENTO_NOTIFICACOES_ATUALIZADAS));
  return r.data.data;
}
export async function marcarTodasNotificacoesComoLidas() {
  await api.patch('/notificacoes/marcar-todas-lidas');
  window.dispatchEvent(new Event(EVENTO_NOTIFICACOES_ATUALIZADAS));
}
