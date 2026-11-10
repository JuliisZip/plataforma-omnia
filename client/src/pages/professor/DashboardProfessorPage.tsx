/*
 * Dashboard principal do professor.
 *
 * Esta página apresenta uma visão resumida da rotina do professor:
 * - indicadores das atividades;
 * - atividades recentes;
 * - pendências que exigem atenção;
 * - acesso às turmas;
 * - acesso aos alunos em acompanhamento.
 *
 * O Dashboard evita repetir funções que já estão disponíveis
 * no cabeçalho principal, como notificações e navegação.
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
  getAtividades,
} from "../../services/atividadeService";

import {
  getAlunosEmAcompanhamento,
  getTurmas,
} from "../../services/turmaService";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import type {
  Atividade,
  StatusAtividade,
} from "../../types/atividade.types";

import type {
  Turma,
} from "../../types/turma.types";

import type {
  AlunoComTurma,
} from "../../services/turmaService";

/*
 * Retorna as informações visuais utilizadas
 * para representar cada status de atividade.
 */
function getInformacoesStatus(
  status: StatusAtividade,
) {
  switch (status) {
    case "validada":
      return {
        rotulo: "Aprovada",
        classes:
          "border-green-200 bg-green-50 text-green-700",
      };

    case "ajustes_solicitados":
      return {
        rotulo:
          "Ajustes solicitados",
        classes:
          "border-amber-200 bg-amber-50 text-amber-700",
      };

    case "recusada":
      return {
        rotulo: "Recusada",
        classes:
          "border-red-200 bg-red-50 text-red-700",
      };

    case "em_analise":
      return {
        rotulo: "Em análise",
        classes:
          "border-blue-200 bg-blue-50 text-blue-700",
      };

    case "rascunho":
      return {
        rotulo: "Rascunho",
        classes:
          "border-gray-200 bg-gray-100 text-gray-700",
      };

    default:
      return {
        rotulo: "Atividade",
        classes:
          "border-gray-200 bg-gray-100 text-gray-700",
      };
  }
}

/*
 * Formata a data de envio da atividade.
 */
function formatarData(
  dataIso: string,
): string {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  ).format(
    new Date(
      dataIso,
    ),
  );
}

/*
 * Define as propriedades dos cards de indicadores.
 */
interface CardIndicadorProps {
  titulo: string;
  valor: number;
  descricao: string;
  simbolo: string;
}

/*
 * Card utilizado para apresentar
 * os principais indicadores do professor.
 */
function CardIndicador({
  titulo,
  valor,
  descricao,
  simbolo,
}: CardIndicadorProps) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-gray-600">
            {titulo}
          </p>

          <p className="mt-2 text-3xl font-bold text-gray-900">
            {valor}
          </p>
        </div>

        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-xl"
          aria-hidden="true"
        >
          {simbolo}
        </div>
      </div>

      <p className="mt-3 text-sm text-gray-500">
        {descricao}
      </p>
    </article>
  );
}

/*
 * Dashboard do professor.
 */
import { useAuth } from '../../contexts/AuthContext';

export function DashboardProfessorPage() {
  const { usuario } = useAuth();
  useTituloPagina(
    "Dashboard Professor",
  );

  const navigate =
    useNavigate();

  const [
    atividades,
    setAtividades,
  ] =
    useState<
      Atividade[]
    >([]);

  const [
    turmas,
    setTurmas,
  ] =
    useState<
      Turma[]
    >([]);

  const [
    alunosEmAcompanhamento,
    setAlunosEmAcompanhamento,
  ] =
    useState<
      AlunoComTurma[]
    >([]);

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

  /*
   * Carrega atividades, turmas e alunos acompanhados
   * utilizados para montar o Dashboard.
   */
  const carregarDashboard =
    useCallback(
      async () => {
        try {
          setIsLoading(
            true,
          );

          setHasError(
            false,
          );

          const [
            atividadesResultado,
            turmasResultado,
            acompanhamentoResultado,
          ] =
            await Promise.all([
              getAtividades({
                status:
                  "todas",
              }),

              getTurmas(),

              getAlunosEmAcompanhamento(),
            ]);

          setAtividades(
            atividadesResultado,
          );

          setTurmas(
            turmasResultado,
          );

          setAlunosEmAcompanhamento(
            acompanhamentoResultado,
          );
        } catch {
          setHasError(
            true,
          );
        } finally {
          setIsLoading(
            false,
          );
        }
      },
      [],
    );

  /*
   * Carrega os dados ao abrir o Dashboard.
   */
  useEffect(() => {
    void carregarDashboard();
  }, [
    carregarDashboard,
  ]);

  /*
   * Calcula a quantidade total de atividades.
   */
  const totalAtividades =
    atividades.length;

  /*
   * Calcula a quantidade de atividades aprovadas.
   */
  const totalAprovadas =
    useMemo(
      () =>
        atividades.filter(
          (atividade) =>
            atividade.status ===
            "validada",
        ).length,
      [
        atividades,
      ],
    );

  /*
   * Calcula a quantidade de atividades
   * aguardando análise da Curadoria.
   */
  const totalEmAnalise =
    useMemo(
      () =>
        atividades.filter(
          (atividade) =>
            atividade.status ===
            "em_analise",
        ).length,
      [
        atividades,
      ],
    );

  /*
   * Calcula a quantidade de atividades
   * que precisam de ajustes do professor.
   */
  const totalAjustes =
    useMemo(
      () =>
        atividades.filter(
          (atividade) =>
            atividade.status ===
            "ajustes_solicitados",
        ).length,
      [
        atividades,
      ],
    );

  /*
   * Calcula a quantidade total de alunos
   * distribuídos nas turmas do professor.
   */
  const totalAlunos =
    useMemo(
      () =>
        turmas.reduce(
          (
            total,
            turma,
          ) =>
            total +
            turma.quantidadeAlunos,
          0,
        ),
      [
        turmas,
      ],
    );

  /*
   * Calcula somente a quantidade de alunos
   * efetivamente marcados para acompanhamento.
   */
  const totalAlunosEmAcompanhamento =
    alunosEmAcompanhamento.length;

  /*
   * Seleciona as quatro atividades mais recentes.
   */
  const atividadesRecentes =
    useMemo(
      () =>
        [
          ...atividades,
        ]
          .sort(
            (
              atividadeA,
              atividadeB,
            ) =>
              new Date(
                atividadeB.enviadaEm,
              ).getTime() -
              new Date(
                atividadeA.enviadaEm,
              ).getTime(),
          )
          .slice(
            0,
            4,
          ),
      [
        atividades,
      ],
    );

  /*
   * Seleciona atividades que exigem
   * uma ação direta do professor.
   */
  const atividadesPendentes =
    useMemo(
      () =>
        atividades
          .filter(
            (atividade) =>
              atividade.status ===
                "ajustes_solicitados" ||
              atividade.status ===
                "recusada",
          )
          .sort(
            (
              atividadeA,
              atividadeB,
            ) =>
              new Date(
                atividadeB.enviadaEm,
              ).getTime() -
              new Date(
                atividadeA.enviadaEm,
              ).getTime(),
          )
          .slice(
            0,
            3,
          ),
      [
        atividades,
      ],
    );

  /*
   * Abre a página adequada para uma
   * atividade que exige atenção.
   */
  function abrirPendencia(
    atividade:
      Atividade,
  ) {
    if (
      atividade.status ===
      "ajustes_solicitados"
    ) {
      navigate(
        `/professor/atividades/${atividade.id}/ajustes`,
      );

      return;
    }

    navigate(
      `/professor/atividades/${atividade.id}`,
    );
  }

  /*
   * Exibe o estado de carregamento.
   */
  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-7xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando Dashboard...
        </div>
      </main>
    );
  }

  /*
   * Exibe o estado de erro.
   */
  if (hasError) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section
          className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar o Dashboard
          </h1>

          <p className="mt-2 text-red-700">
            Tente carregar os dados novamente.
          </p>

          {/* Botão tenta carregar novamente os dados do Dashboard. */}
          <button
            type="button"
            onClick={() => {
              void carregarDashboard();
            }}
            className="mt-5 min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white transition hover:bg-red-800"
          >
            Tentar novamente
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">

        {/* Cabeçalho apresenta uma visão geral da área do professor. */}
        <header className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
              Visão geral
            </p>

            <h1 className="mt-1 text-3xl font-bold text-gray-900">
              Olá, {usuario?.nome.split(' ')[0]}!
            </h1>

            <p className="mt-2 max-w-2xl text-gray-600">
              Acompanhe suas atividades e os retornos da Curadoria.
            </p>
          </div>

          {/* Botão abre a listagem completa de atividades. */}
          <button
            type="button"
            onClick={() => {
              navigate(
                "/professor/atividades",
              );
            }}
            className="min-h-11 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Ver Minhas Atividades
          </button>
        </header>

        {/* Cards apresentam os principais indicadores das atividades. */}
        <section
          className="mt-8"
          aria-labelledby="titulo-resumo-dashboard"
        >
          <h2
            id="titulo-resumo-dashboard"
            className="sr-only"
          >
            Resumo das atividades
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <CardIndicador
              titulo="Minhas atividades"
              valor={
                totalAtividades
              }
              descricao="Total de atividades cadastradas."
              simbolo="📚"
            />

            <CardIndicador
              titulo="Aprovadas"
              valor={
                totalAprovadas
              }
              descricao="Prontas para aplicação."
              simbolo="✓"
            />

            <CardIndicador
              titulo="Em análise"
              valor={
                totalEmAnalise
              }
              descricao="Aguardando avaliação da Curadoria."
              simbolo="⌛"
            />

            <CardIndicador
              titulo="Ajustes solicitados"
              valor={
                totalAjustes
              }
              descricao="Precisam da sua atenção."
              simbolo="✎"
            />
          </div>
        </section>

        {/* Área apresenta atividades recentes e pendências da Curadoria. */}
        <div className="mt-8 grid gap-6 xl:grid-cols-2">

          {/* Lista resumida das atividades mais recentes. */}
          <section
            className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
            aria-labelledby="titulo-atividades-recentes"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2
                  id="titulo-atividades-recentes"
                  className="text-xl font-bold text-gray-900"
                >
                  Atividades recentes
                </h2>

                <p className="mt-1 text-sm text-gray-600">
                  Acompanhe os últimos envios e seus estados atuais.
                </p>
              </div>

              {/* Botão abre todas as atividades do professor. */}
              <button
                type="button"
                onClick={() => {
                  navigate(
                    "/professor/atividades",
                  );
                }}
                className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                Ver todas
              </button>
            </div>

            {atividadesRecentes.length ===
            0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-gray-300 p-8 text-center">
                <p className="font-semibold text-gray-700">
                  Nenhuma atividade cadastrada.
                </p>

                <p className="mt-1 text-sm text-gray-500">
                  Suas atividades recentes aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="mt-5 divide-y divide-gray-100">
                {atividadesRecentes.map(
                  (
                    atividade,
                  ) => {
                    const status =
                      getInformacoesStatus(
                        atividade.status,
                      );

                    return (
                      <article
                        key={
                          atividade.id
                        }
                        className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold text-gray-900">
                            {
                              atividade.titulo
                            }
                          </h3>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500">
                            <span>
                              {
                                atividade.disciplina
                              }
                            </span>

                            <span
                              aria-hidden="true"
                            >
                              •
                            </span>

                            <span>
                              {
                                formatarData(
                                  atividade.enviadaEm,
                                )
                              }
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span
                            className={[
                              "inline-flex min-h-8 items-center rounded-full border px-3 py-1 text-xs font-bold",
                              status.classes,
                            ].join(
                              " ",
                            )}
                          >
                            {
                              status.rotulo
                            }
                          </span>

                          {/* Botão abre os detalhes da atividade selecionada. */}
                          <button
                            type="button"
                            onClick={() => {
                              navigate(
                                `/professor/atividades/${atividade.id}`,
                              );
                            }}
                            className="min-h-10 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                          >
                            Ver
                          </button>
                        </div>
                      </article>
                    );
                  },
                )}
              </div>
            )}
          </section>

          {/* Lista atividades que precisam de uma ação do professor. */}
          <section
            className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
            aria-labelledby="titulo-pendencias"
          >
            <div>
              <h2
                id="titulo-pendencias"
                className="text-xl font-bold text-gray-900"
              >
                Pendências
              </h2>

              <p className="mt-1 text-sm text-gray-600">
                Itens que precisam da sua atenção.
              </p>
            </div>

            {atividadesPendentes.length ===
            0 ? (
              <div className="mt-5 rounded-lg border border-green-200 bg-green-50 p-5">
                <p className="font-semibold text-green-800">
                  Tudo em dia!
                </p>

                <p className="mt-1 text-sm text-green-700">
                  Nenhuma atividade precisa de ação neste momento.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {atividadesPendentes.map(
                  (
                    atividade,
                  ) => {
                    const status =
                      getInformacoesStatus(
                        atividade.status,
                      );

                    return (
                      <article
                        key={
                          atividade.id
                        }
                        className="rounded-lg border border-gray-200 p-4"
                      >
                        <span
                          className={[
                            "inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs font-bold",
                            status.classes,
                          ].join(
                            " ",
                          )}
                        >
                          {
                            status.rotulo
                          }
                        </span>

                        <h3 className="mt-3 font-semibold text-gray-900">
                          {
                            atividade.titulo
                          }
                        </h3>

                        <p className="mt-1 text-sm text-gray-500">
                          {
                            atividade.disciplina
                          }
                        </p>

                        {/* Botão abre a ação necessária para resolver a pendência. */}
                        <button
                          type="button"
                          onClick={() => {
                            abrirPendencia(
                              atividade,
                            );
                          }}
                          className="mt-4 min-h-10 w-full rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
                        >
                          {atividade.status ===
                          "ajustes_solicitados"
                            ? "Ver Ajustes"
                            : "Ver Detalhes"}
                        </button>
                      </article>
                    );
                  },
                )}
              </div>
            )}
          </section>
        </div>

        {/*
         * A área de acompanhamento é dividida em dois cards.
         *
         * O primeiro apresenta todas as turmas e alunos.
         * O segundo apresenta somente alunos marcados
         * individualmente para acompanhamento.
         */}
        <section
          className="mt-8 grid gap-6 md:grid-cols-2"
          aria-label="Acompanhamento de turmas e alunos"
        >

          {/* Botão abre a Gestão de Turmas do professor. */}
          <button
            type="button"
            onClick={() => {
              navigate(
                "/professor/turmas",
              );
            }}
            className="min-h-36 w-full rounded-xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            <span
              className="text-2xl"
              aria-hidden="true"
            >
              👥
            </span>

            <span className="mt-3 block text-lg font-bold text-gray-900">
              Minhas Turmas
            </span>

            <span className="mt-1 block text-sm text-gray-600">
              {turmas.length} turma
              {turmas.length !== 1
                ? "s"
                : ""}{" "}
              e {totalAlunos} aluno
              {totalAlunos !== 1
                ? "s"
                : ""}.
            </span>
          </button>

          {/* Botão abre somente os alunos marcados para acompanhamento. */}
          <button
            type="button"
            onClick={() => {
              navigate(
                "/professor/acompanhamento",
              );
            }}
            className="min-h-36 w-full rounded-xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            <span
              className="text-2xl"
              aria-hidden="true"
            >
              👤
            </span>

            <span className="mt-3 block text-lg font-bold text-gray-900">
              Alunos em Acompanhamento
            </span>

            <span className="mt-1 block text-sm text-gray-600">
              {totalAlunosEmAcompanhamento} aluno
              {totalAlunosEmAcompanhamento !==
              1
                ? "s"
                : ""}{" "}
              em acompanhamento.
            </span>
          </button>
        </section>
      </section>
    </main>
  );
}
