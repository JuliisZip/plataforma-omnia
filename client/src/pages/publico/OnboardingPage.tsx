import { useNavigate } from 'react-router-dom';
import { FooterSistema } from '../../components/shared/FooterSistema';
import { LogoOmnia } from '../../components/shared/LogoOmnia';
import { PreferenciasLeitura } from '../../components/shared/PreferenciasLeitura';
import { painelPorPerfil, useAuth, type Perfil } from '../../contexts/AuthContext';
import {
  useConfiguracoesAcessibilidade,
  type TamanhoFonte,
  type TemaVisual,
} from '../../contexts/ConfiguracoesAcessibilidadeContext';
import { useTituloPagina } from '../../hooks/useTituloPagina';
import './onboardingAcessibilidade.css';

const CLASSE_FOCO =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2';

const OPCOES_TEMA: { valor: TemaVisual; titulo: string; descricao: string }[] = [
  { valor: 'claro', titulo: 'Claro', descricao: 'Visual suave e luminoso.' },
  { valor: 'escuro', titulo: 'Escuro', descricao: 'Menos brilho durante a leitura.' },
  { valor: 'daltonico', titulo: 'Modo daltônico', descricao: 'Paleta de cores adaptada para pessoas com daltonismo.' },
  { valor: 'alto_contraste', titulo: 'Alto contraste', descricao: 'Fundo preto, textos claros e bordas reforçadas.' },
];

const OPCOES_FONTE: { valor: TamanhoFonte; titulo: string; amostra: string }[] = [
  { valor: 'pequena', titulo: 'Pequena', amostra: 'A' },
  { valor: 'padrao', titulo: 'Padrão', amostra: 'A' },
  { valor: 'grande', titulo: 'Grande', amostra: 'A' },
  { valor: 'muito_grande', titulo: 'Muito grande', amostra: 'A' },
];

const NOMES_PERFIL: Record<Perfil, string> = {
  aluno: 'Aluno',
  professor: 'Professor',
  psicologo: 'Psicólogo',
  admin: 'Administrador',
};

const MENSAGENS_PERFIL: Record<Perfil, string> = {
  aluno: 'Acesse suas atividades e acompanhe seu aprendizado em um espaço feito para você.',
  professor: 'Organize turmas, acompanhe atividades e colabore com a equipe de curadoria.',
  psicologo: 'Analise propostas pedagógicas e contribua para adaptações mais inclusivas.',
  admin: 'Acompanhe a administração da plataforma e as informações institucionais.',
};

export function OnboardingPage() {
  useTituloPagina('Boas-vindas e acessibilidade');

  const { usuario } = useAuth();
  const navegar = useNavigate();
  const { configuracoes, atualizarConfiguracoes, restaurarPadrao, erroArmazenamento } = useConfiguracoesAcessibilidade();

  function continuar() {
    if (usuario) {
      try {
        window.localStorage.setItem(`omnia:onboarding-concluido:${usuario.id}`, 'sim');
      } catch {
        // A navegação continua mesmo quando o armazenamento local está desabilitado.
      }
      navegar(painelPorPerfil[usuario.perfil]);
      return;
    }
    navegar('/login');
  }

  return (
    <div className="omnia-onboarding-page flex min-h-screen flex-col bg-gray-50 text-gray-900">
      <a href="#preferencias" className={`sr-only rounded-lg bg-indigo-700 px-4 py-3 text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 ${CLASSE_FOCO}`}>
        Ir para as configurações
      </a>

      <main className="flex-1 px-4 pb-10 pt-4 sm:px-6 sm:pt-6">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="omnia-onboarding-logo flex max-w-[60%] items-center px-2 py-1.5 sm:px-3 sm:py-2">
              <LogoOmnia className="h-12 w-auto max-w-full object-contain sm:h-14" />
            </div>
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800">
              Personalização inicial
            </span>
          </div>

          <div className="grid overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:grid-cols-[0.9fr_1.1fr]">
            <section className="flex flex-col justify-between border-b border-gray-200 bg-gray-50 p-6 sm:p-10 lg:border-b-0 lg:border-r lg:p-12" aria-labelledby="titulo-boas-vindas">
              <div>
                <span className="inline-flex min-h-9 items-center rounded-full border border-indigo-200 bg-indigo-50 px-4 text-xs font-semibold text-indigo-800">
                  Boas-vindas à Omnia
                </span>
                <h1 id="titulo-boas-vindas" className="mt-5 max-w-md text-3xl font-bold leading-tight tracking-tight text-gray-900 sm:text-4xl">
                  Um espaço que se adapta a você.
                </h1>
                <p className="mt-4 max-w-lg text-base leading-relaxed text-gray-600">
                  Confira suas preferências atuais ou ajuste como deseja visualizar e utilizar a plataforma. Você poderá alterá-las a qualquer momento.
                </p>

                <div className="mt-8 rounded-xl border border-gray-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Seu perfil</p>
                  <h2 className="mt-2 text-xl font-semibold text-gray-900">
                    {usuario ? NOMES_PERFIL[usuario.perfil] : 'Bem-vindo à plataforma'}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">
                    {usuario
                      ? MENSAGENS_PERFIL[usuario.perfil]
                      : 'Após entrar na sua conta, a Omnia identificará seu perfil e mostrará o ambiente correspondente.'}
                  </p>
                </div>
              </div>
              <p className="mt-8 text-xs leading-relaxed text-gray-500">
                Inclusão, colaboração e acessibilidade em cada etapa da aprendizagem.
              </p>
            </section>

            <section id="preferencias" className="min-w-0 p-4 sm:p-8 xl:p-12" aria-labelledby="titulo-personalizacao">
              <p className="text-sm font-semibold text-indigo-700">Seu conforto é importante</p>
              <h2 id="titulo-personalizacao" className="mt-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Personalize sua experiência</h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">Suas escolhas anteriores já estão selecionadas. Confirme ou altere as opções para continuar.</p>

              <div className="mt-8 space-y-8">
                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900">Tema visual</legend>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">Escolha uma aparência confortável para a leitura.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {OPCOES_TEMA.map((opcao) => (
                      <button
                        key={opcao.valor}
                        type="button"
                        aria-pressed={configuracoes.tema === opcao.valor}
                        onClick={() => atualizarConfiguracoes({ tema: opcao.valor })}
                        className={`min-h-[90px] rounded-xl border p-3 text-left motion-safe:transition-colors ${CLASSE_FOCO} ${configuracoes.tema === opcao.valor ? 'omnia-onboarding-selecionado border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600' : 'border-gray-200 bg-white hover:border-indigo-300'}`}
                      >
                        <span className={`block text-sm font-semibold ${configuracoes.tema === opcao.valor ? 'text-indigo-800' : 'text-gray-900'}`}>{opcao.titulo}</span>
                        <span className="mt-1 block text-xs leading-snug text-gray-600">{opcao.descricao}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900">Tamanho da fonte</legend>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">O tamanho escolhido vale para a plataforma inteira.</p>
                  <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {OPCOES_FONTE.map((opcao, indice) => (
                      <button
                        key={opcao.valor}
                        type="button"
                        aria-pressed={configuracoes.tamanhoFonte === opcao.valor}
                        onClick={() => atualizarConfiguracoes({ tamanhoFonte: opcao.valor })}
                        className={`flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-xl border p-2 motion-safe:transition-colors ${CLASSE_FOCO} ${configuracoes.tamanhoFonte === opcao.valor ? 'omnia-onboarding-selecionado border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600' : 'border-gray-200 bg-white hover:border-indigo-300'}`}
                      >
                        <span aria-hidden="true" className={`font-semibold text-gray-900 ${['text-sm', 'text-base', 'text-lg', 'text-xl'][indice]}`}>{opcao.amostra}</span>
                        <span className="text-center text-xs font-medium text-gray-700">{opcao.titulo}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900">Leitura em voz alta</legend>
                  <PreferenciasLeitura />
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900">Espaçamento de leitura</legend>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">Aumente a distância entre letras e linhas para facilitar a leitura.</p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {([
                      { valor: 'padrao', titulo: 'Padrão' },
                      { valor: 'confortavel', titulo: 'Confortável' },
                    ] as const).map((opcao) => (
                      <button
                        type="button"
                        key={opcao.valor}
                        aria-pressed={configuracoes.espacamento === opcao.valor}
                        onClick={() => atualizarConfiguracoes({ espacamento: opcao.valor })}
                        className={`min-h-11 rounded-xl border px-4 py-3 text-sm font-semibold motion-safe:transition-colors ${CLASSE_FOCO} ${configuracoes.espacamento === opcao.valor ? 'omnia-onboarding-selecionado border-indigo-600 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-600' : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-300'}`}
                      >
                        {opcao.titulo}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-white p-4">
                    <input
                      type="checkbox"
                      checked={configuracoes.reduzirAnimacoes}
                      onChange={(evento) => atualizarConfiguracoes({ reduzirAnimacoes: evento.target.checked })}
                      className={`mt-0.5 h-5 w-5 shrink-0 accent-indigo-600 ${CLASSE_FOCO}`}
                    />
                    <span>
                      <span className="block text-sm font-semibold text-gray-900">Reduzir animações</span>
                      <span className="mt-1 block text-xs leading-relaxed text-gray-600">Diminui movimentos e transições da interface.</span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="mt-8 border-t border-gray-200 pt-6">
                <p className="text-xs leading-relaxed text-gray-600" role="status">
                  {erroArmazenamento
                    ? 'As preferências foram aplicadas, mas este navegador não permitiu salvá-las.'
                    : 'Suas preferências são salvas automaticamente neste navegador.'}
                </p>
                <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button type="button" onClick={restaurarPadrao} className={`min-h-11 rounded-lg px-4 py-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 ${CLASSE_FOCO}`}>
                    Restaurar padrão
                  </button>
                  <button type="button" onClick={continuar} className={`inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 ${CLASSE_FOCO}`}>
                    {usuario ? 'Ir para meu espaço' : 'Ir para o login'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>
      <FooterSistema />
    </div>
  );
}
