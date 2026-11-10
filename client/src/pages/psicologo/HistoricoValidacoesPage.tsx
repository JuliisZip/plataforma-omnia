/*
 * Página responsável por apresentar o histórico das revisões realizadas pela curadoria.
 *
 * Permite pesquisar atividades, filtrar por decisão e consultar os pareceres registrados
 * em cada critério.
 *
 * O histórico também identifica em qual envio da atividade a revisão aconteceu:
 *
 * - Novo: primeira submissão da atividade;
 * - 1 reenvio: primeira correção enviada pelo professor;
 * - 2 reenvios: segunda correção enviada;
 * - e assim sucessivamente.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getHistoricoValidacoes,
} from "../../services/historicoValidacoesService";

import type {
  DecisaoValidacao,
  RegistroValidacaoCuradoria,
} from "../../types/curadoria.types";

type FiltroDecisao =
  | "todas"
  | DecisaoValidacao;

interface OpcaoFiltro {
  rotulo: string;
  valor: FiltroDecisao;
}

const OPCOES_FILTRO:
  OpcaoFiltro[] = [
    {
      rotulo: "Todas",
      valor: "todas",
    },

    {
      rotulo: "Aprovadas",
      valor: "aprovada",
    },

    {
      rotulo:
        "Ajustes Solicitados",
      valor:
        "ajustes_solicitados",
    },

    {
      rotulo: "Recusadas",
      valor: "recusada",
    },
  ];

export function HistoricoValidacoesPage() {
  useTituloPagina(
    "Histórico de Validações",
  );

  const navigate =
    useNavigate();

  const [
    registros,
    setRegistros,
  ] =
    useState<
      RegistroValidacaoCuradoria[]
    >([]);

  const [
    busca,
    setBusca,
  ] = useState("");

  const [
    filtroDecisao,
    setFiltroDecisao,
  ] =
    useState<FiltroDecisao>(
      "todas",
    );

  const [
    registroAbertoId,
    setRegistroAbertoId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);

  const [
    hasError,
    setHasError,
  ] = useState(false);

  /* Carrega o histórico de validações. */
  const carregarHistorico =
    useCallback(async () => {
      setIsLoading(true);
      setHasError(false);

      try {
        const resultado =
          await getHistoricoValidacoes();

        setRegistros(
          resultado,
        );
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    }, []);

  useEffect(() => {
    void carregarHistorico();
  }, [carregarHistorico]);

  /* Filtra o histórico pela busca e pela decisão selecionada. */
  const registrosFiltrados =
    useMemo(() => {
      const buscaNormalizada =
        busca
          .trim()
          .toLowerCase();

      return registros.filter(
        (registro) => {
          const correspondeBusca =
            !buscaNormalizada ||
            registro
              .tituloAtividade
              .toLowerCase()
              .includes(
                buscaNormalizada,
              );

          const correspondeDecisao =
            filtroDecisao ===
              "todas" ||
            registro.decisao ===
              filtroDecisao;

          return (
            correspondeBusca &&
            correspondeDecisao
          );
        },
      );
    }, [
      busca,
      filtroDecisao,
      registros,
    ]);

  /* Formata a data e hora da validação. */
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

  /* Retorna o rótulo da decisão registrada pela curadoria. */
  function getRotuloDecisao(
    decisao:
      DecisaoValidacao,
  ): string {
    if (
      decisao ===
      "aprovada"
    ) {
      return "Aprovada";
    }

    if (
      decisao ===
      "ajustes_solicitados"
    ) {
      return "Ajustes Solicitados";
    }

    return "Recusada";
  }

  /* Retorna as cores correspondentes à decisão da curadoria. */
  function getClasseDecisao(
    decisao:
      DecisaoValidacao,
  ): string {
    if (
      decisao ===
      "aprovada"
    ) {
      return "bg-emerald-100 text-emerald-700";
    }

    if (
      decisao ===
      "ajustes_solicitados"
    ) {
      return "bg-amber-100 text-amber-800";
    }

    return "bg-red-100 text-red-700";
  }

  /*
   * Converte a rodada interna da revisão para o contador visual de reenvios.
   *
   * Rodada 1 = atividade nova.
   * Rodada 2 = primeiro reenvio.
   * Rodada 3 = segundo reenvio.
   */
  function getRotuloReenvio(
    rodada: number,
  ): string {
    const quantidadeReenvios =
      Math.max(
        rodada - 1,
        0,
      );

    if (
      quantidadeReenvios ===
      0
    ) {
      return "Novo";
    }

    if (
      quantidadeReenvios ===
      1
    ) {
      return "1 reenvio";
    }

    return `${quantidadeReenvios} reenvios`;
  }

  /* Abre ou fecha os detalhes de uma revisão. */
  function alternarDetalhes(
    registroId: string,
  ) {
    setRegistroAbertoId(
      (idAtual) =>
        idAtual ===
        registroId
          ? null
          : registroId,
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-6xl">
        {/* Botão volta para a fila de curadoria. */}
        <button
          type="button"
          onClick={() => {
            navigate(
              "/psicologo/curadoria",
            );
          }}
          className="mb-6 min-h-11 text-sm font-semibold text-gray-600 hover:text-indigo-700"
        >
          ← Voltar para Fila de Curadoria
        </button>

        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Histórico de Validações
            </h1>

            <p className="mt-2 max-w-2xl text-gray-600">
              Consulte as decisões e os pareceres registrados em cada revisão da atividade.
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
            <p className="text-sm text-gray-500">
              Registros
            </p>

            <p className="mt-1 text-3xl font-bold text-gray-900">
              {isLoading
                ? "—"
                : registros.length}
            </p>
          </div>
        </header>

        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <label
                htmlFor="busca-historico"
                className="block text-sm font-semibold text-gray-800"
              >
                Buscar Atividade
              </label>

              {/* Campo busca atividades no histórico. */}
              <input
                id="busca-historico"
                type="search"
                value={busca}
                onChange={(
                  event,
                ) => {
                  setBusca(
                    event
                      .target
                      .value,
                  );
                }}
                placeholder="Digite o nome da atividade"
                className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4 py-2 text-gray-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-800">
                Filtrar por Decisão
              </p>

              <div className="mt-2 flex flex-wrap gap-2">
                {OPCOES_FILTRO.map(
                  (opcao) => {
                    const selecionado =
                      opcao.valor ===
                      filtroDecisao;

                    return (
                      /* Botão filtra o histórico pela decisão. */
                      <button
                        key={
                          opcao.valor
                        }
                        type="button"
                        onClick={() => {
                          setFiltroDecisao(
                            opcao.valor,
                          );
                        }}
                        aria-pressed={
                          selecionado
                        }
                        className={[
                          "min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition",
                          "focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2",

                          selecionado
                            ? "bg-indigo-600 text-white"
                            : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
                        ].join(
                          " ",
                        )}
                      >
                        {
                          opcao.rotulo
                        }
                      </button>
                    );
                  },
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="mt-6">
          {isLoading && (
            <div
              className="rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
              role="status"
            >
              Carregando histórico de validações...
            </div>
          )}

          {!isLoading &&
            hasError && (
              <div
                className="rounded-xl border border-red-200 bg-red-50 p-8 text-center"
                role="alert"
              >
                <h2 className="font-semibold text-red-800">
                  Não foi possível carregar o histórico
                </h2>

                <p className="mt-2 text-sm text-red-700">
                  Tente novamente em alguns instantes.
                </p>

                {/* Botão tenta carregar o histórico novamente. */}
                <button
                  type="button"
                  onClick={() => {
                    void carregarHistorico();
                  }}
                  className="mt-5 min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
                >
                  Tentar Novamente
                </button>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            registrosFiltrados.length ===
              0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <h2 className="text-lg font-semibold text-gray-900">
                  Nenhum registro encontrado
                </h2>

                <p className="mt-2 text-gray-600">
                  Ainda não existem validações correspondentes aos filtros selecionados.
                </p>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            registrosFiltrados.length >
              0 && (
              <div className="space-y-4">
                {registrosFiltrados.map(
                  (registro) => {
                    const aberto =
                      registroAbertoId ===
                      registro.id;

                    return (
                      <article
                        key={
                          registro.id
                        }
                        className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
                      >
                        <div className="p-5 sm:p-6">
                          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {/* Badge mostra a decisão da revisão. */}
                                <span
                                  className={[
                                    "inline-flex rounded-full px-3 py-1 text-xs font-semibold",

                                    getClasseDecisao(
                                      registro.decisao,
                                    ),
                                  ].join(
                                    " ",
                                  )}
                                >
                                  {getRotuloDecisao(
                                    registro.decisao,
                                  )}
                                </span>

                                {/* Badge mostra se era uma atividade nova ou um reenvio. */}
                                <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
                                  {getRotuloReenvio(
                                    registro.rodada,
                                  )}
                                </span>
                              </div>

                              <h2 className="mt-3 text-lg font-bold text-gray-900">
                                {
                                  registro.tituloAtividade
                                }
                              </h2>

                              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-600">
                                <span>
                                  <strong>
                                    Responsável:
                                  </strong>{" "}
                                  {
                                    registro.responsavelNome
                                  }
                                </span>

                                <span>
                                  <strong>
                                    Revisado em:
                                  </strong>{" "}
                                  {formatarDataHora(
                                    registro.validadoEm,
                                  )}
                                </span>
                              </div>
                            </div>

                            {/* Botão abre os detalhes da revisão. */}
                            <button
                              type="button"
                              onClick={() => {
                                alternarDetalhes(
                                  registro.id,
                                );
                              }}
                              aria-expanded={
                                aberto
                              }
                              className="min-h-11 shrink-0 rounded-lg border border-indigo-600 bg-white px-5 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
                            >
                              {aberto
                                ? "Ocultar Revisão"
                                : "Ver Revisão"}
                            </button>
                          </div>
                        </div>

                        {aberto && (
                          <div className="border-t border-gray-200 bg-gray-50 p-5 sm:p-6">
                            <h3 className="text-base font-bold text-gray-900">
                              Avaliação dos Critérios
                            </h3>

                            <div className="mt-4 space-y-4">
                              {registro.avaliacoesCriterios.map(
                                (
                                  avaliacao,
                                ) => (
                                  <section
                                    key={
                                      avaliacao.criterioId
                                    }
                                    className="rounded-xl border border-gray-200 bg-white p-5"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                      <h4 className="font-semibold text-gray-900">
                                        {
                                          avaliacao.titulo
                                        }
                                      </h4>

                                      <span
                                        className={[
                                          "rounded-full px-3 py-1 text-xs font-semibold",

                                          avaliacao.atendido
                                            ? "bg-emerald-100 text-emerald-700"
                                            : "bg-red-100 text-red-700",
                                        ].join(
                                          " ",
                                        )}
                                      >
                                        {avaliacao.atendido
                                          ? "Atendido"
                                          : "Não atendido"}
                                      </span>
                                    </div>

                                    <div className="mt-4">
                                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                        Parecer da Curadoria
                                      </p>

                                      <p className="mt-2 whitespace-pre-line leading-7 text-gray-700">
                                        {
                                          avaliacao.parecer
                                        }
                                      </p>
                                    </div>

                                    {avaliacao.respostaProfessor && (
                                      <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                                          Alteração informada pelo professor
                                        </p>

                                        <p className="mt-2 whitespace-pre-line leading-7 text-blue-900">
                                          {
                                            avaliacao.respostaProfessor
                                          }
                                        </p>
                                      </div>
                                    )}
                                  </section>
                                ),
                              )}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  },
                )}
              </div>
            )}
        </section>
      </section>
    </main>
  );
}