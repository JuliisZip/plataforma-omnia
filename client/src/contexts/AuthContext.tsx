import { removerLegado } from '../utils/rascunhoAplicacaoAtividade';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import axios from 'axios';
import api, {
  definirInstituicao,
  identificarUsuario,
  eventoSessao,
  publicarMudancaSessao,
  reconhecerSessao,
  authHttp,
  refreshAccessToken,
  setAccessToken,
  waitForRefresh,
} from '../services/api';

export type Perfil = 'aluno' | 'professor' | 'psicologo' | 'admin';
export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
}
export const painelPorPerfil: Record<Perfil, string> = {
  aluno: '/aluno/painel',
  professor: '/professor/painel',
  psicologo: '/psicologo/curadoria',
  admin: '/administracao',
};
type Escola = { id: string; nome: string };
interface Auth {
  escolas: Escola[];
  escola: string | null;
  escolher(id: string): void;
  usuario: Usuario | null;
  carregando: boolean;
  erro: string;
  entrar(email: string, senha: string): Promise<void>;
  sair(): Promise<void>;
  restaurar(): Promise<void>;
}
const Context = createContext<Auth | null>(null);
let bootstrap: Promise<Usuario> | null = null;
function restoreSession() {
  // StrictMode repete efeitos no desenvolvimento: compartilha a operação em curso.
  if (!bootstrap)
    bootstrap = refreshAccessToken()
      .then(() => api.get('/auth/me'))
      .then((r) => r.data.data as Usuario)
      .finally(() => {
        bootstrap = null;
      });
  return bootstrap;
}
export function AuthProvider({ children }: { children: ReactNode }) {
  const operacao = useRef(0);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [escolas, setEscolas] = useState<Escola[]>([]);
  const [escola, setEscola] = useState<string | null>(null);
  const limparEscola = useCallback(() => {
    definirInstituicao(null);
    setEscola(null);
    setEscolas([]);
  }, []);
  const carregarEscolas = useCallback(async (inicio: number) => {
    const { data } = await api.get<{ data: Escola[] }>('/auth/instituicoes');
    if (inicio !== operacao.current) throw new axios.CanceledError();
    const id = data.data.length === 1 ? data.data[0].id : null;
    definirInstituicao(id);
    setEscola(id);
    setEscolas(data.data);
  }, []);
  function escolher(id: string) {
    if (escolas.some((e) => e.id === id)) {
      definirInstituicao(id);
      setEscola(id);
    }
  }
  const restaurar = useCallback(async () => {
    const inicio = ++operacao.current;
    setCarregando(true);
    setErro('');
    try {
      const u = await restoreSession();
      await carregarEscolas(inicio);
      identificarUsuario(u.id);
      setUsuario(u);
    } catch (error) {
      if (inicio !== operacao.current) return;
      limparEscola();
      setUsuario(null);
      setAccessToken(null);
      if (!axios.isAxiosError(error) || error.response?.status !== 401)
        setErro('Não foi possível conectar à API. Verifique a conexão e tente novamente.');
    } finally {
      if (inicio === operacao.current) setCarregando(false);
    }
  }, [carregarEscolas, limparEscola]);
  useEffect(() => {
    removerLegado();
    const limparHistorico = () => {
      const entrada = history.state;
      if (entrada?.usr?.payload || entrada?.usr?.rascunho)
        history.replaceState({ ...entrada, usr: null }, '');
    };
    limparHistorico();
    window.addEventListener('popstate', limparHistorico);
    const ocultar = (e: PageTransitionEvent) => {
      if (e.persisted) document.documentElement.style.visibility = 'hidden';
    };
    window.addEventListener('pagehide', ocultar);
    void restaurar();
    const expire = () => {
      operacao.current++;
      setCarregando(false);
      setErro('');
      limparEscola();
      setUsuario(null);
      setAccessToken(null);
    };
    window.addEventListener('omnia:session-expired', expire);
    const outraAba = (e: StorageEvent) => {
      if (e.key === eventoSessao) {
        reconhecerSessao();
        expire();
      }
    };
    const voltar = (e: PageTransitionEvent) => {
      if (e.persisted) {
        expire();
        window.location.reload();
      }
    };
    window.addEventListener('storage', outraAba);
    window.addEventListener('pageshow', voltar);
    return () => {
      window.removeEventListener('pagehide', ocultar);
      window.removeEventListener('popstate', limparHistorico);
      window.removeEventListener('omnia:session-expired', expire);
      window.removeEventListener('storage', outraAba);
      window.removeEventListener('pageshow', voltar);
    };
  }, [restaurar, limparEscola]);
  async function entrar(email: string, senha: string) {
    await waitForRefresh();
    const inicio = ++operacao.current;
    const response = await authHttp.post('/auth/browser/login', { email, senha });
    limparEscola();
    if (inicio !== operacao.current) throw new axios.CanceledError();
    publicarMudancaSessao();
    setAccessToken(response.data.data.token, response.data.data.usuario.id);
    await carregarEscolas(inicio);
    setUsuario(response.data.data.usuario);
    setErro('');
  }
  async function sair() {
    await waitForRefresh();
    // Em falha de rede, mantém a sessão visível para permitir nova tentativa.
    await authHttp.post('/auth/browser/logout');
    operacao.current++;
    publicarMudancaSessao();
    limparEscola();
    setAccessToken(null);
    setUsuario(null);
  }
  return (
    <Context.Provider
      value={{ escolas, escola, escolher, usuario, carregando, erro, entrar, sair, restaurar }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('AuthProvider ausente.');
  return value;
}
