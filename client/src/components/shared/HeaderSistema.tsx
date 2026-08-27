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

interface ItemNavegacao {
  rotulo: string;
  rota: string;
}

const ITENS_NAVEGACAO:
  ItemNavegacao[] = [
    {
      rotulo: "Painel",
      rota: "/painel",
    },

    {
      rotulo: "Atividades",
      rota:
        "/professor/atividades",
    },

    {
      rotulo: "Curadoria",
      rota:
        "/psicologo/curadoria",
    },

    {
      rotulo: "Conversas",
      rota: "/conversas",
    },
  ];

/* Retorna as classes visuais dos itens da navegação. */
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

export function HeaderSistema() {
  const location =
    useLocation();

  const [
    quantidadeNaoLidas,
    setQuantidadeNaoLidas,
  ] =
    useState(0);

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

  /* Busca a quantidade de notificações não lidas do perfil atual. */
  const carregarQuantidadeNaoLidas =
    useCallback(async () => {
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
    }, [
      perfilAtual,
    ]);

  useEffect(() => {
    void carregarQuantidadeNaoLidas();
  }, [
    carregarQuantidadeNaoLidas,
    location.pathname,
    location.search,
  ]);

  useEffect(() => {
    /* Atualiza o contador quando alguma notificação muda de estado. */
    function handleAtualizacaoNotificacoes() {
      void carregarQuantidadeNaoLidas();
    }

    window.addEventListener(
      EVENTO_NOTIFICACOES_ATUALIZADAS,
      handleAtualizacaoNotificacoes,
    );

    /*
     * Também acompanha alterações no localStorage realizadas
     * por outra aba do navegador.
     */
    function handleStorage(
      event: StorageEvent,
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
        {/* Logo volta para o painel principal. */}
        <NavLink
          to="/painel"
          className="flex shrink-0 items-center gap-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          aria-label="Ir para o painel do Omnia"
        >
          <img
            src="/branding/monograma-omnia.png"
            alt=""
            className="h-11 w-11 object-contain"
          />

          <span className="text-2xl font-bold text-gray-900">
            Omnia
          </span>
        </NavLink>

        {/* Navegação principal para telas maiores. */}
        <nav
          className="hidden items-center gap-5 lg:flex"
          aria-label="Navegação principal"
        >
          {ITENS_NAVEGACAO.map(
            (item) => (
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

        <div className="flex items-center gap-3">
          {/* Botão abre a Central de Notificações do perfil atual. */}
          <NavLink
            to={`/notificacoes?perfil=${perfilAtual}`}
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-xl text-gray-600 transition hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            aria-label={
              quantidadeNaoLidas >
              0
                ? `Abrir notificações. ${quantidadeNaoLidas} não lida${quantidadeNaoLidas === 1 ? "" : "s"}.`
                : "Abrir notificações"
            }
          >
            <span
              aria-hidden="true"
            >
              🔔
            </span>

            {/* Badge mostra a quantidade de notificações ainda não lidas. */}
            {quantidadeNaoLidas >
              0 && (
              <span
                className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white"
                aria-hidden="true"
              >
                {quantidadeNaoLidas >
                9
                  ? "9+"
                  : quantidadeNaoLidas}
              </span>
            )}
          </NavLink>

          {/* Botão abre o perfil e a conta do usuário. */}
          <NavLink
            to="/perfil"
            className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-1 transition hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            aria-label="Abrir perfil e conta"
          >
            <span
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white"
              aria-hidden="true"
            >
              AM
            </span>

            <span className="hidden text-left sm:block">
              <span className="block text-sm font-semibold text-gray-900">
                Ana Martins
              </span>

              <span className="block text-xs text-gray-500">
                Professora
              </span>
            </span>
          </NavLink>
        </div>
      </div>

      {/* Navegação principal para dispositivos móveis. */}
      <nav
        className="flex overflow-x-auto border-t border-gray-100 px-4 lg:hidden"
        aria-label="Navegação principal para dispositivos móveis"
      >
        {ITENS_NAVEGACAO.map(
          (item) => (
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
    </header>
  );
}