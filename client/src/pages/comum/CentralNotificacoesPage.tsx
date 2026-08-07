/*
 * Página responsável pela Central de Notificações do Omnia.
 *
 * Exibe as notificações destinadas ao perfil atual, permitindo:
 * - visualizar notificações recebidas;
 * - identificar notificações ainda não lidas;
 * - filtrar somente as notificações não lidas;
 * - marcar uma notificação como lida;
 * - marcar todas as notificações como lidas;
 * - acessar diretamente a atividade relacionada ao aviso.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getNotificacoes,
  marcarNotificacaoComoLida,
  marcarTodasNotificacoesComoLidas,
} from "../../services/notificacaoService";

import type {
  Notificacao,
  PerfilDestinoNotificacao,
} from "../../types/notificacao.types";

type FiltroNotificacao =
  | "todas"
  | "nao_lidas";

export function CentralNotificacoesPage() {
  useTituloPagina(
    "Central de Notificações",
  );

  const navigate =
    useNavigate();

  const [
    searchParams,
  ] = useSearchParams();

  const [
    notificacoes,
    setNotificacoes,
  ] =
    useState<Notificacao[]>(
      [],
    );

  const [
    filtro,
    setFiltro,
  ] =
    useState<FiltroNotificacao>(
      "todas",
    );

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);

  const [
    hasError,
    setHasError,
  ] = useState(false);

  const [
    isUpdating,
    setIsUpdating,
  ] = useState(false);

  /*
   * Identifica o perfil que deve receber as notificações.
   * Enquanto o sistema ainda não possui autenticação completa,
   * o perfil é enviado pela URL.
   */
  const perfilAtual =
    useMemo<PerfilDestinoNotificacao>(
      () => {
        const perfil =
          searchParams.get(
            "perfil",
          );

        if (
          perfil ===
            "psicologo" ||
          perfil ===
            "aluno" ||
          perfil ===
            "professor"
        ) {
          return perfil;
        }

        return "professor";
      },
      [searchParams],
    );

  /* Carrega as notificações do perfil atual. */
  const carregarNotificacoes =
    useCallback(async () => {
      setIsLoading(true);
      setHasError(false);

      try {
        const resultado =
          await getNotificacoes(
            perfilAtual,
          );

        setNotificacoes(
          resultado,
        );
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    }, [perfilAtual]);

  useEffect(() => {
    void carregarNotificacoes();
  }, [
    carregarNotificacoes,
  ]);

  /* Filtra as notificações conforme a opção selecionada. */
  const notificacoesFiltradas =
    useMemo(() => {
      if (
        filtro ===
        "nao_lidas"
      ) {
        return notificacoes.filter(
          (notificacao) =>
            !notificacao.lida,
        );
      }

      return notificacoes;
    }, [
      filtro,
      notificacoes,
    ]);

  /* Conta as notificações ainda não lidas. */
  const quantidadeNaoLidas =
    useMemo(
      () =>
        notificacoes.filter(
          (notificacao) =>
            !notificacao.lida,
        ).length,
      [notificacoes],
    );

  /* Retorna o nome visual do perfil atual. */
  function getRotuloPerfil():
    string {
    if (
      perfilAtual ===
      "psicologo"
    ) {
      return "Curadoria";
    }

    if (
      perfilAtual ===
      "aluno"
    ) {
      return "Aluno";
    }

    return "Professor";
  }

  /* Formata a data e a hora da notificação. */
  function formatarDataHora(
    dataIso: string,
  ): string {
    return new Intl.DateTimeFormat(
      "pt-BR",
      {
        dateStyle:
          "short",

        timeStyle:
          "short",
      },
    ).format(
      new Date(dataIso),
    );
  }

  /* Retorna a rota relacionada ao tipo da notificação. */
  function getRotaNotificacao(
    notificacao:
      Notificacao,
  ): string | null {
    if (
      !notificacao.atividadeId
    ) {
      return null;
    }

    if (
      notificacao.tipo ===
      "atividade_reenviada"
    ) {
      return `/psicologo/curadoria/${notificacao.atividadeId}`;
    }

    if (
      notificacao.tipo ===
        "ajustes_solicitados" ||
      notificacao.tipo ===
        "atividade_aprovada" ||
      notificacao.tipo ===
        "atividade_recusada"
    ) {
      return `/professor/atividades/${notificacao.atividadeId}`;
    }

    return null;
  }

  /* Retorna o texto do botão relacionado à notificação. */
  function getTextoAcao(
    notificacao:
      Notificacao,
  ): string {
    if (
      notificacao.tipo ===
      "atividade_reenviada"
    ) {
      return "Revisar Atividade";
    }

    if (
      notificacao.tipo ===
      "ajustes_solicitados"
    ) {
      return "Ver Ajustes";
    }

    return "Ver Atividade";
  }

  /* Marca a notificação como lida sem abrir a atividade. */
  async function handleMarcarComoLida(
    notificacaoId: string,
  ) {
    try {
      setIsUpdating(true);

      await marcarNotificacaoComoLida(
        notificacaoId,
      );

      setNotificacoes(
        (notificacoesAtuais) =>
          notificacoesAtuais.map(
            (notificacao) =>
              notificacao.id ===
              notificacaoId
                ? {
                    ...notificacao,
                    lida: true,
                  }
                : notificacao,
          ),
      );
    } finally {
      setIsUpdating(false);
    }
  }

  /* Marca todas as notificações do perfil como lidas. */
  async function handleMarcarTodasComoLidas() {
    if (
      quantidadeNaoLidas === 0
    ) {
      return;
    }

    try {
      setIsUpdating(true);

      await marcarTodasNotificacoesComoLidas(
        perfilAtual,
      );

      setNotificacoes(
        (notificacoesAtuais) =>
          notificacoesAtuais.map(
            (notificacao) => ({
              ...notificacao,
              lida: true,
            }),
          ),
      );
    } finally {
      setIsUpdating(false);
    }
  }

  /* Marca a notificação como lida e abre a atividade relacionada. */
  async function handleAbrirNotificacao(
    notificacao:
      Notificacao,
  ) {
    const rota =
      getRotaNotificacao(
        notificacao,
      );

    if (!rota) {
      return;
    }

    if (!notificacao.lida) {
      await marcarNotificacaoComoLida(
        notificacao.id,
      );
    }

    navigate(rota);
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-5xl">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Central de Notificações
            </h1>

            <p className="mt-2 text-gray-600">
              Acompanhe atualizações importantes sobre as atividades e revisões.
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Perfil atual:{" "}
              <strong className="text-gray-700">
                {getRotuloPerfil()}
              </strong>
            </p>
          </div>

          <div className="flex gap-3">
            <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
              <p className="text-sm text-gray-500">
                Não lidas
              </p>

              <p className="mt-1 text-3xl font-bold text-gray-900">
                {isLoading
                  ? "—"
                  : quantidadeNaoLidas}
              </p>
            </div>
          </div>
        </header>

        <section className="mt-8 flex flex-col justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2">
            {/* Botão mostra todas as notificações. */}
            <button
              type="button"
              onClick={() => {
                setFiltro(
                  "todas",
                );
              }}
              aria-pressed={
                filtro ===
                "todas"
              }
              className={[
                "min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition",

                filtro ===
                "todas"
                  ? "bg-indigo-600 text-white"
                  : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
              ].join(" ")}
            >
              Todas
            </button>

            {/* Botão mostra somente notificações não lidas. */}
            <button
              type="button"
              onClick={() => {
                setFiltro(
                  "nao_lidas",
                );
              }}
              aria-pressed={
                filtro ===
                "nao_lidas"
              }
              className={[
                "min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition",

                filtro ===
                "nao_lidas"
                  ? "bg-indigo-600 text-white"
                  : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
              ].join(" ")}
            >
              Não Lidas
            </button>
          </div>

          {/* Botão marca todas as notificações como lidas. */}
          <button
            type="button"
            onClick={() => {
              void handleMarcarTodasComoLidas();
            }}
            disabled={
              quantidadeNaoLidas ===
                0 ||
              isUpdating
            }
            className="min-h-10 rounded-lg border border-indigo-600 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:border-gray-300 disabled:text-gray-400 disabled:hover:bg-white"
          >
            Marcar Todas como Lidas
          </button>
        </section>

        <section className="mt-6">
          {isLoading && (
            <div
              className="rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
              role="status"
            >
              Carregando notificações...
            </div>
          )}

          {!isLoading &&
            hasError && (
              <div
                className="rounded-xl border border-red-200 bg-red-50 p-8 text-center"
                role="alert"
              >
                <h2 className="font-semibold text-red-800">
                  Não foi possível carregar as notificações
                </h2>

                <p className="mt-2 text-sm text-red-700">
                  Tente novamente em alguns instantes.
                </p>

                {/* Botão tenta carregar as notificações novamente. */}
                <button
                  type="button"
                  onClick={() => {
                    void carregarNotificacoes();
                  }}
                  className="mt-5 min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
                >
                  Tentar Novamente
                </button>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            notificacoesFiltradas.length ===
              0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <div
                  className="text-4xl"
                  aria-hidden="true"
                >
                  🔔
                </div>

                <h2 className="mt-4 text-lg font-semibold text-gray-900">
                  Nenhuma notificação encontrada
                </h2>

                <p className="mt-2 text-gray-600">
                  {filtro ===
                  "nao_lidas"
                    ? "Você não possui notificações não lidas."
                    : "Novas atualizações aparecerão aqui."}
                </p>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            notificacoesFiltradas.length >
              0 && (
              <div className="space-y-4">
                {notificacoesFiltradas.map(
                  (notificacao) => (
                    <article
                      key={
                        notificacao.id
                      }
                      className={[
                        "rounded-xl border p-5 shadow-sm transition",

                        notificacao.lida
                          ? "border-gray-200 bg-white"
                          : "border-indigo-200 bg-indigo-50/40",
                      ].join(
                        " ",
                      )}
                    >
                      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">,
                          <div
                            className={[
                              "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg",

                              notificacao.lida
                                ? "bg-gray-100"
                                : "bg-indigo-100",
                            ].join(
                              " ",
                            )}
                            aria-hidden="true"
                          >
                            🔔
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-3">
                              <h2 className="font-bold text-gray-900">
                                {
                                  notificacao.titulo
                                }
                              </h2>

                              {/* Badge identifica uma notificação que ainda não foi lida. */}
                              {!notificacao.lida && (
                                <span className="inline-flex min-h-7 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">
                                  Nova
                                </span>
                              )}

                            <p className="mt-2 leading-6 text-gray-700">
                              {
                                notificacao.mensagem
                              }
                            </p>

                            <p className="mt-3 text-xs text-gray-500">
                              {formatarDataHora(
                                notificacao.criadaEm,
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap gap-2">
                          {!notificacao.lida && (
                            /* Botão marca somente esta notificação como lida. */
                            <button
                              type="button"
                              onClick={() => {
                                void handleMarcarComoLida(
                                  notificacao.id,
                                );
                              }}
                              disabled={
                                isUpdating
                              }
                              className="min-h-10 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Marcar como Lida
                            </button>
                          )}

                          {getRotaNotificacao(
                            notificacao,
                          ) && (
                            /* Botão abre a atividade relacionada à notificação. */
                            <button
                              type="button"
                              onClick={() => {
                                void handleAbrirNotificacao(
                                  notificacao,
                                );
                              }}
                              className="min-h-10 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                            >
                              {getTextoAcao(
                                notificacao,
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ),
                )}
              </div>
            )}
        </section>
      </section>
    </main>
  );
}