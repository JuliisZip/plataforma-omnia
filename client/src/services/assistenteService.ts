import axios from 'axios';
import api from './api';
import { segundosDeEspera } from '../utils/assistenteTextos';
import type { CorpoDaBusca, RespostaDaBuscaExterna, ResultadoDaBuscaExterna, ResultadoDoServicoDoAssistente, RespostaDoAssistente } from '../types/assistente.types';

// Chamada à rota do assistente. O texto da busca vai só no corpo da requisição: não é guardado em localStorage, na URL nem em log.
// O cancelamento (troca de sessão ou contexto) é repassado a quem chamou; qualquer outra falha vira um resultado tipado.
export async function pesquisarComAssistente(corpo: CorpoDaBusca, signal?: AbortSignal): Promise<ResultadoDoServicoDoAssistente> {
  try {
    const r = await api.post<RespostaDoAssistente>('/biblioteca/assistente/pesquisa', corpo, { signal });
    return { tipo: 'ok', dados: r.data };
  } catch (e) {
    if (axios.isCancel(e)) throw e;
    if (axios.isAxiosError(e)) {
      const status = e.response?.status;
      if (status === 404) return { tipo: 'indisponivel' };
      if (status === 429) {
        const dados = e.response?.data as { janela?: string; retryAfter?: unknown } | undefined;
        return { tipo: 'limite', janela: dados?.janela === 'dia' ? 'dia' : 'minuto', retryAfter: segundosDeEspera(dados?.retryAfter ?? e.response?.headers?.['retry-after']) };
      }
    }
    return { tipo: 'erro' };
  }
}

// Fatia 2: busca externa. O corpo leva SÓ o texto da busca: os termos enviados à fonte são recalculados no servidor (o cliente nunca os informa).
export async function pesquisarFonteExterna(busca: string, signal?: AbortSignal): Promise<ResultadoDaBuscaExterna> {
  try {
    const r = await api.post<RespostaDaBuscaExterna>('/biblioteca/assistente/externa', { busca }, { signal });
    return { tipo: 'ok', dados: r.data };
  } catch (e) {
    if (axios.isCancel(e)) throw e;
    if (axios.isAxiosError(e)) {
      const status = e.response?.status;
      if (status === 404 || status === 403) return { tipo: 'indisponivel' };
      if (status === 429) {
        const dados = e.response?.data as { janela?: string; retryAfter?: unknown } | undefined;
        return { tipo: 'limite', janela: dados?.janela === 'dia' ? 'dia' : 'minuto', retryAfter: segundosDeEspera(dados?.retryAfter ?? e.response?.headers?.['retry-after']) };
      }
    }
    return { tipo: 'erro' };
  }
}
