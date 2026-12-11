import { TrilhaNavegacao } from '../../components/shared/TrilhaNavegacao';
import { useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { Link, useSearchParams } from 'react-router-dom';
import { useTituloPagina } from '../../hooks/useTituloPagina';
import { LogoOmnia } from '../../components/shared/LogoOmnia';
import { requestRecuperacaoSenha, resetSenha } from '../../services/recuperacaoSenhaService';

const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2';
const CAMPO = `mt-2 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-400 ${FOCO}`;
const BOTAO = `inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 ${FOCO}`;

function CabecalhoAcesso() {
  return (
    <nav className="mb-5 flex items-center justify-between gap-4" aria-label="Navegação de acesso">
      <Link to="/" aria-label="Página inicial da Omnia" className={`inline-block rounded-md ${FOCO}`}>
        <LogoOmnia className="h-12 w-auto max-w-full object-contain sm:h-14" />
      </Link>
      <Link to="/login" className={`shrink-0 text-sm font-semibold text-indigo-700 hover:underline ${FOCO}`}>
        Voltar ao login
      </Link>
    </nav>
  );
}

function IconeSeguranca() {
  return (
    <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
      </svg>
    </span>
  );
}

function textoErro(error: unknown) {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 404 || error.response?.status === 501 || error.response?.status === 503) {
      return 'A recuperação de senha está temporariamente indisponível. Tente novamente mais tarde ou procure o responsável pela sua instituição.';
    }
    if (error.response?.status === 429) {
      return 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.';
    }
  }
  return 'Não foi possível concluir a solicitação. Verifique a conexão com a API e tente novamente.';
}

/** Tela para solicitar o envio de um link de redefinição. */
export function RecuperarSenhaPage() {
  useTituloPagina('Recuperar senha');
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState('');

  async function handleEnviar(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (enviando) return;
    setErro('');
    setEnviando(true);
    try {
      await requestRecuperacaoSenha(email.trim().toLowerCase());
      setEnviado(true);
    } catch (error) {
      setErro(textoErro(error));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 pb-10 pt-4 text-gray-900 sm:px-6 sm:pt-6">
      <div className="mx-auto w-full max-w-xl">
        <CabecalhoAcesso />
        <div className="mb-4"><TrilhaNavegacao itens={[{ rotulo: 'Início', rota: '/' }, { rotulo: 'Entrar', rota: '/login' }, { rotulo: 'Recuperar senha' }]} /></div>
        <section aria-labelledby="titulo-recuperacao" className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 bg-indigo-50 px-6 py-7 sm:px-9">
            <IconeSeguranca />
            <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-indigo-700">Segurança da conta</p>
            <h1 id="titulo-recuperacao" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {enviado ? 'Confira seu e-mail' : 'Esqueceu sua senha?'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-600 sm:text-base">
              {enviado
                ? 'Se houver uma conta vinculada ao e-mail informado, as instruções de recuperação serão enviadas para ela.'
                : 'Informe o e-mail da sua conta para receber as instruções de redefinição de senha.'}
            </p>
          </div>

          {enviado ? (
            <div className="space-y-5 px-6 py-8 sm:px-9" role="status">
              <p className="text-sm leading-relaxed text-gray-700">
                Verifique sua caixa de entrada e a pasta de spam. O link, quando enviado, é válido por 30 minutos. Se não receber as instruções, tente novamente mais tarde ou procure o responsável pela sua instituição.
              </p>
              <p className="break-all rounded-lg bg-gray-50 px-4 py-3 text-sm font-medium text-gray-800">{email.trim().toLowerCase()}</p>
              {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
              <button type="button" onClick={() => void handleEnviar()} disabled={enviando} className={`w-full ${BOTAO}`}>
                {enviando ? 'Reenviando…' : 'Reenviar instruções'}
              </button>
            </div>
          ) : (
            <form onSubmit={(event) => void handleEnviar(event)} aria-busy={enviando} className="space-y-5 px-6 py-8 sm:px-9">
              <div>
                <label htmlFor="recuperar-email" className="block text-sm font-semibold text-gray-900">E-mail cadastrado</label>
                <input
                  id="recuperar-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={320}
                  placeholder="seuemail@exemplo.com"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={CAMPO}
                  disabled={enviando}
                />
              </div>
              {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
              <button type="submit" disabled={enviando} className={`w-full ${BOTAO}`}>
                {enviando ? 'Enviando…' : 'Enviar instruções'}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

/** Tela para o link com token enviado ao e-mail, quando houver backend. */
export function RedefinirSenhaPage() {
  useTituloPagina('Redefinir senha');
  const [parametros, setParametros] = useSearchParams();
  const [token] = useState(() => parametros.get('token')?.trim() ?? '');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState(false);
  const [erro, setErro] = useState('');

  async function handleRedefinir(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando || !token) return;
    setErro('');
    if (senha.length < 12 || new TextEncoder().encode(senha).length > 72) {
      setErro(senha.length < 12 ? 'Use uma senha com pelo menos 12 caracteres.' : 'Sua senha é muito longa. Escolha uma senha mais curta.');
      return;
    }
    if (senha !== confirmacao) {
      setErro('As senhas informadas não coincidem.');
      return;
    }
    setEnviando(true);
    try {
      await resetSenha(token, senha);
      setSenha('');
      setConfirmacao('');
      setConcluido(true);
      setParametros({}, {replace: true});
    } catch (error) {
      if (axios.isAxiosError(error) && (error.response?.status === 400 || error.response?.status === 410)) {
        setErro('O link pode estar inválido ou expirado. Solicite uma nova recuperação de senha.');
      } else {
        setErro(textoErro(error));
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 pb-10 pt-4 text-gray-900 sm:px-6 sm:pt-6">
      <style>{`#nova-senha::-ms-reveal, #confirmar-nova-senha::-ms-reveal { display: none; }`}</style>
      <div className="mx-auto w-full max-w-xl">
        <CabecalhoAcesso />
        <div className="mb-4"><TrilhaNavegacao itens={[{ rotulo: 'Início', rota: '/' }, { rotulo: 'Entrar', rota: '/login' }, { rotulo: 'Redefinir senha' }]} /></div>
        <section aria-labelledby="titulo-redefinicao" className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 bg-indigo-50 px-6 py-7 sm:px-9">
            <IconeSeguranca />
            <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-indigo-700">Segurança da conta</p>
            <h1 id="titulo-redefinicao" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {concluido ? 'Senha atualizada' : !token ? 'Link de recuperação inválido' : 'Crie uma nova senha'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              {concluido ? 'Sua senha foi redefinida com sucesso.' : !token ? 'Solicite um novo link para redefinir sua senha com segurança.' : 'Escolha uma senha segura para sua conta Omnia.'}
            </p>
          </div>
          <div className="px-6 py-8 sm:px-9">
            {concluido ? (
              <div className="space-y-5" role="status">
                <p className="text-sm text-gray-700">Agora você pode entrar com sua nova senha.</p>
                <Link to="/login" className={`w-full ${BOTAO}`}>Ir para o login</Link>
              </div>
            ) : !token ? (
              <div className="space-y-5">
                <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  Não foi encontrado um link válido para redefinir sua senha.
                </p>
                <Link to="/recuperar-senha" className={`w-full ${BOTAO}`}>Solicitar novo link</Link>
              </div>
            ) : (
              <form onSubmit={(event) => void handleRedefinir(event)} className="space-y-5" aria-busy={enviando}>
                <div>
                  <label htmlFor="nova-senha" className="block text-sm font-semibold">Nova senha</label>
                  <div className="relative mt-2">
                    <input id="nova-senha" type={mostrarSenha ? 'text' : 'password'} autoComplete="new-password" required minLength={12} value={senha} onChange={(event) => setSenha(event.target.value)} className={`${CAMPO} mt-0 pr-24`} disabled={enviando} />
                    <div className="absolute inset-y-0 right-2 flex items-center">
                      <button type="button" onClick={() => setMostrarSenha((valor) => !valor)} aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'} className={`inline-flex min-h-9 items-center rounded-md bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100 ${FOCO}`}>
                        {mostrarSenha ? 'Ocultar' : 'Mostrar'}
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-gray-600">Use uma senha com pelo menos 12 caracteres.</p>
                </div>
                <div>
                  <label htmlFor="confirmar-nova-senha" className="block text-sm font-semibold">Confirmar nova senha</label>
                  <input id="confirmar-nova-senha" type={mostrarSenha ? 'text' : 'password'} autoComplete="new-password" required value={confirmacao} onChange={(event) => setConfirmacao(event.target.value)} className={CAMPO} disabled={enviando} />
                </div>
                {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
                <button type="submit" disabled={enviando} className={`w-full ${BOTAO}`}>
                  {enviando ? 'Salvando…' : 'Salvar nova senha'}
                </button>
                <Link to="/recuperar-senha" className={`block rounded-md py-2 text-center text-sm font-medium text-indigo-700 hover:underline ${FOCO}`}>Solicitar outro link</Link>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
