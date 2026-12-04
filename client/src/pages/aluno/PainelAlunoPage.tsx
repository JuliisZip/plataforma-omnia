/*
 * Página responsável pelo painel principal do aluno.
 *
 * Exibe:
 * - saudação personalizada;
 * - resumo das atividades;
 * - progresso geral;
 * - filtros por status;
 * - acesso à execução;
 * - acesso à atividade já finalizada;
 * - acesso ao feedback enviado.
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
  AtipicidadeBadge,
} from "../../components/shared/AtipicidadeBadge";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getPainelAluno,
} from "../../services/alunoService";

import type {
  FiltroStatusAtividadeAluno,
  PainelAluno,
  StatusAtividadeAluno,
} from "../../types/aluno.types";

const CONFIGURACAO_STATUS:
  Record<
    StatusAtividadeAluno,
    {
      rotulo: string;
      classes: string;
    }
  > = {
    pendente: {
      rotulo:
        "Pendente",

      classes:
        "bg-amber-100 text-amber-800",
    },

    em_andamento: {
      rotulo:
        "Em andamento",

      classes:
        "bg-blue-100 text-blue-700",
    },

    concluida: {
      rotulo:
        "Concluída",

      classes:
        "bg-emerald-100 text-emerald-700",
    },
  };

const OPCOES_FILTRO:
  Array<{
    valor:
      FiltroStatusAtividadeAluno;

    rotulo: string;
  }> = [
    {
      valor:
        "todas",

      rotulo:
        "Todas",
    },

    {
      valor:
        "pendente",

      rotulo:
        "Pendentes",
    },

    {
      valor:
        "em_andamento",

      rotulo:
        "Em andamento",
    },

    {
      valor:
        "concluida",

      rotulo:
        "Concluídas",
    },
  ];

/* Formata o prazo da atividade. */
function formatarPrazo(
  dataIso: string,
): string {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day:
        "2-digit",

      month:
        "short",

      hour:
        "2-digit",

      minute:
        "2-digit",
    },
  ).format(
    new Date(
      dataIso,
    ),
  );
}

import { useAuth } from '../../contexts/AuthContext';

export function PainelAlunoPage() {
  const { usuario } = useAuth();
  useTituloPagina(
    "Painel do Aluno",
  );

  const navigate =
    useNavigate();

  const [
    painel,
    setPainel,
  ] =
    useState<
      PainelAluno | null
    >(null);

  const [
    filtro,
    setFiltro,
  ] =
    useState<
      FiltroStatusAtividadeAluno
    >(
      "todas",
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

  /* Carrega o painel do aluno. */
  const carregarPainel =
    useCallback(
      async () => {
        setIsLoading(
          true,
        );

        setHasError(
          false,
        );

        try {
          const resultado =
            await getPainelAluno();

          setPainel(
            resultado,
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

  useEffect(() => {
    void carregarPainel();
  }, [
    carregarPainel,
  ]);

  const atividadesFiltradas =
    useMemo(
      () => {
        if (!painel) {
          return [];
        }

        if (
          filtro ===
          "todas"
        ) {
          return painel.atividades;
        }

        return painel.atividades.filter(
          (atividade) =>
            atividade.status ===
            filtro,
        );
      },
      [
        painel,
        filtro,
      ],
    );

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-6xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600">
          Carregando seu painel...
        </div>
      </main>
    );
  }

  if (
    hasError ||
    !painel
  ) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section className="mx-auto max-w-6xl rounded-xl border border-red-200 bg-red-50 p-8 text-center">
          <h1 className="font-bold text-red-800">
            Não foi possível carregar seu painel
          </h1>

          <button
            type="button"
            onClick={() => {
              void carregarPainel();
            }}
            className="mt-5 rounded-lg bg-red-700 px-5 py-2 text-white"
          >
            Tentar Novamente
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-semibold text-indigo-600">
              {
                painel.aluno.turmaNome
              }
            </p>

            <h1 className="mt-1 text-3xl font-bold text-gray-900">
              Olá,{" "}
              {
                (usuario?.nome ?? '').split(
                  " ",
                )[0]
              }
              ! 👋
            </h1>

            <p className="mt-2 text-gray-600">
              Veja suas atividades e continue no seu ritmo.
            </p>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-5 py-4">
            <p className="text-sm font-semibold text-indigo-800">
              Progresso geral
            </p>

            <p className="mt-1 text-2xl font-bold text-indigo-900">
              {
                painel.resumo.progressoGeralPercentual
              }
              %
            </p>
          </div>
        </header>

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => {
              setFiltro(
                "pendente",
              );
            }}
            className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-left"
          >
            <p className="font-semibold text-amber-800">
              Pendentes
            </p>

            <p className="mt-2 text-3xl font-bold">
              {
                painel.resumo.pendentes
              }
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFiltro(
                "em_andamento",
              );
            }}
            className="rounded-xl border border-blue-200 bg-blue-50 p-5 text-left"
          >
            <p className="font-semibold text-blue-700">
              Em andamento
            </p>

            <p className="mt-2 text-3xl font-bold">
              {
                painel.resumo.emAndamento
              }
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFiltro(
                "concluida",
              );
            }}
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-left"
          >
            <p className="font-semibold text-emerald-700">
              Concluídas
            </p>

            <p className="mt-2 text-3xl font-bold">
              {
                painel.resumo.concluidas
              }
            </p>
          </button>
        </section>

        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                Minhas Atividades
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {OPCOES_FILTRO.map(
                (opcao) => (
                  <button
                    key={
                      opcao.valor
                    }
                    type="button"
                    onClick={() => {
                      setFiltro(
                        opcao.valor,
                      );
                    }}
                    className={[
                      "rounded-lg px-4 py-2 text-sm font-semibold",

                      filtro ===
                      opcao.valor
                        ? "bg-indigo-600 text-white"
                        : "border border-gray-300 bg-white text-gray-700",
                    ].join(
                      " ",
                    )}
                  >
                    {
                      opcao.rotulo
                    }
                  </button>
                ),
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {atividadesFiltradas.map(
              (
                atividade,
              ) => {
                const status =
                  CONFIGURACAO_STATUS[
                    atividade.status
                  ];

                return (
                  <article
                    key={
                      atividade.aplicacaoId
                    }
                    className="rounded-xl border border-gray-200 p-5"
                  >
                    <div className="flex flex-wrap gap-2">
                      <AtipicidadeBadge
                        atipicidade={
                          atividade.atipicidade
                        }
                      />

                      <span
                        className={[
                          "rounded-full px-3 py-1 text-xs font-semibold",

                          status.classes,
                        ].join(
                          " ",
                        )}
                      >
                        {
                          status.rotulo
                        }
                      </span>
                    </div>

                    <h3 className="mt-4 text-lg font-bold text-gray-900">
                      {
                        atividade.titulo
                      }
                    </h3>

                    <div className="mt-3 space-y-1 text-sm text-gray-600">
                      <p>
                        {
                          atividade.disciplina
                        }
                      </p>

                      <p>
                        Professor:{" "}
                        {
                          atividade.professorNome
                        }
                      </p>

                      <p id={`periodo-${atividade.aplicacaoId}`}>
                        Início:{" "}
                        {
                          formatarPrazo(
                            atividade.dataInicio,
                          )
                        }
                        {" · "}
                        Prazo:{" "}
                        {
                          formatarPrazo(
                            atividade.dataEncerramento,
                          )
                        }
                      </p>
                    </div>

                    {atividade.status ===
                    "concluida" ? (
                      <div className="mt-5 flex flex-wrap justify-end gap-2">
                        {/* Botão permite consultar a atividade finalizada. */}
                        <button
                          type="button"
                          aria-describedby={`periodo-${atividade.aplicacaoId}`}
                          onClick={() => {
                            navigate(
                              `/aluno/aplicacoes/${atividade.aplicacaoId}/executar`,
                            );
                          }}
                          className="min-h-11 rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                        >
                          Ver Atividade
                        </button>

                        {/* Botão abre o feedback para responder ou consultar. */}
                        <button
                          type="button"
                          aria-describedby={`periodo-${atividade.aplicacaoId}`}
                          onClick={() => {
                            navigate(
                              `/aluno/aplicacoes/${atividade.aplicacaoId}/feedback`,
                            );
                          }}
                          className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                        >
                          {atividade.feedbackEnviado
                            ? "Ver Feedback"
                            : "Responder Feedback"}
                        </button>
                      </div>
                    ) : (
                      <div className="mt-5 flex justify-end">
                        <button
                          type="button"
                          aria-describedby={`periodo-${atividade.aplicacaoId}`}
                          onClick={() => {
                            navigate(
                              `/aluno/aplicacoes/${atividade.aplicacaoId}/executar`,
                            );
                          }}
                          className="min-h-11 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white"
                        >
                          {atividade.status ===
                          "em_andamento"
                            ? "Continuar Atividade"
                            : "Começar Atividade"}
                        </button>
                      </div>
                    )}
                  </article>
                );
              },
            )}
          </div>

          {atividadesFiltradas.length ===
            0 && (
            <div className="mt-6 rounded-xl bg-gray-50 p-8 text-center text-gray-600">
              Nenhuma atividade encontrada neste filtro.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
