import { useEffect, useState } from 'react';
import { FooterSistema } from '../../components/shared/FooterSistema';
import { LogoOmnia } from '../../components/shared/LogoOmnia';

/**
 * Landing Page pública da plataforma Omnia.
 *
 * Mantém o visual das telas internas: cabeçalho branco, azul-índigo,
 * cards brancos com bordas suaves e o MESMO rodapé institucional.
 *
 * Não altera as rotas, a autenticação ou os arquivos do backend.
 */

// Acesso atual: somente login. Cadastro terá rota própria quando estiver implementado.
const ROTA_ACESSO = '/login';

const LINKS_NAVEGACAO = [
  { rotulo: 'Início', destino: '#inicio' },
  { rotulo: 'Sobre', destino: '#sobre' },
  { rotulo: 'Recursos', destino: '#recursos' },
  { rotulo: 'Como participar', destino: '#participar' },
];

type TipoIcone =
  | 'colaboracao'
  | 'acessibilidade'
  | 'inclusao'
  | 'acompanhamento'
  | 'recursos'
  | 'seguranca'
  | 'curadoria';

type Destaque = {
  titulo: string;
  descricao: string;
  icone: TipoIcone;
};

const PILARES: Destaque[] = [
  {
    titulo: 'Colaboração',
    descricao: 'Professores, psicólogos e alunos conectados em um ambiente que favorece o trabalho conjunto.',
    icone: 'colaboracao',
  },
  {
    titulo: 'Acessibilidade',
    descricao: 'Recursos e atividades pensados para diferentes necessidades e formas de aprender.',
    icone: 'acessibilidade',
  },
  {
    titulo: 'Inclusão',
    descricao: 'Propostas pedagógicas adaptadas para promover a participação e a autonomia dos estudantes.',
    icone: 'inclusao',
  },
];

const RECURSOS: Destaque[] = [
  {
    titulo: 'Acompanhamento',
    descricao: 'Organização de atividades e acompanhamento do progresso de aprendizagem.',
    icone: 'acompanhamento',
  },
  {
    titulo: 'Recursos adaptados',
    descricao: 'Um banco de atividades para apoiar diferentes perfis de aprendizagem.',
    icone: 'recursos',
  },
  {
    titulo: 'Acesso por perfil',
    descricao: 'Ambientes e funcionalidades organizados para cada tipo de usuário.',
    icone: 'seguranca',
  },
  {
    titulo: 'Curadoria especializada',
    descricao: 'Avaliação de propostas pedagógicas por profissionais responsáveis pela curadoria.',
    icone: 'curadoria',
  },
];

// As mesmas classes de foco e de botão usadas nas áreas internas.
const CLASSES_FOCO =
  'focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2';
const CLASSES_BOTAO_PRIMARIO =
  `inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 ${CLASSES_FOCO}`;
const CLASSES_BOTAO_SECUNDARIO =
  `inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-700 transition hover:border-indigo-300 hover:bg-indigo-50 ${CLASSES_FOCO}`;
const CLASSES_CONTAINER = 'omnia-container-amplo mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';

function IconeDestaque({ tipo }: { tipo: TipoIcone }) {
  const propriedades = {
    width: 24,
    height: 24,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    focusable: false as const,
  };

  switch (tipo) {
    case 'colaboracao':
      return <svg {...propriedades}><circle cx="8" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M2.5 20v-2.5a5.5 5.5 0 0 1 11 0V20M14 15a4.5 4.5 0 0 1 7.5 3.5V20" /></svg>;
    case 'acessibilidade':
      return <svg {...propriedades}><path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14" /></svg>;
    case 'inclusao':
      return <svg {...propriedades}><path d="M20.5 8.5c0 5.6-8.5 10.7-8.5 10.7S3.5 14.1 3.5 8.5A4.7 4.7 0 0 1 12 5.6a4.7 4.7 0 0 1 8.5 2.9Z" /></svg>;
    case 'acompanhamento':
      return <svg {...propriedades}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M7 14l3-3 3 2 4-5" /></svg>;
    case 'recursos':
      return <svg {...propriedades}><path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14" /></svg>;
    case 'seguranca':
      return <svg {...propriedades}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Z" /><path d="m9 12 2 2 4-4" /></svg>;
    case 'curadoria':
      return <svg {...propriedades}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V4ZM9 12h6M9 16h4" /></svg>;
  }
}

function CartaoDestaque({ destaque }: { destaque: Destaque }) {
  return (
    <li className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
        <IconeDestaque tipo={destaque.icone} />
      </span>
      <h3 className="text-lg font-semibold text-gray-900">{destaque.titulo}</h3>
      <p className="mt-2 text-sm leading-6 text-gray-600">{destaque.descricao}</p>
    </li>
  );
}

export function LandingPage() {
  const [menuAberto, setMenuAberto] = useState(false);
  const [secaoAtiva, setSecaoAtiva] = useState('#inicio');

  useEffect(() => {
    const tituloAnterior = document.title;
    document.title = 'Omnia — Educação acessível, inclusão real';
    return () => { document.title = tituloAnterior; };
  }, []);

  // Atualiza o destaque do menu conforme a posição real da página.
  // Funciona ao clicar nos links, rolar com o mouse ou voltar pelo navegador.
  useEffect(() => {
    const atualizarSecaoAtiva = () => {
      // O cabeçalho é fixo no topo; consideramos uma margem abaixo dele.
      const limiteVisivel = window.scrollY + 140;
      let destinoAtivo = '#inicio';

      for (const link of LINKS_NAVEGACAO) {
        const secao = document.getElementById(link.destino.slice(1));
        if (!secao) continue;
        const inicioSecao = secao.getBoundingClientRect().top + window.scrollY;
        if (inicioSecao <= limiteVisivel) destinoAtivo = link.destino;
      }

      // A última seção pode terminar antes do rodapé e não alcançar o topo.
      const chegouAoFinal = window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8;
      if (chegouAoFinal) destinoAtivo = '#participar';

      setSecaoAtiva(destinoAtivo);
    };

    window.addEventListener('scroll', atualizarSecaoAtiva, { passive: true });
    window.addEventListener('resize', atualizarSecaoAtiva);
    atualizarSecaoAtiva();

    return () => {
      window.removeEventListener('scroll', atualizarSecaoAtiva);
      window.removeEventListener('resize', atualizarSecaoAtiva);
    };
  }, []);

  useEffect(() => {
    if (!menuAberto) return;
    const fecharAoPressionarEsc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setMenuAberto(false);
    };
    window.addEventListener('keydown', fecharAoPressionarEsc);
    return () => window.removeEventListener('keydown', fecharAoPressionarEsc);
  }, [menuAberto]);

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
      <a
        href="#conteudo"
        className={`sr-only rounded-lg bg-indigo-700 px-4 py-2 text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 ${CLASSES_FOCO}`}
      >
        Pular para o conteúdo
      </a>

      {/* Cabeçalho público: replica a aparência, sem usar a autenticação do HeaderSistema. */}
      <header className="omnia-header-publico sticky top-0 z-40 border-b border-gray-200 bg-white shadow-sm">
        <div className={`${CLASSES_CONTAINER} flex min-h-20 items-center justify-between gap-2 sm:gap-4`}>
          <a
            href="#inicio"
            onClick={() => setSecaoAtiva('#inicio')}
            aria-label="Omnia — voltar ao início"
            className={`flex min-w-0 items-center gap-3 rounded-lg ${CLASSES_FOCO}`}
          >
            <LogoOmnia compacta className="h-10 w-10 shrink-0 object-contain" />
            <span className="flex min-w-0 flex-col">
              <span className="text-lg font-bold leading-tight text-gray-900">Omnia</span>
              <span className="text-xs text-gray-500">Educação inclusiva</span>
            </span>
          </a>

          <nav className="hidden flex-1 items-center justify-center lg:flex" aria-label="Navegação principal">
            <div className="inline-flex items-center gap-1">
              {LINKS_NAVEGACAO.map((link) => {
                const ativa = secaoAtiva === link.destino;
                return (
                  <a
                    key={link.destino}
                    href={link.destino}
                    aria-current={ativa ? 'location' : undefined}
                    onClick={() => setSecaoAtiva(link.destino)}
                    className={`relative inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors duration-200 ${CLASSES_FOCO} ${
                      ativa
                        ? 'text-indigo-700 after:absolute after:bottom-1 after:left-4 after:right-4 after:h-0.5 after:rounded-full after:bg-indigo-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {link.rotulo}
                  </a>
                );
              })}
            </div>
          </nav>

          <div className="hidden shrink-0 items-center lg:flex">
            <a href={ROTA_ACESSO} className={CLASSES_BOTAO_PRIMARIO}>
              Entrar
            </a>
          </div>

          <button
            type="button"
            aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'}
            aria-controls="menu-publico-movel"
            aria-expanded={menuAberto}
            onClick={() => setMenuAberto((aberto) => !aberto)}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 lg:hidden ${CLASSES_FOCO}`}
          >
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {menuAberto ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>

        <nav
          id="menu-publico-movel"
          aria-label="Navegação móvel"
          className={`${menuAberto ? 'block' : 'hidden'} border-t border-gray-100 bg-white lg:hidden`}
        >
          <div className={`${CLASSES_CONTAINER} flex flex-col gap-1 py-3`}>
            {LINKS_NAVEGACAO.map((link) => {
              const ativa = secaoAtiva === link.destino;
              return (
                <a
                  key={link.destino}
                  href={link.destino}
                  aria-current={ativa ? 'location' : undefined}
                  onClick={() => {
                    setSecaoAtiva(link.destino);
                    setMenuAberto(false);
                  }}
                  className={`flex min-h-11 items-center rounded-lg border-l-2 px-3 text-sm font-medium transition-colors ${CLASSES_FOCO} ${
                    ativa
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-transparent text-gray-700 hover:bg-gray-50 hover:text-indigo-700'
                  }`}
                >
                  {link.rotulo}
                </a>
              );
            })}
            <div className="mt-2 border-t border-gray-100 pt-3">
              <a href={ROTA_ACESSO} className={`${CLASSES_BOTAO_PRIMARIO} w-full`} onClick={() => setMenuAberto(false)}>Entrar</a>
            </div>
          </div>
        </nav>
      </header>

      <main id="conteudo" className="flex-1">
        <section id="inicio" aria-labelledby="titulo-principal" className="scroll-mt-24 border-b border-gray-100 bg-white">
          <div className={`${CLASSES_CONTAINER} py-16 text-center sm:py-20 lg:py-24`}>
            <span className="inline-flex max-w-full items-center rounded-full border border-indigo-200 bg-indigo-50 px-4 py-2 text-center text-xs font-semibold text-indigo-700 sm:text-sm">
              Plataforma colaborativa para aprendizagem e inclusão
            </span>
            <h1 id="titulo-principal" className="mx-auto mt-6 max-w-4xl text-4xl font-bold leading-tight tracking-tight text-gray-900 sm:text-5xl">
              Educação acessível, <span className="text-indigo-700">inclusão real</span>, futuros possíveis.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-gray-600 sm:text-lg">
              A Omnia conecta professores, psicólogos e alunos para construir experiências de aprendizagem mais acessíveis, colaborativas e acolhedoras.
            </p>
            <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <a href={ROTA_ACESSO} className={CLASSES_BOTAO_PRIMARIO}>Acessar plataforma</a>
              <a href="#sobre" onClick={() => setSecaoAtiva('#sobre')} className={CLASSES_BOTAO_SECUNDARIO}>Conheça a Omnia</a>
            </div>
          </div>
        </section>

        <section id="sobre" aria-labelledby="titulo-pilares" className="scroll-mt-24 bg-gray-50 py-14 sm:py-20">
          <div className={CLASSES_CONTAINER}>
            <div className="mx-auto mb-9 max-w-2xl text-center">
              <h2 id="titulo-pilares" className="text-2xl font-bold text-gray-900 sm:text-3xl">Soluções que transformam a aprendizagem</h2>
              <p className="mt-3 text-base text-gray-600">Conheça os pilares que tornam a Omnia um espaço para todos.</p>
            </div>
            <ul className="grid gap-5 md:grid-cols-3">
              {PILARES.map((destaque) => <CartaoDestaque key={destaque.titulo} destaque={destaque} />)}
            </ul>
          </div>
        </section>

        <section id="recursos" aria-labelledby="titulo-recursos" className="scroll-mt-24 border-y border-gray-100 bg-white py-14 sm:py-20">
          <div className={CLASSES_CONTAINER}>
            <div className="mx-auto mb-9 max-w-2xl text-center">
              <h2 id="titulo-recursos" className="text-2xl font-bold text-gray-900 sm:text-3xl">Tudo o que você precisa em um só lugar</h2>
              <p className="mt-3 text-base text-gray-600">Recursos para apoiar o trabalho pedagógico de maneira organizada.</p>
            </div>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {RECURSOS.map((destaque) => <CartaoDestaque key={destaque.titulo} destaque={destaque} />)}
            </ul>
          </div>
        </section>

        <section id="participar" aria-labelledby="titulo-convite" className="scroll-mt-24 bg-gray-50 py-16 text-center sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 id="titulo-convite" className="text-2xl font-bold text-gray-900 sm:text-3xl">Vamos construir um futuro mais inclusivo juntos?</h2>
            <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-gray-600">
              Conheça a plataforma e descubra como a colaboração pode transformar experiências de aprendizagem.
            </p>
            <a href={ROTA_ACESSO} className={`${CLASSES_BOTAO_PRIMARIO} mt-7`}>
              Acessar plataforma
            </a>
            <a href="/onboarding" className={`${CLASSES_BOTAO_SECUNDARIO} mt-3 sm:ml-3`}>Conhecer a personalização</a>
          </div>
        </section>
      </main>

      {/* Reutiliza exatamente o componente de rodapé das telas internas. */}
      <FooterSistema />
    </div>
  );
}
