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
 * O perfil atual é identificado pela área acessada ou pelo parâmetro
 * da Central de Notificações enquanto a autenticação completa
 * ainda não está disponível.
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

import type {
  PerfilDestinoNotificacao,
} from "../../types/notificacao.types";

import {
  ConfiguracoesAcessibilidadeModal,
} from "./ConfiguracoesAcessibilidadeModal";

interface ItemNavegacao {
  rotulo: string;
  rota: string;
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
 * Enquanto a autenticação completa não existe,
 * mantemos as rotas já utilizadas pelo protótipo.
 */
function getItensNavegacao(
  perfil:
    PerfilDestinoNotificacao,
): ItemNavegacao[] {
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

    {
      rotulo:
        "Curadoria",
      rota:
        "/psicologo/curadoria",
    },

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

  /*
   * Identifica o perfil atual.
   *
   * Nas páginas específicas, utiliza o início da rota.
   * Na Central de Notificações, utiliza o parâmetro ?perfil=.
   */
  const perfilAtual =
    useMemo<
      PerfilDestinoNotificacao
    >(() => {
      if (
        location.pathname.startsWith(
          "/psicologo",
        )
      ) {
        return "psicologo";
      }

      if (
        location.pathname.startsWith(
          "/aluno",
        )
      ) {
        return "aluno";
      }

      if (
        location.pathname.startsWith(
          "/professor",
        )
      ) {
        return "professor";
      }

      /*
       * A Central de Notificações é uma rota compartilhada.
       * Por isso, utiliza o perfil enviado pela query string.
       */
      if (
        location.pathname ===
        "/notificacoes"
      ) {
        const parametros =
          new URLSearchParams(
            location.search,
          );

        const perfil =
          parametros.get(
            "perfil",
          );

        if (
          perfil ===
            "psicologo" ||
          perfil ===
            "professor" ||
          perfil ===
            "aluno"
        ) {
          return perfil;
        }
      }

      /*
       * Enquanto não existe autenticação completa,
       * o professor permanece como perfil padrão.
       */
      return "professor";
    }, [
      location.pathname,
      location.search,
    ]);

  /*
   * Define os itens de navegação exibidos
   * para o perfil atual.
   */
  const itensNavegacao =
    useMemo(
      () =>
        getItensNavegacao(
          perfilAtual,
        ),
      [
        perfilAtual,
      ],
    );

  /*
   * Define para onde o logo deve direcionar.
   */
  const rotaPainel =
    perfilAtual ===
    "aluno"
      ? "/aluno/painel"
      : perfilAtual ===
          "professor"
        ? "/professor/painel"
        : "/psicologo/curadoria";

  /*
   * Busca a quantidade de notificações não lidas do perfil atual.
   */
  const carregarQuantidadeNaoLidas =
    useCallback(
      async () => {
        try {
          const quantidade =
            await getQuantidadeNotificacoesNaoLidas(
              perfilAtual,
            );

          setQuantidadeNaoLidas(
            quantidade,
          );
        } catch {
          setQuantidadeNaoLidas(
            0,
          );
        }
      },
      [
        perfilAtual,
      ],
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

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Logo volta para o painel correspondente ao perfil atual. */}
        <NavLink
          to={
            rotaPainel
          }
          className="flex shrink-0 items-center gap-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          aria-label="Ir para o painel do Omnia"
        >
          <img
            src="/branding/monograma-omnia.png"
            alt=""
            className="h-10 w-10 object-contain"
          />

          <div className="hidden sm:block">
            <span className="block text-lg font-bold leading-tight text-gray-900">
              Omnia
            </span>

            <span className="block text-xs text-gray-500">
              Educação inclusiva
            </span>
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

        <div className="flex shrink-0 items-center gap-2">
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
          <NavLink
            to={`/notificacoes?perfil=${perfilAtual}`}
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
          </NavLink>

          {/* Botão abre a área de perfil e conta existente no projeto. */}
          <NavLink
            to="/perfil"
            className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-gray-700 transition hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            aria-label="Abrir perfil e conta"
          >
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700"
              aria-hidden="true"
            >
              AM
            </div>

            <span className="hidden text-sm font-semibold lg:block">
              Ana Martins
            </span>
          </NavLink>
        </div>
      </div>

      {/* Navegação compacta exibida em telas menores. */}
      <nav
        className="overflow-x-auto border-t border-gray-100 px-4 md:hidden"
        aria-label="Navegação principal móvel"
      >
        <div className="flex min-w-max gap-3">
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