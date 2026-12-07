import axios from 'axios';
import api from './api';
import { segundosDeEspera } from '../utils/assistenteTextos';
import type { CorpoDaBusca, ResultadoDoServicoDoAssistente, RespostaDoAssistente } from '../types/assistente.types';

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
