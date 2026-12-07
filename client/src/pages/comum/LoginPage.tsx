import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { painelPorPerfil, useAuth } from '../../contexts/AuthContext';
import { useTituloPagina } from '../../hooks/useTituloPagina';
import { avisoDemonstracaoVisivel, TEXTO_AVISO_DEMONSTRACAO } from '../../config/ambienteDemonstracao';

export function LoginPage() {
  useTituloPagina('Entrar');
  const { usuario, carregando, entrar } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (carregando) return <p role="status" className="p-8">Verificando sessão…</p>;
  if (usuario) return <Navigate to={painelPorPerfil[usuario.perfil]} replace />;
  async function submit(event: FormEvent) {
    event.preventDefault(); setErro(''); setEnviando(true);
    try { await entrar(email, senha); }
    catch (error) {
      setErro(axios.isAxiosError(error) && error.response?.status === 401 ? 'E-mail ou senha inválidos.' : axios.isAxiosError(error) && error.response?.status === 429 ? 'Muitas tentativas. Aguarde e tente novamente.' : 'Não foi possível entrar. Verifique a conexão com a API.');
    } finally { setEnviando(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
    <section className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm" aria-labelledby="login-title">
      <img src="/branding/logo-omnia.png" alt="Omnia" className="mx-auto mb-6 h-16 object-contain" />
      <h1 id="login-title" className="text-2xl font-bold text-gray-900">Entre na sua conta</h1>
      <p className="mb-6 mt-2 text-gray-600">Acesse seu espaço de educação inclusiva.</p>
      {avisoDemonstracaoVisivel() && <p role="note" data-testid="aviso-demonstracao" className="-mt-2 mb-6 rounded-lg border border-amber-700 bg-amber-50 p-3 font-medium text-amber-950">{TEXTO_AVISO_DEMONSTRACAO}</p>}
      <form onSubmit={submit} className="space-y-4" aria-busy={enviando}>
        <div><label htmlFor="email" className="block font-medium">E-mail</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-400 p-3 focus:ring-2 focus:ring-indigo-600" /></div>
        <div><label htmlFor="senha" className="block font-medium">Senha</label><input id="senha" type="password" autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-400 p-3 focus:ring-2 focus:ring-indigo-600" /></div>
        {erro && <p role="alert" className="text-red-700">{erro}</p>}
        <button disabled={enviando} className="min-h-11 w-full rounded-lg bg-indigo-700 p-3 font-semibold text-white disabled:opacity-60">{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </section>
  </main>;
}
