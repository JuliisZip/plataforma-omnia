import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import axios from 'axios';
import api, {
  definirInstituicao,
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
  const carregarEscolas = useCallback(async () => {
    const { data } = await api.get<{ data: Escola[] }>('/auth/instituicoes');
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
    setCarregando(true);
    setErro('');
    try {
      const u = await restoreSession();
      await carregarEscolas();
      setUsuario(u);
    } catch (error) {
      limparEscola();
      setUsuario(null);
      setAccessToken(null);
      if (!axios.isAxiosError(error) || error.response?.status !== 401)
        setErro('Não foi possível conectar à API. Verifique a conexão e tente novamente.');
    } finally {
      setCarregando(false);
    }
  }, [carregarEscolas, limparEscola]);
  useEffect(() => {
    localStorage.removeItem('token');
    void restaurar();
    const expire = () => {
      limparEscola();
      setUsuario(null);
      setAccessToken(null);
    };
    window.addEventListener('omnia:session-expired', expire);
    return () => window.removeEventListener('omnia:session-expired', expire);
  }, [restaurar, limparEscola]);
  async function entrar(email: string, senha: string) {
    await waitForRefresh();
    const response = await authHttp.post('/auth/browser/login', { email, senha });
    limparEscola();
    setAccessToken(response.data.data.token);
    await carregarEscolas();
    setUsuario(response.data.data.usuario);
    setErro('');
  }
  async function sair() {
    await waitForRefresh();
    // Em falha de rede, mantém a sessão visível para permitir nova tentativa.
    await authHttp.post('/auth/browser/logout');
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
