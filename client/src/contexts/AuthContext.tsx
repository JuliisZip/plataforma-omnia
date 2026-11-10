import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import axios from 'axios';
import api, { authHttp, refreshAccessToken, setAccessToken, waitForRefresh } from '../services/api';

export type Perfil = 'aluno' | 'professor' | 'psicologo' | 'admin';
export interface Usuario { id: string; nome: string; email: string; perfil: Perfil }
export const painelPorPerfil: Record<Perfil, string> = { aluno: '/aluno/painel', professor: '/professor/painel', psicologo: '/psicologo/curadoria', admin: '/administracao' };
interface Auth {
  usuario: Usuario | null; carregando: boolean; erro: string;
  entrar(email: string, senha: string): Promise<void>;
  sair(): Promise<void>; restaurar(): Promise<void>;
}
const Context = createContext<Auth | null>(null);
let bootstrap: Promise<Usuario> | null = null;
function restoreSession() {
  // StrictMode repete efeitos no desenvolvimento: compartilha a operação em curso.
  if (!bootstrap) bootstrap = refreshAccessToken().then(() => api.get('/auth/me')).then(r => r.data.data as Usuario).finally(() => { bootstrap = null; });
  return bootstrap;
}
export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const restaurar = useCallback(async () => {
    setCarregando(true); setErro('');
    try { setUsuario(await restoreSession()); }
    catch (error) {
      setUsuario(null); setAccessToken(null);
      if (!axios.isAxiosError(error) || error.response?.status !== 401) setErro('Não foi possível conectar à API. Verifique a conexão e tente novamente.');
    } finally { setCarregando(false); }
  }, []);
  useEffect(() => {
    localStorage.removeItem('token');
    void restaurar();
    const expire = () => { setUsuario(null); setAccessToken(null); };
    window.addEventListener('omnia:session-expired', expire);
    return () => window.removeEventListener('omnia:session-expired', expire);
  }, [restaurar]);
  async function entrar(email: string, senha: string) {
    await waitForRefresh();
    const response = await authHttp.post('/auth/browser/login', { email, senha });
    setAccessToken(response.data.data.token); setUsuario(response.data.data.usuario); setErro('');
  }
  async function sair() {
    await waitForRefresh();
    // Em falha de rede, mantém a sessão visível para permitir nova tentativa.
    await authHttp.post('/auth/browser/logout');
    setAccessToken(null); setUsuario(null);
  }
  return <Context.Provider value={{ usuario, carregando, erro, entrar, sair, restaurar }}>{children}</Context.Provider>;
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('AuthProvider ausente.');
  return value;
}
