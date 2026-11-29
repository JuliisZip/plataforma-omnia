/*
 * Página responsável pelo feedback pós-atividade.
 *
 * Enquanto o feedback ainda não foi enviado:
 * - permite preencher as respostas.
 *
 * Depois do primeiro envio:
 * - apresenta o feedback em modo somente leitura;
 * - nunca permite alterações;
 * - permanece disponível para consulta.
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
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getPainelAluno,
} from "../../services/alunoService";

import {
  getAtividadeById,
} from "../../services/atividadeAlunoDemoService";

import {
  enviarFeedbackAtividadeAluno,
  getFeedbackAtividadeAluno,
} from "../../services/feedbackAlunoService";

import type {
  AtividadeDetalhada,
} from "../../types/atividade.types";

import type {
  FeedbackAtividadeAluno,
  NivelAjudaFeedbackAluno,
  RecursoFeedbackAluno,
  SentimentoFeedbackAluno,
} from "../../types/aluno.types";

const ROTULO_SENTIMENTO:
  Record<
    SentimentoFeedbackAluno,
    string
  > = {
    muito_bem:
      "😄 Muito bem",

    bem:
      "🙂 Bem",

    mais_ou_menos:
      "😐 Mais ou menos",

    dificil:
      "😕 Foi difícil",
  };

const ROTULO_AJUDA:
  Record<
    NivelAjudaFeedbackAluno,
    string
  > = {
    nao_precisei:
      "Não precisei",

    um_pouco:
      "Precisei de um pouco de ajuda",

    precisei:
      "Precisei de ajuda",
  };

const ROTULO_RECURSO:
  Record<
    RecursoFeedbackAluno,
    string
  > = {
    etapas_separadas:
      "Etapas separadas",

    leitura_voz_alta:
      "Leitura em voz alta",

    texto_ajustavel:
      "Tamanho do texto",

    materiais_apoio:
      "Materiais de apoio",

    recado_professor:
      "Recado do professor",

    nenhum:
      "Nenhum desses",
  };

const OPCOES_SENTIMENTO:
  Array<{
    valor:
      SentimentoFeedbackAluno;

    emoji: string;
    rotulo: string;
  }> = [
    {
      valor:
        "muito_bem",

      emoji:
        "😄",

      rotulo:
        "Muito bem",
    },

    {
      valor:
        "bem",

      emoji:
        "🙂",

      rotulo:
        "Bem",
    },

    {
      valor:
        "mais_ou_menos",

      emoji:
        "😐",

      rotulo:
        "Mais ou menos",
    },

    {
      valor:
        "dificil",

      emoji:
        "😕",

      rotulo:
        "Foi difícil",
    },
  ];

const OPCOES_AJUDA:
  Array<{
    valor:
      NivelAjudaFeedbackAluno;

    rotulo: string;
  }> = [
    {
      valor:
        "nao_precisei",

      rotulo:
        "Não precisei",
    },

    {
      valor:
        "um_pouco",

      rotulo:
        "Um pouco",
    },

    {
      valor:
        "precisei",

      rotulo:
        "Precisei de ajuda",
    },
  ];

const OPCOES_RECURSOS:
  Array<{
    valor:
      RecursoFeedbackAluno;

    rotulo: string;
  }> = [
    {
      valor:
        "etapas_separadas",

      rotulo:
        "Etapas separadas",
    },

    {
      valor:
        "leitura_voz_alta",

      rotulo:
        "Leitura em voz alta",
    },

    {
      valor:
        "texto_ajustavel",

      rotulo:
        "Tamanho do texto",
    },

    {
      valor:
        "materiais_apoio",

      rotulo:
        "Materiais de apoio",
    },

    {
      valor:
        "recado_professor",

      rotulo:
        "Recado do professor",
    },

    {
      valor:
        "nenhum",

      rotulo:
        "Nenhum desses",
    },
  ];

export function FeedbackAtividadePage() {
  useTituloPagina(
    "Feedback da Atividade",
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
    feedbackExistente,
    setFeedbackExistente,
  ] =
    useState<
      FeedbackAtividadeAluno | null
    >(null);

  const [
    atividadeConcluida,
    setAtividadeConcluida,
  ] =
    useState(false);

  const [
    sentimento,
    setSentimento,
  ] =
    useState<
      SentimentoFeedbackAluno | null
    >(null);

  const [
    nivelAjuda,
    setNivelAjuda,
  ] =
    useState<
      NivelAjudaFeedbackAluno | null
    >(null);

  const [
    recursosSelecionados,
    setRecursosSelecionados,
  ] =
    useState<
      RecursoFeedbackAluno[]
    >([]);

  const [
    comentario,
    setComentario,
  ] =
    useState("");

  const [
    isLoading,
    setIsLoading,
  ] =
    useState(true);

  const [
    isSending,
    setIsSending,
  ] =
    useState(false);

  const [
    mensagemErro,
    setMensagemErro,
  ] =
    useState<string | null>(
      null,
    );

  /* Carrega atividade, progresso e feedback já existente. */
  const carregarFeedback =
    useCallback(
      async () => {
        if (!id) {
          setMensagemErro(
            "Atividade inválida.",
          );

          setIsLoading(
            false,
          );

          return;
        }

        try {
          const [
            atividadeResultado,
            painelResultado,
            feedbackResultado,
          ] =
            await Promise.all([
              getAtividadeById(
                id,
              ),

              getPainelAluno(),

              getFeedbackAtividadeAluno(
                id,
              ),
            ]);

          const atividadePainel =
            painelResultado
              .atividades
              .find(
                (item) =>
                  item.aplicacaoId ===
                  id,
              );

          setAtividade(
            atividadeResultado,
          );

          setAtividadeConcluida(
            atividadePainel
              ?.status ===
              "concluida",
          );

          setFeedbackExistente(
            feedbackResultado,
          );
        } catch {
          setMensagemErro(
            "Não foi possível carregar o feedback.",
          );
        } finally {
          setIsLoading(
            false,
          );
        }
      },
      [
        id,
      ],
    );

  useEffect(() => {
    void carregarFeedback();
  }, [
    carregarFeedback,
  ]);

  /* Seleciona os recursos que ajudaram. */
  function handleAlternarRecurso(
    recurso:
      RecursoFeedbackAluno,
  ) {
    if (
      recurso ===
      "nenhum"
    ) {
      setRecursosSelecionados(
        [
          "nenhum",
        ],
      );

      return;
    }

    setRecursosSelecionados(
      (
        atuais,
      ) => {
        const semNenhum =
          atuais.filter(
            (item) =>
              item !==
              "nenhum",
          );

        return semNenhum.includes(
          recurso,
        )
          ? semNenhum.filter(
              (item) =>
                item !==
                recurso,
            )
          : [
              ...semNenhum,
              recurso,
            ];
      },
    );
  }

  /* Envia o feedback apenas uma vez. */
  async function handleEnviarFeedback() {
    if (
      !id ||
      !sentimento ||
      !nivelAjuda ||
      recursosSelecionados.length ===
        0
    ) {
      setMensagemErro(
        "Responda às três perguntas antes de enviar.",
      );

      return;
    }

    try {
      setIsSending(
        true,
      );

      const feedback =
        await enviarFeedbackAtividadeAluno(
          {
            aplicacaoId: id,

            sentimento,

            nivelAjuda,

            recursosAjudaram:
              recursosSelecionados,

            comentario,
          },
        );

      setFeedbackExistente(
        feedback,
      );

      setMensagemErro(
        null,
      );

      window.scrollTo({
        top:
          0,

        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    } catch {
      setMensagemErro(
        "Não foi possível enviar o feedback.",
      );
    } finally {
      setIsSending(
        false,
      );
    }
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8">
        <div className="mx-auto max-w-4xl rounded-xl border bg-white p-10 text-center">
          Preparando seu feedback...
        </div>
      </main>
    );
  }

  if (
    !atividade
  ) {
    return (
      <main className="px-4 py-8">
        <div className="mx-auto max-w-4xl rounded-xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
          {
            mensagemErro ??
            "Atividade não encontrada."
          }
        </div>
      </main>
    );
  }

  /* Exibe o feedback já enviado somente para consulta. */
  if (
    feedbackExistente
  ) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section className="mx-auto max-w-4xl">
          <button
            type="button"
            onClick={() => {
              navigate(
                "/aluno/painel",
              );
            }}
            className="mb-6 min-h-11 text-sm font-semibold text-gray-600 hover:text-indigo-700"
          >
            ← Voltar para Minhas Atividades
          </button>

          <header className="rounded-xl border border-emerald-200 bg-emerald-50 p-7">
            <div className="flex flex-wrap gap-2">
              <AtipicidadeBadge
                atipicidade={
                  atividade.atipicidade
                }
              />

              <span role="status" className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                Feedback enviado
              </span>

              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                Somente leitura
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-bold text-emerald-950">
              Seu feedback
            </h1>

            <p className="mt-2 text-emerald-800">
              {
                atividade.titulo
              }
            </p>

            <p className="mt-4 text-sm leading-6 text-emerald-800">
              Este feedback já foi enviado e não pode mais ser alterado.
            </p>
          </header>

          <section className="mt-6 space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div>
              <p className="text-sm font-semibold text-gray-500">
                Como você se sentiu?
              </p>

              <p className="mt-1 font-semibold text-gray-900">
                {
                  ROTULO_SENTIMENTO[
                    feedbackExistente.sentimento
                  ]
                }
              </p>
            </div>

            <div className="border-t border-gray-100 pt-4">
              <p className="text-sm font-semibold text-gray-500">
                Você precisou de ajuda?
              </p>

              <p className="mt-1 font-semibold text-gray-900">
                {
                  ROTULO_AJUDA[
                    feedbackExistente.nivelAjuda
                  ]
                }
              </p>
            </div>

            <div className="border-t border-gray-100 pt-4">
              <p className="text-sm font-semibold text-gray-500">
                O que ajudou?
              </p>

              <div className="mt-2 flex flex-wrap gap-2">
                {feedbackExistente.recursosAjudaram.map(
                  (
                    recurso,
                  ) => (
                    <span
                      key={
                        recurso
                      }
                      className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700"
                    >
                      {
                        ROTULO_RECURSO[
                          recurso
                        ]
                      }
                    </span>
                  ),
                )}
              </div>
            </div>

            <div className="border-t border-gray-100 pt-4">
              <p className="text-sm font-semibold text-gray-500">
                Comentário
              </p>

              <p className="mt-2 whitespace-pre-wrap leading-7 text-gray-800">
                {feedbackExistente.comentario ||
                  "Nenhum comentário adicional."}
              </p>
            </div>
          </section>

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            {/* Botão permite consultar a atividade relacionada. */}
            <button
              type="button"
              onClick={() => {
                navigate(
                  `/aluno/aplicacoes/${id}/executar`,
                );
              }}
              className="min-h-11 rounded-lg border border-indigo-300 bg-white px-5 py-2 font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Ver Atividade
            </button>

            <button
              type="button"
              onClick={() => {
                navigate(
                  "/aluno/painel",
                );
              }}
              className="min-h-11 rounded-lg bg-indigo-600 px-5 py-2 font-semibold text-white"
            >
              Voltar ao Painel
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (
    !atividadeConcluida
  ) {
    return (
      <main className="px-4 py-8">
        <section className="mx-auto max-w-4xl rounded-xl border border-amber-200 bg-amber-50 p-8 text-center">
          <h1 className="text-xl font-bold text-amber-950">
            Conclua a atividade primeiro
          </h1>

          <button
            type="button"
            onClick={() => {
              navigate(
                `/aluno/aplicacoes/${id}/executar`,
              );
            }}
            className="mt-5 rounded-lg bg-amber-700 px-5 py-2 text-white"
          >
            Continuar Atividade
          </button>
        </section>
      </main>
    );
  }

  const formularioCompleto =
    Boolean(
      sentimento,
    ) &&
    Boolean(
      nivelAjuda,
    ) &&
    recursosSelecionados.length >
      0;

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-4xl">
        <header className="rounded-xl border border-gray-200 bg-white p-7">
          <AtipicidadeBadge
            atipicidade={
              atividade.atipicidade
            }
          />

          <p role="status">Atividade concluída. O feedback é opcional.</p>
          <button type="button" className="min-h-11 underline" onClick={() => navigate("/aluno/painel")}>Ir para minhas atividades</button>
          <h1 className="mt-4 text-3xl font-bold text-gray-900">
            Como foi a atividade?
          </h1>

          <p className="mt-2 text-gray-600">
            {
              atividade.titulo
            }
          </p>
        </header>

        <div className="mt-6 space-y-6">
          <section aria-labelledby="pergunta-sentimento" aria-describedby={mensagemErro ? "erro-feedback" : undefined} className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 id="pergunta-sentimento" className="text-xl font-bold">
              1. Como você se sentiu?
            </h2>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {OPCOES_SENTIMENTO.map(
                (
                  opcao,
                ) => (
                  <button aria-pressed={sentimento === opcao.valor}
                    key={
                      opcao.valor
                    }
                    type="button"
                    onClick={() => {
                      setSentimento(
                        opcao.valor,
                      );
                    }}
                    className={[
                      "rounded-xl border p-4",

                      sentimento ===
                      opcao.valor
                        ? "border-indigo-600 bg-indigo-50"
                        : "border-gray-200",
                    ].join(
                      " ",
                    )}
                  >
                      {sentimento === opcao.valor && <span aria-hidden="true">✓ </span>}
                    <span className="block text-4xl">
                      {
                        opcao.emoji
                      }
                    </span>

                    <span className="mt-2 block font-semibold">
                      {
                        opcao.rotulo
                      }
                    </span>
                  </button>
                ),
              )}
            </div>
          </section>

          <section aria-labelledby="pergunta-ajuda" aria-describedby={mensagemErro ? "erro-feedback" : undefined} className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 id="pergunta-ajuda" className="text-xl font-bold">
              2. Você precisou de ajuda?
            </h2>

            <div className="mt-5 grid gap-3 md:grid-cols-3">
              {OPCOES_AJUDA.map(
                (
                  opcao,
                ) => (
                  <button aria-pressed={nivelAjuda === opcao.valor}
                    key={
                      opcao.valor
                    }
                    type="button"
                    onClick={() => {
                      setNivelAjuda(
                        opcao.valor,
                      );
                    }}
                    className={[
                      "rounded-xl border p-4 font-semibold",

                      nivelAjuda ===
                      opcao.valor
                        ? "border-indigo-600 bg-indigo-50"
                        : "border-gray-200",
                    ].join(
                      " ",
                    )}
                  >
                      {nivelAjuda === opcao.valor && <span aria-hidden="true">✓ </span>}
                    {
                      opcao.rotulo
                    }
                  </button>
                ),
              )}
            </div>
          </section>

          <section aria-labelledby="pergunta-recursos" aria-describedby={mensagemErro ? "erro-feedback" : undefined} className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 id="pergunta-recursos" className="text-xl font-bold">
              3. O que mais ajudou você?
            </h2>

            <div className="mt-5 flex flex-wrap gap-3">
              {OPCOES_RECURSOS.map(
                (
                  opcao,
                ) => {
                  const selecionado =
                    recursosSelecionados.includes(
                      opcao.valor,
                    );

                  return (
                    <button aria-pressed={selecionado}
                      key={
                        opcao.valor
                      }
                      type="button"
                      onClick={() => {
                        handleAlternarRecurso(
                          opcao.valor,
                        );
                      }}
                      className={[
                        "rounded-xl border px-4 py-2.5 text-sm font-semibold",

                        selecionado
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-gray-300 bg-white text-gray-700",
                      ].join(
                        " ",
                      )}
                    >
                      {selecionado
                        ? "✓ "
                        : ""}
                      {
                        opcao.rotulo
                      }
                    </button>
                  );
                },
              )}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="text-xl font-bold" id="pergunta-comentario">
              4. Quer contar mais alguma coisa?
            </h2>

            <textarea aria-labelledby="pergunta-comentario" aria-describedby={mensagemErro ? "erro-feedback" : undefined}
              value={
                comentario
              }
              onChange={(
                event,
              ) => {
                setComentario(
                  event.target.value.slice(
                    0,
                    500,
                  ),
                );
              }}
              maxLength={500}
              rows={5}
              className="mt-5 w-full rounded-xl border border-gray-300 p-4"
              placeholder="Comentário opcional..."
            />
          </section>

          {mensagemErro && (
            <div id="erro-feedback" role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
              {
                mensagemErro
              }
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                void handleEnviarFeedback();
              }}
              disabled={
                !formularioCompleto ||
                isSending
              }
              className="min-h-12 rounded-lg bg-indigo-600 px-7 py-3 font-semibold text-white disabled:bg-gray-300"
            >
              {isSending
                ? "Enviando..."
                : "Enviar Feedback"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
