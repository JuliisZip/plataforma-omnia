/*
 * Página de revisão e validação do psicólogo. Apresenta a atividade completa, registra a avaliação e o parecer individual de cada critério e conclui automaticamente como aprovação, solicitação de ajustes ou recusa conforme os critérios atendidos.
 */

import { anexosHabilitados } from "../../config/anexosUi";
import { MateriaisDaVersao } from "../../components/anexos/MateriaisDaVersao";
import { leituraDaVersao } from "../../services/anexosService";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useNavigate,
  useParams,
} from "react-router-dom";

import { AtipicidadeBadge } from "../../components/shared/AtipicidadeBadge";
import { StatusAtividadeBadge } from "../../components/shared/StatusAtividadeBadge";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  aprovarAtividade,
  getAtividadeParaRevisao,
  recusarAtividade,
  solicitarAjustesAtividade,
} from "../../services/curadoriaService";

import type {
  AtividadeRevisaoCuradoria,
  AvaliacaoCriterioCuradoria,
  CriterioValidacaoId,
  DefinicaoCriterioValidacao,
} from "../../types/curadoria.types";

interface EstadoCriterio {
  atendido: boolean;
  parecer: string;
}

type EstadoAvaliacoes =
  Record<
    CriterioValidacaoId,
    EstadoCriterio
  >;

type ErrosPareceres =
  Partial<
    Record<
      CriterioValidacaoId,
      string
    >
  >;

const CRITERIOS_VALIDACAO:
  DefinicaoCriterioValidacao[] = [
    {
      id: "perfil",
      titulo:
        "Adequação ao perfil indicado",
    },

    {
      id: "instrucoes",
      titulo:
        "Clareza das instruções",
    },

    {
      id: "carga_cognitiva",
      titulo:
        "Carga cognitiva adequada",
    },

    {
      id: "objetivos",
      titulo:
        "Coerência com os objetivos pedagógicos",
    },

    {
      id: "adaptacoes",
      titulo:
        "Adaptações propostas adequadas",
    },
  ];

const ESTADO_INICIAL_AVALIACOES:
  EstadoAvaliacoes = {
    perfil: {
      atendido: false,
      parecer: "",
    },

    instrucoes: {
      atendido: false,
      parecer: "",
    },

    carga_cognitiva: {
      atendido: false,
      parecer: "",
    },

    objetivos: {
      atendido: false,
      parecer: "",
    },

    adaptacoes: {
      atendido: false,
      parecer: "",
    },
  };

/* Página de revisão da atividade */
export function RevisaoAtividadePage() {
  useTituloPagina(
    "Revisão e Validação",
  );

  const { id } =
    useParams<{
      id: string;
    }>();

  const navigate =
    useNavigate();

  const [
    atividade,
    setAtividade,
  ] =
    useState<AtividadeRevisaoCuradoria | null>(
      null,
    );

  const [
    avaliacoes,
    setAvaliacoes,
  ] =
    useState<EstadoAvaliacoes>(
      ESTADO_INICIAL_AVALIACOES,
    );

  const [
    errosPareceres,
    setErrosPareceres,
  ] =
    useState<ErrosPareceres>(
      {},
    );

  const [
    isLoading,
    setIsLoading,
  ] =
    useState(true);

  const [
    isSubmitting,
    setIsSubmitting,
  ] =
    useState(false);

  const [
    hasError,
    setHasError,
  ] =
    useState(false);

  const [
    erroEnvio,
    setErroEnvio,
  ] =
    useState("");

  /* Carrega atividade para revisão */
  const carregarAtividade =
    useCallback(
      async () => {
        if (!id) {
          setHasError(true);
          setIsLoading(false);

          return;
        }

        setIsLoading(true);
        setHasError(false);

        try {
          const resultado =
            await getAtividadeParaRevisao(
              id,
            );

          setAtividade(
            resultado,
          );
        } catch {
          setHasError(true);
        } finally {
          setIsLoading(false);
        }
      },
      [id],
    );

  /* Carrega atividade ao abrir a página */
  useEffect(() => {
    void carregarAtividade();
  }, [carregarAtividade]);

  /* Conta critérios atendidos */
  const quantidadeAtendidos =
    useMemo(
      () =>
        CRITERIOS_VALIDACAO.filter(
          (criterio) =>
            avaliacoes[
              criterio.id
            ].atendido,
        ).length,
      [avaliacoes],
    );

  /* Define decisão conforme os critérios */
  const decisaoAtual =
    useMemo(() => {
      if (
        quantidadeAtendidos ===
        CRITERIOS_VALIDACAO.length
      ) {
        return "aprovada";
      }

      if (
        quantidadeAtendidos === 0
      ) {
        return "recusada";
      }

      return "ajustes_solicitados";
    }, [quantidadeAtendidos]);

  /* Recupera revisão anterior */
  const ultimaRevisao =
    useMemo(() => {
      if (
        !atividade
          ?.historicoRevisoes
          ?.length
      ) {
        return null;
      }

      return atividade
        .historicoRevisoes[0];
    }, [atividade]);

  /* Atualiza avaliação de um critério */
  function atualizarCriterio(
    criterioId:
      CriterioValidacaoId,

    campo:
      keyof EstadoCriterio,

    valor:
      boolean | string,
  ) {
    setAvaliacoes(
      (estadoAtual) => ({
        ...estadoAtual,

        [criterioId]: {
          ...estadoAtual[
            criterioId
          ],

          [campo]:
            valor,
        },
      }),
    );

    if (
      campo === "parecer" &&
      typeof valor ===
        "string" &&
      valor.trim()
    ) {
      setErrosPareceres(
        (errosAtuais) => ({
          ...errosAtuais,

          [criterioId]:
            undefined,
        }),
      );
    }
  }

  /* Valida pareceres dos critérios */
  function validarPareceres():
    boolean {
    const novosErros:
      ErrosPareceres = {};

    let primeiroCampoComErro:
      CriterioValidacaoId | null =
        null;

    CRITERIOS_VALIDACAO.forEach(
      (criterio) => {
        const parecer =
          avaliacoes[
            criterio.id
          ].parecer.trim();

        if (!parecer) {
          novosErros[
            criterio.id
          ] =
            "Preencha o parecer deste critério.";

          if (
            !primeiroCampoComErro
          ) {
            primeiroCampoComErro =
              criterio.id;
          }
        }
      },
    );

    setErrosPareceres(
      novosErros,
    );

    if (
      primeiroCampoComErro
    ) {
      document
        .getElementById(
          `parecer-${primeiroCampoComErro}`,
        )
        ?.focus();

      return false;
    }

    return true;
  }

  /* Monta avaliações da revisão */
  function montarAvaliacoes():
    AvaliacaoCriterioCuradoria[] {
    return CRITERIOS_VALIDACAO.map(
      (criterio) => ({
        criterioId:
          criterio.id,

        titulo:
          criterio.titulo,

        atendido:
          avaliacoes[
            criterio.id
          ].atendido,

        parecer:
          avaliacoes[
            criterio.id
          ].parecer.trim(),
      }),
    );
  }

  /* Conclui revisão da atividade */
  async function handleConcluirRevisao() {
    if (!atividade) {
      return;
    }

    if (
      !validarPareceres()
    ) {
      return;
    }

    const avaliacoesFormatadas =
      montarAvaliacoes();

    if (
      decisaoAtual ===
      "recusada"
    ) {
      const confirmou =
        window.confirm(
          "Todos os critérios foram considerados não atendidos. Deseja realmente recusar esta atividade?",
        );

      if (!confirmou) {
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setErroEnvio("");

      if (
        decisaoAtual ===
        "aprovada"
      ) {
        await aprovarAtividade(
          atividade,
          avaliacoesFormatadas,
        );
      }

      if (
        decisaoAtual ===
        "ajustes_solicitados"
      ) {
        await solicitarAjustesAtividade(
          atividade,
          avaliacoesFormatadas,
        );
      }

      if (
        decisaoAtual ===
        "recusada"
      ) {
        await recusarAtividade(
          atividade,
          avaliacoesFormatadas,
        );
      }

      const mensagens = {
        aprovada:
          "Atividade aprovada com sucesso.",

        ajustes_solicitados:
          "Ajustes solicitados ao professor.",

        recusada:
          "Atividade recusada.",
      };

      navigate(
        "/psicologo/curadoria",
        {
          state: {
            mensagem:
              mensagens[
                decisaoAtual
              ],
          },
        },
      );
    } catch {
      setErroEnvio(
        "Não foi possível concluir a revisão. Tente novamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  /* Define texto da ação final */
  function getRotuloAcao():
    string {
    if (
      decisaoAtual ===
      "aprovada"
    ) {
      return "Aprovar Atividade";
    }

    if (
      decisaoAtual ===
      "ajustes_solicitados"
    ) {
      return "Solicitar Ajustes";
    }

    return "Recusar Atividade";
  }

  /* Define estilo da ação final */
  function getClasseBotao():
    string {
    if (
      decisaoAtual ===
      "aprovada"
    ) {
      return "bg-emerald-600 hover:bg-emerald-700";
    }

    if (
      decisaoAtual ===
      "ajustes_solicitados"
    ) {
      return "bg-amber-600 hover:bg-amber-700";
    }

    return "bg-red-600 hover:bg-red-700";
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-6xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando atividade para revisão...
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
          className="mx-auto max-w-6xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar a atividade
          </h1>

          {/* Botão para voltar à fila de curadoria */}
          <button
            type="button"
            onClick={() => {
              navigate(
                "/psicologo/curadoria",
              );
            }}
            className="mt-6 rounded-lg bg-red-700 px-5 py-3 font-semibold text-white"
          >
            Voltar para Fila de Curadoria
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Botão para voltar à fila de curadoria */}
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

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Revisão e Validação
          </h1>

          <p className="mt-2 text-gray-600">
            Avalie individualmente cada critério e registre o parecer técnico correspondente.
          </p>
        </div>

        {atividade.quantidadeReenvios >
          0 &&
          ultimaRevisao && (
            <section className="mb-8 rounded-xl border border-indigo-200 bg-indigo-50 p-6">
              <h2 className="text-xl font-bold text-indigo-950">
                Retorno dos Ajustes Solicitados
              </h2>

              <p className="mt-2 text-sm text-indigo-900">
                Esta atividade já passou por uma revisão anterior.
              </p>

              <div className="mt-5 space-y-4">
                {ultimaRevisao.avaliacoesCriterios
                  .filter(
                    (avaliacao) =>
                      !avaliacao.atendido,
                  )
                  .map(
                    (avaliacao) => (
                      <div
                        key={
                          avaliacao.criterioId
                        }
                        className="rounded-lg bg-white p-4"
                      >
                        <p className="font-semibold text-gray-900">
                          {
                            avaliacao.titulo
                          }
                        </p>

                        <p className="mt-2 text-sm text-gray-600">
                          <strong>
                            Parecer anterior:
                          </strong>{" "}
                          {
                            avaliacao.parecer
                          }
                        </p>

                        {avaliacao.respostaProfessor && (
                          <p className="mt-3 text-sm text-gray-600">
                            <strong>
                              Alteração informada pelo professor:
                            </strong>{" "}
                            {
                              avaliacao.respostaProfessor
                            }
                          </p>
                        )}
                      </div>
                    ),
                  )}
              </div>
            </section>
          )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <header className="border-b border-gray-200 p-6">
              <div className="flex flex-wrap items-center gap-2">
                <AtipicidadeBadge
                  atipicidade={
                    atividade.atipicidade
                  }
                />

                <StatusAtividadeBadge
                  status="em_analise"
                />

                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
                  {atividade.quantidadeReenvios ===
                  0
                    ? "Novo"
                    : `${atividade.quantidadeReenvios} ${
                        atividade.quantidadeReenvios ===
                        1
                          ? "reenvio"
                          : "reenvios"
                      }`}
                </span>
              </div>

              <h2 className="mt-4 text-2xl font-bold text-gray-900">
                {atividade.titulo}
              </h2>

              <div className="mt-4 grid gap-3 text-sm text-gray-600 sm:grid-cols-2">
                <p>
                  <strong>
                    Professor:
                  </strong>{" "}
                  {
                    atividade.professorNome
                  }
                </p>

                <p>
                  <strong>
                    Disciplina:
                  </strong>{" "}
                  {
                    atividade.disciplina
                  }
                </p>

                <p>
                  <strong>
                    Nível:
                  </strong>{" "}
                  {
                    atividade.nivelEnsino
                  }
                </p>

                <p>
                  <strong>
                    Duração:
                  </strong>{" "}
                  {
                    atividade.tempoEstimadoMinutos
                  }{" "}
                  minutos
                </p>
              </div>
            </header>

            <div className="space-y-10 p-6">
              <section>
                <h3 className="text-xl font-bold text-gray-900">
                  Sobre a Atividade
                </h3>

                <p className="mt-4 leading-7 text-gray-600">
                  {
                    atividade.descricao
                  }
                </p>
              </section>

              <section>
                <h3 className="text-xl font-bold text-gray-900">
                  Objetivos de Aprendizagem
                </h3>

                <ul className="mt-4 space-y-3">
                  {atividade.objetivosAprendizagem.map(
                    (objetivo) => (
                      <li
                        key={
                          objetivo
                        }
                        className="flex gap-3 text-gray-600"
                      >
                        <span className="text-indigo-600">
                          •
                        </span>

                        {
                          objetivo
                        }
                      </li>
                    ),
                  )}
                </ul>
              </section>

              <section>
                <h3 className="text-xl font-bold text-gray-900">
                  Instruções de Aplicação
                </h3>

                <ol className="mt-4 space-y-3">
                  {atividade.instrucoesAplicacao.map(
                    (
                      instrucao,
                      index,
                    ) => (
                      <li
                        key={
                          instrucao
                        }
                        className="rounded-lg bg-gray-50 p-4 text-gray-600"
                      >
                        <strong className="mr-2 text-indigo-600">
                          {index +
                            1}
                          .
                        </strong>

                        {
                          instrucao
                        }
                      </li>
                    ),
                  )}
                </ol>
              </section>

              <section>
                <h3 className="text-xl font-bold text-gray-900">
                  Adaptações Propostas
                </h3>

                <ul className="mt-4 space-y-3">
                  {atividade.adaptacoesPropostas.map(
                    (
                      adaptacao,
                    ) => (
                      <li
                        key={
                          adaptacao
                        }
                        className="rounded-lg border border-gray-200 p-4 text-gray-600"
                      >
                        {
                          adaptacao
                        }
                      </li>
                    ),
                  )}
                </ul>
              </section>

              {atividade.observacoesProfessor && (
                <section className="rounded-xl border border-blue-200 bg-blue-50 p-5">
                  <h3 className="font-bold text-blue-950">
                    Observações do Professor
                  </h3>

                  <p className="mt-2 leading-7 text-blue-900">
                    {
                      atividade.observacoesProfessor
                    }
                  </p>
                </section>
              )}

              {anexosHabilitados() && atividade.versaoId ? (<MateriaisDaVersao key={atividade.versaoId} servico={leituraDaVersao(atividade.versaoId)} perspectiva="psicologo" nivelDoTitulo={3} />) : (<section>
                <h3 className="text-xl font-bold text-gray-900">
                  Materiais e Anexos
                </h3>

                {atividade.anexos
                  .length ===
                0 ? (
                  <p className="mt-3 text-gray-500">
                    Nenhum anexo enviado.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {atividade.anexos.map(
                      (anexo) => (
                        <div
                          key={
                            anexo.id
                          }
                          className="rounded-lg border border-gray-200 p-4"
                        >
                          <p className="font-semibold text-gray-900">
                            {
                              anexo.nome
                            }
                          </p>

                          <p className="mt-1 text-sm text-gray-500">
                            {
                              anexo.tipo
                            }
                            {" • "}
                            {
                              anexo.tamanho
                            }
                          </p>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </section>)}
            </div>
          </article>

          <aside className="lg:sticky lg:top-24">
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-gray-900">
                Critérios de Validação
              </h2>

              <p className="mt-2 text-sm leading-6 text-gray-600">
                Avalie cada critério e registre obrigatoriamente o parecer correspondente.
              </p>

              <div className="mt-6 space-y-5">
                {CRITERIOS_VALIDACAO.map(
                  (criterio) => {
                    const estado =
                      avaliacoes[
                        criterio.id
                      ];

                    const erro =
                      errosPareceres[
                        criterio.id
                      ];

                    return (
                      <section
                        key={
                          criterio.id
                        }
                        className="rounded-xl border border-gray-200 p-4"
                      >
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={
                              estado.atendido
                            }
                            onChange={(
                              event,
                            ) => {
                              atualizarCriterio(
                                criterio.id,
                                "atendido",
                                event
                                  .target
                                  .checked,
                              );
                            }}
                            className="mt-1"
                          />

                          <span className="font-medium text-gray-800">
                            {
                              criterio.titulo
                            }
                          </span>
                        </label>

                        <div className="mt-4">
                          <label
                            htmlFor={`parecer-${criterio.id}`}
                            className="block text-sm font-semibold text-gray-700"
                          >
                            Parecer sobre este critério
                            <span className="ml-1 text-red-600">
                              *
                            </span>
                          </label>

                          <textarea
                            id={`parecer-${criterio.id}`}
                            rows={4}
                            maxLength={
                              1000
                            }
                            value={
                              estado.parecer
                            }
                            onChange={(
                              event,
                            ) => {
                              atualizarCriterio(
                                criterio.id,
                                "parecer",
                                event
                                  .target
                                  .value,
                              );
                            }}
                            placeholder={
                              estado.atendido
                                ? "Explique por que este critério foi considerado atendido."
                                : "Explique por que este critério não foi atendido e o que precisa ser revisto."
                            }
                            aria-invalid={
                              Boolean(
                                erro,
                              )
                            }
                            className={[
                              "mt-2 w-full resize-y rounded-lg border p-3 text-sm",
                              "focus:outline-none focus:ring-2",

                              erro
                                ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                                : "border-gray-300 focus:border-indigo-500 focus:ring-indigo-200",
                            ].join(
                              " ",
                            )}
                          />

                          {erro && (
                            <p
                              className="mt-2 text-sm font-medium text-red-600"
                              role="alert"
                            >
                              {
                                erro
                              }
                            </p>
                          )}

                          <p className="mt-1 text-right text-xs text-gray-500">
                            {
                              estado
                                .parecer
                                .length
                            }
                            /1000
                          </p>
                        </div>
                      </section>
                    );
                  },
                )}
              </div>

              <div className="mt-6 rounded-xl bg-gray-50 p-4">
                <p className="text-sm font-semibold text-gray-900">
                  Resultado da Avaliação
                </p>

                <p className="mt-2 text-sm text-gray-600">
                  {
                    quantidadeAtendidos
                  }{" "}
                  de{" "}
                  {
                    CRITERIOS_VALIDACAO.length
                  }{" "}
                  critérios atendidos
                </p>

                <p className="mt-2 text-sm font-semibold">
                  {decisaoAtual ===
                    "aprovada" &&
                    "Decisão: Aprovação"}

                  {decisaoAtual ===
                    "ajustes_solicitados" &&
                    "Decisão: Solicitação de Ajustes"}

                  {decisaoAtual ===
                    "recusada" &&
                    "Decisão: Recusa"}
                </p>
              </div>

              {erroEnvio && (
                <p
                  className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700"
                  role="alert"
                >
                  {
                    erroEnvio
                  }
                </p>
              )}

              {/* Botão para concluir revisão */}
              <button
                type="button"
                onClick={() => {
                  void handleConcluirRevisao();
                }}
                disabled={
                  isSubmitting
                }
                className={[
                  "mt-6 min-h-12 w-full rounded-lg px-5 py-3",
                  "font-semibold text-white transition",
                  "disabled:cursor-not-allowed disabled:opacity-60",

                  getClasseBotao(),
                ].join(" ")}
              >
                {isSubmitting
                  ? "Processando..."
                  : getRotuloAcao()}
              </button>

              <p className="mt-4 text-xs leading-5 text-gray-500">
                Todos os pareceres devem ser preenchidos antes de concluir a revisão.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}