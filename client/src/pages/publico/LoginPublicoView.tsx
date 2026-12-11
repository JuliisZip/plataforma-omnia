import { TrilhaNavegacao } from '../../components/shared/TrilhaNavegacao';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { LogoOmnia } from '../../components/shared/LogoOmnia';

/**
 * Apresentação da tela pública de Login.
 * A autenticação real continua no AuthContext e em LoginPage.tsx.
 * Este componente recebe a ação de entrada por propriedade e não chama a API.
 * Ajustes locais: card sem centralização vertical; botão Mostrar centralizado e lilás.
 */
interface LoginPublicoViewProps {
  onEntrar: (email: string, senha: string) => Promise<void> | void;
  enviando?: boolean;
  erro?: string;
  linkRecuperacao?: string;
  linkCadastro?: string;
  linkPaginaInicial?: string;
  mensagemPreview?: string;
  // Aviso de ambiente de demonstração (VITE_AVISO_DEMONSTRACAO=true no build; texto em config/ambienteDemonstracao.ts). Ausente = nada aparece.
  avisoDemonstracao?: string;
}

const CLASSE_FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2';
const CLASSE_CAMPO = `block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-400 ${CLASSE_FOCO}`;

function IconePilar({ tipo }: { tipo: 'colaboracao' | 'acessibilidade' | 'inclusao' }) {
  const base = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };
  if (tipo === 'colaboracao') return <svg {...base}><circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20v-2.5a5.5 5.5 0 0 1 11 0V20M14 15a4.5 4.5 0 0 1 7.5 3.5V20"/></svg>;
  if (tipo === 'acessibilidade') return <svg {...base}><path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14"/></svg>;
  return <svg {...base}><path d="M20.5 8.5c0 5.6-8.5 10.7-8.5 10.7S3.5 14.1 3.5 8.5A4.7 4.7 0 0 1 12 5.6a4.7 4.7 0 0 1 8.5 2.9Z"/></svg>;
}

const PILARES = [
  { tipo: 'colaboracao', titulo: 'Colaboração', descricao: 'Professores, psicólogos e alunos conectados.' },
  { tipo: 'acessibilidade', titulo: 'Acessibilidade', descricao: 'Recursos pensados para diferentes formas de aprender.' },
  { tipo: 'inclusao', titulo: 'Inclusão', descricao: 'Uma experiência acolhedora e adaptada.' },
] as const;

export function LoginPublicoView({
  onEntrar,
  enviando = false,
  erro = '',
  linkRecuperacao = '/recuperar-senha',
  linkCadastro = '/cadastro',
  linkPaginaInicial = "/",
  mensagemPreview,
  avisoDemonstracao,
}: LoginPublicoViewProps) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onEntrar(email, senha);
  };

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900 sm:px-6 sm:py-10 lg:flex lg:items-center lg:justify-center">
      <div className="mx-auto grid w-full max-w-6xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:grid-cols-2">
        <section aria-label="Apresentação da Omnia" className="border-b border-gray-200 bg-gray-50 p-7 sm:p-10 lg:flex lg:flex-col lg:justify-between lg:border-b-0 lg:border-r lg:p-12">
          <div>
            {linkPaginaInicial ? (
              <a href={linkPaginaInicial} className={`inline-block rounded-md ${CLASSE_FOCO}`} aria-label="Voltar à página inicial da Omnia">
                <LogoOmnia className="h-14 w-auto max-w-full object-contain sm:h-16" />
              </a>
            ) : <LogoOmnia className="h-14 w-auto max-w-full object-contain sm:h-16" />}
            <p className="mt-8 text-xs font-semibold uppercase tracking-wide text-indigo-700">Plataforma colaborativa de aprendizagem</p>
            <h1 className="mt-3 max-w-md text-3xl font-bold leading-tight tracking-tight text-gray-900 sm:text-4xl">Um espaço para aprender e incluir.</h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-gray-600">Acesse o ambiente Omnia com os recursos e as atividades do seu perfil.</p>
          </div>
          <ul className="mt-8 hidden space-y-5 sm:block" aria-label="Pilares da plataforma">
            {PILARES.map((pilar) => (
              <li key={pilar.tipo} className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700"><IconePilar tipo={pilar.tipo} /></span>
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">{pilar.titulo}</h2>
                  <p className="mt-0.5 text-sm leading-relaxed text-gray-600">{pilar.descricao}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-8 hidden text-xs text-gray-500 lg:block">Omnia — Plataforma colaborativa para aprendizagem e inclusão.</p>
        </section>

        <section aria-labelledby="titulo-login" className="flex flex-col justify-center p-7 sm:p-10 lg:p-12">
          {mensagemPreview && <p role="status" className="mb-6 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">{mensagemPreview}</p>}
          {linkPaginaInicial && <div className="mb-4"><TrilhaNavegacao itens={[{ rotulo: 'Início', rota: linkPaginaInicial }, { rotulo: 'Entrar' }]} /></div>}
          <p className="text-sm font-semibold text-indigo-700">Bem-vindo à Omnia</p>
          <h2 id="titulo-login" className="mt-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Entre na sua conta</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">Informe suas credenciais para acessar a plataforma.</p>

          {avisoDemonstracao && <p role="note" data-testid="aviso-demonstracao" className="mt-6 rounded-lg border border-amber-700 bg-amber-50 p-3 font-medium text-amber-950">{avisoDemonstracao}</p>}
          <form onSubmit={submit} className="mt-8 space-y-5" aria-busy={enviando}>
            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold text-gray-900">E-mail</label>
              <input id="login-email" name="email" type="email" autoComplete="username" placeholder="seuemail@exemplo.com" required value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={Boolean(erro)} className={`${CLASSE_CAMPO} mt-2`} />
            </div>
            <div>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="login-senha" className="block text-sm font-semibold text-gray-900">Senha</label>
                <a href={linkRecuperacao} className={`rounded text-sm font-medium text-indigo-700 underline-offset-4 hover:underline ${CLASSE_FOCO}`}>Esqueceu a senha?</a>
              </div>
              <div className="relative mt-2">
                {/* O Edge possui um botão nativo de revelar senha; ocultamos para não duplicar o nosso. */}
                <style>{`#login-senha::-ms-reveal, #login-senha::-ms-clear { display: none; }`}</style>
                <input
                  id="login-senha"
                  name="senha"
                  type={mostrarSenha ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={senha}
                  onChange={(event) => setSenha(event.target.value)}
                  aria-invalid={Boolean(erro)}
                  className={`${CLASSE_CAMPO} pr-24`}
                />
                <div className="absolute inset-y-0 right-2 flex items-center">
                  <button
                    type="button"
                    className={`inline-flex min-h-9 items-center justify-center rounded-md bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:text-indigo-900 ${CLASSE_FOCO}`}
                    
                    onClick={() => setMostrarSenha((valor) => !valor)}
                    aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {mostrarSenha ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
              </div>
            </div>
            {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
            <button type="submit" disabled={enviando} className={`flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 ${CLASSE_FOCO}`}>
              {enviando ? 'Entrando…' : 'Entrar na plataforma'}
            </button>
          </form>
          <p className="mt-5 text-center text-xs leading-relaxed text-gray-600">Seu ambiente será identificado automaticamente após o login.</p>
          <p className="mt-7 border-t border-gray-200 pt-5 text-center text-sm text-gray-600">
            Ainda não tem conta?{' '}
            <a href={linkCadastro} className={`font-semibold text-indigo-700 underline-offset-4 hover:underline ${CLASSE_FOCO}`}>Cadastre-se</a>
          </p>
        </section>
      </div>
    </main>
  );
}
