import { definirEscopoRascunhos } from '../utils/rascunhoAplicacaoAtividade';
import axios from 'axios';

export const authHttp = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api',
  timeout: 10000,
  withCredentials: true,
});
const api = axios.create({ baseURL: authHttp.defaults.baseURL, timeout: 10000 });
export const eventoSessao = 'omnia:mudanca-de-sessao';
let usuario: string | null = null;
let marcador = localStorage.getItem(eventoSessao);
export function publicarMudancaSessao() {
  marcador = crypto.randomUUID();
  localStorage.setItem(eventoSessao, marcador);
}
function verificarSessao() {
  if (localStorage.getItem(eventoSessao) !== marcador) throw new axios.CanceledError('Sessão alterada.');
}
export function reconhecerSessao() {
  marcador = localStorage.getItem(eventoSessao);
}
let geracao = 0;
let instituicao: string | null = null;
export function definirInstituicao(id: string | null) {
  if (instituicao !== id) geracao++;
  instituicao = id;
  definirEscopoRascunhos(usuario, id);
}
let accessToken: string | null = null;
let refreshing: Promise<string> | null = null;
export function setAccessToken(token: string | null, ator: string | null = null) {
  geracao++;
  usuario = ator;
  definirEscopoRascunhos(usuario, instituicao);
  accessToken = token;
}

// Reutiliza a renovação em andamento para não consumir o mesmo refresh duas vezes.
export function refreshAccessToken() {
  if (!refreshing) {
    const inicial = geracao;
    refreshing = authHttp
      .post('/auth/browser/refresh')
      .then((response) => {
        verificarSessao();
        if (inicial !== geracao) throw new axios.CanceledError('Sessão alterada.');
        accessToken = response.data.data.token;
        return accessToken!;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}
export async function waitForRefresh() {
  await refreshing?.catch(() => undefined);
}
api.interceptors.request.use(
  (config) => {
    verificarSessao();
    Object.assign(config, { _geracao: geracao });
    if (instituicao && !config.url?.startsWith('/auth/')) config.headers.set('X-Instituicao-Id', instituicao);
    if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    return config;
  },
  (error) => {
    throw error;
  },
  { synchronous: true },
);
api.interceptors.response.use(
  (response) => {
    verificarSessao();
    if (Reflect.get(response.config, '_geracao') !== geracao)
      throw new axios.CanceledError('Contexto alterado.');
    return response;
  },
  async (error) => {
    verificarSessao();
    const config = error.config;
    if (config && config._geracao !== geracao) throw new axios.CanceledError('Contexto alterado.');
    if (error.response?.status === 401 && config && !config._retried) {
      config._retried = true;
      try {
        if (!accessToken || config.headers.Authorization === `Bearer ${accessToken}`)
          await refreshAccessToken();
        if (config._geracao !== geracao) throw new axios.CanceledError('Contexto alterado.');
        config.headers.Authorization = `Bearer ${accessToken}`;
        return await api(config);
      } catch (refreshError) {
        verificarSessao();
        if (config._geracao !== geracao) throw new axios.CanceledError('Contexto alterado.');
        if (axios.isAxiosError(refreshError) && refreshError.response?.status === 401) {
          accessToken = null;
          window.dispatchEvent(new Event('omnia:session-expired'));
        }
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  },
);
export default api;

export function identificarUsuario(id: string) {
  usuario = id;
  definirEscopoRascunhos(usuario, instituicao);
}
