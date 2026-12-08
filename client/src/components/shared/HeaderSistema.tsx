/*
 * Cabeçalho principal das páginas internas do Omnia.
 *
 * Exibe:
 * - identidade visual;
 * - navegação principal;
 * - acesso à Central de Notificações;
 * - contador de notificações não lidas;
 * - acesso ao perfil do usuário.
 *
 * O perfil atual vem da sessão autenticada, inclusive nas páginas compartilhadas.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  NavLink,
  useLocation,
} from "react-router-dom";

import {
  EVENTO_NOTIFICACOES_ATUALIZADAS,
  getQuantidadeNotificacoesNaoLidas,
} from "../../services/notificacaoService";


import {
  ConfiguracoesAcessibilidadeModal,
} from "./ConfiguracoesAcessibilidadeModal";

import { painelPorPerfil, useAuth, type Perfil } from "../../contexts/AuthContext";
import { assistenteUiHabilitada, ROTA_DO_ASSISTENTE } from "../../config/assistenteUi";

interface ItemNavegacao {
  rotulo: string;
  rota: string;
  // Casa só a rota exata (sem subrotas): usado em "Biblioteca" quando existe o item "Assistente de pesquisa" logo depois dela.
  exato?: boolean;
}

/*
 * Retorna as classes visuais dos itens da navegação.
 */
function getClassesNavegacao(
  isActive: boolean,
): string {
  const classesBase = [
    "inline-flex min-h-11 items-center",
    "border-b-2 px-2",
    "text-sm font-medium transition",
    "focus:outline-none focus:ring-2",
    "focus:ring-indigo-500 focus:ring-offset-2",
  ];

  const classesEstado =
    isActive
      ? "border-indigo-600 text-indigo-700"
      : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900";

  return [
    ...classesBase,
    classesEstado,
  ].join(" ");
}

/*
 * Retorna os itens de navegação conforme o perfil atual.
 *
 * Exibe apenas os destinos disponíveis ao perfil autenticado.
 */
function getItensNavegacao(
  perfil:
    Perfil,
): ItemNavegacao[] {
  if (perfil === 'admin') return [{ rotulo: 'Administração', rota: '/administracao' }];
  if (
    perfil ===
    "aluno"
  ) {
    return [
      {
        rotulo:
          "Painel",
        rota:
          "/aluno/painel",
      },

      {
        rotulo:
          "Recomendações",
        rota:
          "/recomendacoes",
      },
    ];
  }

  if (
    perfil ===
    "psicologo"
  ) {
    return [
      {
        rotulo:
          "Curadoria",
        rota:
          "/psicologo/curadoria",
      },

      {
        rotulo:
          "Histórico",
        rota:
          "/psicologo/historico",
      },
    ];
  }

  return [
    {
      rotulo:
        "Painel",
      rota:
        "/professor/painel",
    },

    {
      rotulo:
        "Atividades",
      rota:
        "/professor/atividades",
    },
    { rotulo: 'Turmas', rota: '/professor/turmas' },



    {
      rotulo:
        "Conversas",
      rota:
        "/conversas",
    },
  ];
}

export function HeaderSistema() {
  const location =
    useLocation();

  const [
    quantidadeNaoLidas,
    setQuantidadeNaoLidas,
  ] =
    useState(0);

  const [
    configuracoesAbertas,
    setConfiguracoesAbertas,
  ] = useState(false);

  // Identidade e navegação vêm exclusivamente da sessão autenticada.
  const { usuario, sair } = useAuth();
  const perfilAtual = usuario!.perfil;
  const [saindo, setSaindo] = useState(false);
  const [erroSaida, setErroSaida] = useState('');
  async function encerrarSessao() {
    setSaindo(true); setErroSaida('');
    try { await sair(); } catch { setErroSaida('Não foi possível sair. Tente novamente.'); }
    finally { setSaindo(false); }
  }


  /*
   * Define os itens de navegação exibidos
   * para o perfil atual.
   */
  const itensNavegacao =
    useMemo(
      () =>
        // Professor com o assistente ligado no cliente (VITE_ASSISTENTE_UI=true): "Assistente de pesquisa" depois de "Biblioteca". Desligado, o menu é o de sempre.
        getItensNavegacao(perfilAtual).concat(
          perfilAtual === 'professor' && assistenteUiHabilitada()
            ? [{ rotulo: 'Biblioteca', rota: '/biblioteca', exato: true }, { rotulo: 'Assistente de pesquisa', rota: ROTA_DO_ASSISTENTE }]
            : ['professor', 'aluno'].includes(perfilAtual)
              ? [{ rotulo: 'Biblioteca', rota: '/biblioteca' }]
              : [],
        ),
      [
        perfilAtual,
      ],
    );

  /*
   * Define para onde o logo deve direcionar.
   */
  const rotaPainel = painelPorPerfil[perfilAtual];

  /*
   * Busca a quantidade de notificações não lidas do perfil atual.
   */
  const carregarQuantidadeNaoLidas =
    useCallback(
      async () => {
        try {
          const quantidade =
            await getQuantidadeNotificacoesNaoLidas();

          setQuantidadeNaoLidas(
            quantidade,
          );
        } catch {
          setQuantidadeNaoLidas(
            0,
          );
        }
      },
      [],
    );

  useEffect(() => {
    void carregarQuantidadeNaoLidas();
  }, [
    carregarQuantidadeNaoLidas,
    location.pathname,
    location.search,
  ]);

  useEffect(() => {
    /*
     * Atualiza o contador quando alguma
     * notificação muda de estado.
     */
    function handleAtualizacaoNotificacoes() {
      void carregarQuantidadeNaoLidas();
    }

    window.addEventListener(
      EVENTO_NOTIFICACOES_ATUALIZADAS,
      handleAtualizacaoNotificacoes,
    );

    /*
     * Também acompanha alterações no localStorage
     * realizadas por outra aba do navegador.
     */
    function handleStorage(
      event:
        StorageEvent,
    ) {
      if (
        event.key ===
        "omnia:notificacoes"
      ) {
        void carregarQuantidadeNaoLidas();
      }
    }

    window.addEventListener(
      "storage",
      handleStorage,
    );

    return () => {
      window.removeEventListener(
        EVENTO_NOTIFICACOES_ATUALIZADAS,
        handleAtualizacaoNotificacoes,
      );

      window.removeEventListener(
        "storage",
        handleStorage,
      );
    };
  }, [
    carregarQuantidadeNaoLidas,
  ]);

  const iniciais = usuario!.nome.split(/\s+/).slice(0, 2).map(parte => parte[0]).join("").toUpperCase();
  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto flex min-h-20 max-w-7xl flex-wrap items-center justify-between gap-1 px-2 sm:gap-6 sm:px-4 sm:px-6 lg:px-8">
        {/* Logo volta para o painel correspondente ao perfil atual. */}
        <NavLink
          to={
            rotaPainel
          }
          className="flex shrink-0 items-center gap-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          <img
            src="/branding/monograma-omnia.png"
            alt=""
            className="h-10 w-10 object-contain"
          />

          <div className="sr-only sm:not-sr-only">
            <span className="block text-lg font-bold leading-tight text-gray-900">
              Omnia
            </span>{" "}

            <span className="block text-xs text-gray-500">
              Educação inclusiva
            </span>{" "}
            <span className="sr-only">— ir para o painel</span>
          </div>
        </NavLink>

        {/* Navegação principal muda conforme o perfil atual. */}
        <nav
          className="hidden flex-1 items-center justify-center gap-4 md:flex"
          aria-label="Navegação principal"
        >
          {itensNavegacao.map(
            (
              item,
            ) => (
              <NavLink
                key={
                  item.rota
                }
                to={
                  item.rota
                }
                end={item.exato}
                className={({
                  isActive,
                }) =>
                  getClassesNavegacao(
                    isActive,
                  )
                }
              >
                {
                  item.rotulo
                }
              </NavLink>
            ),
          )}
        </nav>

        <div className="flex max-w-full flex-wrap items-center gap-1 sm:gap-2">
          {/* Configurações globais de visualização e leitura do site. */}
          <button
            type="button"
            onClick={() => setConfiguracoesAbertas(true)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            aria-label="Abrir configurações de acessibilidade"
            title="Configurações"
          >
            <span className="text-xl" aria-hidden="true">⚙️</span>
          </button>

          {/* Botão abre a Central de Notificações do perfil atual. */}
          {<NavLink
            to="/notificacoes"
            className="relative flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            aria-label={
              quantidadeNaoLidas >
              0
                ? `Notificações: ${quantidadeNaoLidas} não lida${quantidadeNaoLidas !== 1 ? "s" : ""}`
                : "Notificações"
            }
          >
            <span
              className="text-xl"
              aria-hidden="true"
            >
              🔔
            </span>

            {quantidadeNaoLidas >
              0 && (
              <span className="absolute right-0 top-0 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
                {quantidadeNaoLidas >
                99
                  ? "99+"
                  : quantidadeNaoLidas}
              </span>
            )}
          </NavLink>}

          {/* Botão abre a área de perfil e conta existente no projeto. */}
          <NavLink
            to="/perfil"
            className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-gray-700 transition hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700"
              data-iniciais
            >
              {iniciais}
            </div>{" "}

            <span className="sr-only text-sm font-semibold lg:not-sr-only">
              {usuario!.nome}
            </span>{" "}
            <span className="sr-only">— abrir perfil e conta</span>
          </NavLink>
          <button type="button" onClick={() => void encerrarSessao()} disabled={saindo} className="min-h-11 rounded-lg px-3 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-60">{saindo ? 'Saindo…' : 'Sair'}</button>
          {erroSaida && <p role="alert" className="text-sm text-red-700">{erroSaida}</p>}
        </div>
      </div>

      {/* Navegação compacta exibida em telas menores. */}
      <nav
        className="overflow-x-auto border-t border-gray-100 px-4 md:hidden"
        aria-label="Navegação principal móvel"
      >
        <div className="flex flex-wrap gap-3">
          {itensNavegacao.map(
            (
              item,
            ) => (
              <NavLink
                key={
                  item.rota
                }
                to={
                  item.rota
                }
                end={item.exato}
                className={({
                  isActive,
                }) =>
                  getClassesNavegacao(
                    isActive,
                  )
                }
              >
                {
                  item.rotulo
                }
              </NavLink>
            ),
          )}
        </div>
      </nav>

      <ConfiguracoesAcessibilidadeModal
        aberto={configuracoesAbertas}
        onFechar={() => setConfiguracoesAbertas(false)}
      />
    </header>
  );
}
