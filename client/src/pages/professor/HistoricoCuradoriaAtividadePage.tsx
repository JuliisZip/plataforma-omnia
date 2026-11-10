/*
 * Página responsável por apresentar ao professor o histórico da curadoria
 * de uma única atividade.
 *
 * Exibe:
 * - todas as revisões realizadas;
 * - decisão de cada análise;
 * - quantidade de reenvios;
 * - psicólogo responsável;
 * - data e hora;
 * - situação dos cinco critérios;
 * - parecer individual da curadoria;
 * - respostas informadas pelo professor em reenvios anteriores.
 *
 * O professor visualiza somente o histórico da atividade selecionada.
 */

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  AtipicidadeBadge,
} from "../../components/shared/AtipicidadeBadge";

import {
  StatusAtividadeBadge,
} from "../../components/shared/StatusAtividadeBadge";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getAtividadeById,
} from "../../services/atividadeService";

import {
  getHistoricoValidacoes,
} from "../../services/historicoValidacoesService";

import type {
  AtividadeDetalhada,
} from "../../types/atividade.types";

import type {
  DecisaoValidacao,
  RegistroValidacaoCuradoria,
} from "../../types/curadoria.types";

/* Ordena as revisões da mais recente para a mais antiga. */
function ordenarValidacoes(
  registros:
    RegistroValidacaoCuradoria[],
): RegistroValidacaoCuradoria[] {
  return [...registros].sort(
    (
      registroA,
      registroB,
    ) =>
      new Date(
        registroB.validadoEm,
      ).getTime() -
      new Date(
        registroA.validadoEm,
      ).getTime(),
  );
}

/* Formata a data e a hora da revisão. */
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

/* Retorna o rótulo correspondente à decisão da curadoria. */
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
 * Converte a rodada interna para o contador visual de reenvios.
 *
 * Rodada 1 = Novo.
 * Rodada 2 = 1 reenvio.
 * Rodada 3 = 2 reenvios.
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

export function HistoricoCuradoriaAtividadePage() {
  useTituloPagina(
    "Histórico da Curadoria",
  );

  const {
    id,
  } = useParams<{
    id: string;
  }>();

  const navigate =
    useNavigate();

  const [
    atividade,
    setAtividade,
  ] =
    useState<
      AtividadeDetalhada | null
    >(null);

  const [
    registros,
    setRegistros,
  ] =
    useState<
      RegistroValidacaoCuradoria[]
    >([]);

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
  ] =
    useState(true);

  const [
    hasError,
    setHasError,
  ] =
    useState(false);

  /* Carrega a atividade e somente os registros de curadoria relacionados a ela. */
  const carregarHistorico =
    useCallback(async () => {
      if (!id) {
        setHasError(true);
        setIsLoading(false);

        return;
      }

      setIsLoading(true);
      setHasError(false);

      try {
        const [
          atividadeResultado,
          historicoResultado,
        ] =
          await Promise.all([
            getAtividadeById(
              id,
            ),

            getHistoricoValidacoes(),
          ]);

        const registrosAtividade =
          ordenarValidacoes(
            historicoResultado.filter(
              (registro) =>
                registro.atividadeId ===
                id,
            ),
          );

        setAtividade(
          atividadeResultado,
        );

        setRegistros(
          registrosAtividade,
        );
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    }, [id]);

  useEffect(() => {
    void carregarHistorico();
  }, [
    carregarHistorico,
  ]);

  /* Abre ou fecha os detalhes de uma revisão. */
  function alternarRevisao(
    registroId: string,
  ) {
    setRegistroAbertoId(
      (registroAtual) =>
        registroAtual ===
        registroId
          ? null
          : registroId,
    );
  }

  /* Volta para os detalhes da atividade atual. */
  function handleVoltar() {
    if (!id) {
      navigate(
        "/professor/atividades",
      );

      return;
    }

    navigate(
      `/professor/atividades/${id}`,
    );
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-5xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando histórico da curadoria...
        </div>
      </main>
    );
  }

  if (
    hasError ||
    !atividade
  ) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section
          className="mx-auto max-w-5xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar o histórico
          </h1>

          <p className="mt-2 text-red-700">
            A atividade pode não existir ou ocorreu um erro durante o carregamento.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {/* Botão tenta carregar o histórico novamente. */}
            <button
              type="button"
              onClick={() => {
                void carregarHistorico();
              }}
              className="min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
            >
              Tentar Novamente
            </button>

            {/* Botão volta para Minhas Atividades. */}
            <button
              type="button"
              onClick={() => {
                navigate(
                  "/professor/atividades",
                );
              }}
              className="min-h-11 rounded-lg border border-gray-300 bg-white px-5 py-2 font-semibold text-gray-700 hover:bg-gray-50"
            >
              Voltar para Atividades
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-5xl">
        {/* Botão volta para os detalhes da atividade. */}
        <button
          type="button"
          onClick={
            handleVoltar
          }
          className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-gray-600 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <span
            aria-hidden="true"
          >
            ←
          </span>

          Voltar para Detalhes da Atividade
        </button>

        <header className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
            <div className="min-w-0">
              <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
                Histórico da Curadoria
              </p>

              <h1 className="mt-2 text-3xl font-bold text-gray-900">
                {
                  atividade.titulo
                }
              </h1>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <AtipicidadeBadge
                  atipicidade={
                    atividade.atipicidade
                  }
                />

                <StatusAtividadeBadge
                  status={
                    atividade.status
                  }
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-600">
                <span>
                  <strong>
                    Disciplina:
                  </strong>{" "}
                  {
                    atividade.disciplina
                  }
                </span>

                <span>
                  <strong>
                    Nível:
                  </strong>{" "}
                  {
                    atividade.nivelEnsino
                  }
                </span>
              </div>
            </div>

            <div className="shrink-0 rounded-xl border border-gray-200 bg-gray-50 px-5 py-4">
              <p className="text-sm text-gray-500">
                Revisões registradas
              </p>

              <p className="mt-1 text-3xl font-bold text-gray-900">
                {
                  registros.length
                }
              </p>
            </div>
          </div>
        </header>

        <section className="mt-6">
          {registros.length ===
          0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center shadow-sm">
              <div
                className="text-4xl"
                aria-hidden="true"
              >
                📋
              </div>

              <h2 className="mt-4 text-lg font-semibold text-gray-900">
                Nenhuma revisão encontrada
              </h2>

              <p className="mt-2 text-gray-600">
                Esta atividade ainda não possui registros no histórico da curadoria.
              </p>

              {/* Botão volta para os detalhes da atividade. */}
              <button
                type="button"
                onClick={
                  handleVoltar
                }
                className="mt-6 min-h-11 rounded-lg bg-indigo-600 px-5 py-2 font-semibold text-white hover:bg-indigo-700"
              >
                Voltar para a Atividade
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {registros.map(
                (
                  registro,
                ) => {
                  const aberto =
                    registroAbertoId ===
                    registro.id;

                  const quantidadeAtendidos =
                    registro.avaliacoesCriterios.filter(
                      (avaliacao) =>
                        avaliacao.atendido,
                    ).length;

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
                              {/* Badge mostra a decisão registrada nesta revisão. */}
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

                            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-600">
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

                              <span>
                                <strong>
                                  Critérios atendidos:
                                </strong>{" "}
                                {
                                  quantidadeAtendidos
                                }
                                /{
                                  registro.avaliacoesCriterios.length
                                }
                              </span>
                            </div>
                          </div>

                          {/* Botão abre ou fecha os pareceres desta revisão. */}
                          <button
                            type="button"
                            onClick={() => {
                              alternarRevisao(
                                registro.id,
                              );
                            }}
                            aria-expanded={
                              aberto
                            }
                            className="min-h-11 shrink-0 rounded-lg border border-indigo-600 bg-white px-5 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                          >
                            {aberto
                              ? "Ocultar Revisão"
                              : "Ver Revisão"}
                          </button>
                        </div>
                      </div>

                      {aberto && (
                        <div className="border-t border-gray-200 bg-gray-50 p-5 sm:p-6">
                          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                            <div>
                              <h2 className="text-lg font-bold text-gray-900">
                                Avaliação dos Critérios
                              </h2>

                              <p className="mt-1 text-sm text-gray-600">
                                Pareceres registrados pela curadoria nesta análise.
                              </p>
                            </div>

                            <span className="text-sm font-medium text-gray-500">
                              {getRotuloReenvio(
                                registro.rodada,
                              )}
                            </span>
                          </div>

                          <div className="mt-5 space-y-4">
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
                                    <h3 className="font-semibold text-gray-900">
                                      {
                                        avaliacao.titulo
                                      }
                                    </h3>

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

                          <div className="mt-5 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">
                            <p>
                              <strong className="text-gray-800">
                                Decisão desta revisão:
                              </strong>{" "}
                              {getRotuloDecisao(
                                registro.decisao,
                              )}
                            </p>

                            <p className="mt-1">
                              <strong className="text-gray-800">
                                Responsável:
                              </strong>{" "}
                              {
                                registro.responsavelNome
                              }
                            </p>

                            <p className="mt-1">
                              <strong className="text-gray-800">
                                Data:
                              </strong>{" "}
                              {formatarDataHora(
                                registro.validadoEm,
                              )}
                            </p>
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