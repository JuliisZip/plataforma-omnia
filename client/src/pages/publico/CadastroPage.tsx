import { TrilhaNavegacao } from '../../components/shared/TrilhaNavegacao';
import { useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { LogoOmnia } from '../../components/shared/LogoOmnia';
import { authHttp } from '../../services/api';
import { useTituloPagina } from '../../hooks/useTituloPagina';

type PerfilCadastro = 'aluno' | 'professor' | 'psicologo';

const PERFIS: { id: PerfilCadastro; titulo: string; descricao: string }[] = [
  { id: 'professor', titulo: 'Professor', descricao: 'Acesso após aprovação' },
  { id: 'psicologo', titulo: 'Psicólogo', descricao: 'Acesso após aprovação' },
  { id: 'aluno', titulo: 'Aluno', descricao: 'Acesso após o cadastro' },
];

const CLASSE_FOCO =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2';
const CLASSE_CAMPO =
  `mt-2 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-400 ${CLASSE_FOCO}`;

/**
 * Cadastro público da Omnia.
 * Aluno: POST /auth/register (API existente).
 * Professor/Psicólogo: POST /auth/solicitacoes-acesso (aprovação institucional).
 * A solicitação só é considerada enviada após resposta bem-sucedida da API.
 * O backend persiste a conta inativa, com o perfil solicitado, até aprovação.
 */
export function CadastroPage() {
  useTituloPagina('Criar conta');

  const [perfil, setPerfil] = useState<PerfilCadastro>('aluno');
  const [instituicao, setInstituicao] = useState('');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacaoSenha, setConfirmacaoSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarConfirmacao, setMostrarConfirmacao] = useState(false);
  const [ciente, setCiente] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [concluido, setConcluido] = useState(false);
  const precisaAprovacao = perfil !== 'aluno';

  async function handleCadastrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;
    setErro('');

    const nomeFinal = nome.trim();
    const emailFinal = email.trim().toLowerCase();

    if (nomeFinal.length < 2 || nomeFinal.length > 160) {
      setErro('Informe seu nome completo (entre 2 e 160 caracteres).');
      return;
    }
    if (emailFinal.length > 320) {
      setErro('O e-mail informado é muito longo.');
      return;
    }
    if (senha.length < 12) {
      setErro('Sua senha deve ter pelo menos 12 caracteres.');
      return;
    }
    if (new TextEncoder().encode(senha).length > 72) {
      setErro('Sua senha é muito longa. Escolha uma senha mais curta.');
      return;
    }
    if (senha !== confirmacaoSenha) {
      setErro('As senhas não coincidem. Confira e tente novamente.');
      return;
    }
    if (precisaAprovacao && !instituicao.trim()) { setErro('Informe o código da instituição.'); return; }
    if (!ciente) {
      setErro('Confirme sua solicitação para continuar.');
      return;
    }

    setEnviando(true);
    try {
      if (perfil === 'aluno') {
        // A API atual permite cadastro público apenas do perfil Aluno.
        await authHttp.post('/auth/register', {
          nome: nomeFinal,
          email: emailFinal,
          senha,
        });
      } else {
        // Não enviar outro perfil a /auth/register: essa rota cria um Aluno.
        // Backend: criar conta com perfil solicitado e ativo=false,
        // até que a administração aprove ou recuse a solicitação.
        await authHttp.post('/auth/solicitacoes-acesso', {
          nome: nomeFinal,
          email: emailFinal,
          senha,
          perfil,
          instituicao: instituicao.trim(),
        });
      }
      setSenha('');
      setConfirmacaoSenha('');
      setConcluido(true);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setErro('Já existe um cadastro ou solicitação com este e-mail. Se você já tem uma conta, tente entrar.');
      } else if (axios.isAxiosError(error) && error.response?.status === 429) {
        setErro('Muitas tentativas. Aguarde alguns minutos e tente novamente.');
      } else if (axios.isAxiosError(error) && [400, 422].includes(error.response?.status ?? 0)) {
        setErro('Confira as informações preenchidas, incluindo o código da instituição, e tente novamente.');
      } else {
        setErro(precisaAprovacao
          ? 'Não foi possível enviar sua solicitação agora. Tente novamente mais tarde.'
          : 'Não foi possível concluir o cadastro agora. Tente novamente mais tarde.');
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 pb-10 pt-4 text-gray-900 sm:px-6 sm:pt-6">
      <style>{`#cadastro-senha::-ms-reveal, #cadastro-confirmacao::-ms-reveal { display: none; }`}</style>
      <div className="mx-auto w-full max-w-3xl">
        <nav className="mb-5 flex items-center justify-between gap-4" aria-label="Navegação de acesso">
          <Link to="/" className={`rounded-md ${CLASSE_FOCO}`} aria-label="Voltar à página inicial da Omnia">
            <LogoOmnia className="h-12 w-auto max-w-[55vw] object-contain sm:h-14" />
          </Link>
          <Link to="/login" className={`shrink-0 rounded-md text-sm font-semibold text-indigo-700 hover:underline ${CLASSE_FOCO}`}>
            Voltar ao login
          </Link>
        </nav>
        <div className="mb-4"><TrilhaNavegacao itens={[{ rotulo: 'Início', rota: '/' }, { rotulo: 'Cadastro' }]} /></div>

        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm" aria-labelledby="titulo-cadastro">
          <div className="border-b border-gray-200 bg-indigo-50 px-6 py-7 sm:px-10 sm:py-8">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Plataforma Omnia</p>
            <h1 id="titulo-cadastro" className="mt-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
              {concluido ? (precisaAprovacao ? 'Solicitação enviada' : 'Conta criada com sucesso!') : 'Crie sua conta'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-600 sm:text-base">
              {concluido
                ? precisaAprovacao
                  ? 'Seu pedido de acesso foi recebido e seguirá para análise institucional.'
                  : 'Seu cadastro foi concluído. Agora você já pode entrar na plataforma.'
                : 'Faça parte de um ambiente de aprendizagem mais acessível e colaborativo.'}
            </p>
          </div>

          {concluido ? (
            <div className="px-6 py-10 sm:px-10" role="status">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 4 4L19 6" />
                </svg>
              </div>
              <h2 className="mt-5 text-xl font-semibold text-gray-900">
                {precisaAprovacao ? 'Aguardando aprovação' : 'Bem-vindo à Omnia!'}
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-gray-600">
                {precisaAprovacao
                  ? 'A administração da Omnia analisará seu cadastro. Você poderá acessar seu perfil quando a autorização for concedida.'
                  : 'Você pode acessar sua conta com o e-mail e a senha que acabou de cadastrar.'}
              </p>
              <Link to={precisaAprovacao ? '/' : '/login'} className={`mt-6 inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 ${CLASSE_FOCO}`}>
                {precisaAprovacao ? 'Voltar ao início' : 'Ir para o login'}
              </Link>
            </div>
          ) : (
            <form onSubmit={(event) => void handleCadastrar(event)} className="space-y-7 px-6 py-7 sm:px-10 sm:py-8" aria-busy={enviando}>
              <fieldset>
                <legend className="text-sm font-semibold text-gray-900">Qual é o seu perfil?</legend>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">Escolha como deseja participar da Omnia.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {PERFIS.map((opcao) => (
                    <label
                      key={opcao.id}
                      className={`relative flex min-h-[88px] cursor-pointer flex-col justify-center rounded-xl border px-4 py-3 text-left motion-safe:transition-colors focus-within:ring-2 focus-within:ring-indigo-600 focus-within:ring-offset-2 ${perfil === opcao.id ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600' : 'border-gray-200 bg-white hover:border-indigo-300'}`}
                    >
                      <input
                        type="radio"
                        name="perfil"
                        value={opcao.id}
                        checked={perfil === opcao.id}
                        disabled={enviando}
                        onChange={() => { setPerfil(opcao.id); setErro(''); }}
                        className="sr-only"
                      />
                      <span className={`block text-sm font-semibold ${perfil === opcao.id ? 'text-indigo-800' : 'text-gray-900'}`}>{opcao.titulo}</span>
                      <span className="mt-1 block text-xs leading-snug text-gray-600">{opcao.descricao}</span>
                    </label>
                  ))}
                </div>
                {precisaAprovacao && (
                  <p role="status" className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm leading-relaxed text-indigo-900">
                    Seu cadastro será encaminhado para análise institucional. O acesso ao perfil será liberado somente após aprovação.
                  </p>
                )}
              </fieldset>
              {precisaAprovacao && <div><label htmlFor="cadastro-instituicao" className="font-semibold">Código da instituição</label><input id="cadastro-instituicao" className={CLASSE_CAMPO} value={instituicao} onChange={e=>setInstituicao(e.target.value)} maxLength={160} required disabled={enviando} /><p className="mt-2 text-sm text-gray-600">Solicite o código à sua instituição.</p></div>}

              <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="cadastro-nome" className="block text-sm font-semibold text-gray-900">Nome completo</label>
                  <input id="cadastro-nome" type="text" name="nome" autoComplete="name" maxLength={160} minLength={2} required value={nome} onChange={(event) => setNome(event.target.value)} placeholder="Seu nome completo" className={CLASSE_CAMPO} disabled={enviando} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="cadastro-email" className="block text-sm font-semibold text-gray-900">E-mail</label>
                  <input id="cadastro-email" type="email" name="email" autoComplete="email" maxLength={320} required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seuemail@exemplo.com" className={CLASSE_CAMPO} disabled={enviando} />
                </div>
                <div>
                  <label htmlFor="cadastro-senha" className="block text-sm font-semibold text-gray-900">Senha</label>
                  <div className="relative mt-2">
                    <input id="cadastro-senha" type={mostrarSenha ? 'text' : 'password'} name="senha" autoComplete="new-password" required minLength={12} value={senha} onChange={(event) => setSenha(event.target.value)} placeholder="Mínimo de 12 caracteres" className={`${CLASSE_CAMPO} mt-0 pr-24`} disabled={enviando} aria-describedby="orientacao-senha" />
                    <div className="absolute inset-y-0 right-2 flex items-center">
                      <button type="button" onClick={() => setMostrarSenha((atual) => !atual)} aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={mostrarSenha} className={`inline-flex min-h-9 items-center justify-center rounded-md bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100 ${CLASSE_FOCO}`}>
                        {mostrarSenha ? 'Ocultar' : 'Mostrar'}
                      </button>
                    </div>
                  </div>
                </div>
                <div>
                  <label htmlFor="cadastro-confirmacao" className="block text-sm font-semibold text-gray-900">Confirmar senha</label>
                  <div className="relative mt-2">
                    <input id="cadastro-confirmacao" type={mostrarConfirmacao ? 'text' : 'password'} name="confirmacao" autoComplete="new-password" required value={confirmacaoSenha} onChange={(event) => setConfirmacaoSenha(event.target.value)} placeholder="Repita sua senha" className={`${CLASSE_CAMPO} mt-0 pr-24`} disabled={enviando} />
                    <div className="absolute inset-y-0 right-2 flex items-center">
                      <button type="button" onClick={() => setMostrarConfirmacao((atual) => !atual)} aria-label={mostrarConfirmacao ? 'Ocultar confirmação da senha' : 'Mostrar confirmação da senha'} aria-pressed={mostrarConfirmacao} className={`inline-flex min-h-9 items-center justify-center rounded-md bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100 ${CLASSE_FOCO}`}>
                        {mostrarConfirmacao ? 'Ocultar' : 'Mostrar'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <p id="orientacao-senha" className="-mt-3 text-xs text-gray-600">Use pelo menos 12 caracteres para proteger sua conta.</p>

              <label className="flex items-start gap-3 text-sm leading-relaxed text-gray-700">
                <input type="checkbox" required checked={ciente} onChange={(event) => setCiente(event.target.checked)} className={`mt-1 h-4 w-4 shrink-0 accent-indigo-600 ${CLASSE_FOCO}`} disabled={enviando} />
                <span>{precisaAprovacao
                  ? 'Confirmo que desejo solicitar acesso à Omnia com os dados informados.'
                  : 'Confirmo que desejo criar minha conta na Omnia com os dados informados.'}</span>
              </label>

              {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}

              <button type="submit" disabled={enviando} className={`flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 ${CLASSE_FOCO}`}>
                {enviando ? 'Enviando…' : precisaAprovacao ? 'Solicitar acesso' : 'Criar conta'}
              </button>
              <p className="text-center text-sm text-gray-600">
                Já tem uma conta?{' '}
                <Link to="/login" className={`font-semibold text-indigo-700 hover:underline ${CLASSE_FOCO}`}>Entre aqui</Link>
              </p>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
