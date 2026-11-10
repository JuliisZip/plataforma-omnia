/*
 * Página utilizada pelo professor para corrigir uma atividade após uma solicitação da curadoria. Exibe os critérios apontados, permite editar o conteúdo, exige a descrição das alterações realizadas e reenviar a atividade para nova validação.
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
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getAtividadeById,
} from "../../services/atividadeService";

import {
  getSolicitacaoAjustesProfessor,
  reenviarAtividadeAjustada,
} from "../../services/curadoriaService";

import type {
  AtividadeDetalhada,
} from "../../types/atividade.types";

import type {
  CriterioValidacaoId,
  SolicitacaoAjustesProfessor,
} from "../../types/curadoria.types";

type RespostasProfessor =
  Partial<
    Record<
      CriterioValidacaoId,
      string
    >
  >;

type ErrosRespostas =
  Partial<
    Record<
      CriterioValidacaoId,
      string
    >
  >;

/* Converte texto em lista */
function converterTextoEmLista(
  texto: string,
): string[] {
  return texto
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

/* Página de correção da atividade */
export function AjustarAtividadePage() {
  useTituloPagina(
    "Corrigir Atividade",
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
    useState<AtividadeDetalhada | null>(
      null,
    );

  const [
    solicitacao,
    setSolicitacao,
  ] =
    useState<SolicitacaoAjustesProfessor | null>(
      null,
    );

  const [
    descricao,
    setDescricao,
  ] = useState("");

  const [
    objetivos,
    setObjetivos,
  ] = useState("");

  const [
    instrucoes,
    setInstrucoes,
  ] = useState("");

  const [
    respostas,
    setRespostas,
  ] =
    useState<RespostasProfessor>(
      {},
    );

  const [
    errosRespostas,
    setErrosRespostas,
  ] =
    useState<ErrosRespostas>(
      {},
    );

  const [
    erroConteudo,
    setErroConteudo,
  ] = useState("");

  const [
    erroEnvio,
    setErroEnvio,
  ] = useState("");

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);

  const [
    isSubmitting,
    setIsSubmitting,
  ] = useState(false);

  const [
    hasError,
    setHasError,
  ] = useState(false);

  /* Carrega atividade e solicitação de ajustes */
  const carregarDados =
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
          solicitacaoResultado,
        ] = await Promise.all([
          getAtividadeById(id),

          getSolicitacaoAjustesProfessor(
            id,
          ),
        ]);

        setAtividade(
          atividadeResultado,
        );

        setSolicitacao(
          solicitacaoResultado,
        );

        setDescricao(
          atividadeResultado.descricao,
        );

        setObjetivos(
          atividadeResultado
            .objetivosAprendizagem
            .join("\n"),
        );

        setInstrucoes(
          atividadeResultado
            .instrucoesAplicacao
            .join("\n"),
        );

        if (
          solicitacaoResultado
        ) {
          const respostasIniciais:
            RespostasProfessor =
              {};

          solicitacaoResultado
            .criteriosPendentes
            .forEach(
              (criterio) => {
                respostasIniciais[
                  criterio.criterioId
                ] = "";
              },
            );

          setRespostas(
            respostasIniciais,
          );
        }
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    }, [id]);

  /* Carrega dados ao abrir a página */
  useEffect(() => {
    void carregarDados();
  }, [carregarDados]);

  /* Atualiza resposta de um ajuste */
  function atualizarResposta(
    criterioId:
      CriterioValidacaoId,

    valor: string,
  ) {
    setRespostas(
      (estadoAtual) => ({
        ...estadoAtual,

        [criterioId]:
          valor,
      }),
    );

    if (valor.trim()) {
      setErrosRespostas(
        (errosAtuais) => ({
          ...errosAtuais,

          [criterioId]:
            undefined,
        }),
      );
    }
  }

  /* Valida formulário */
  function validarFormulario():
    boolean {
    if (!solicitacao) {
      return false;
    }

    const objetivosLista =
      converterTextoEmLista(
        objetivos,
      );

    const instrucoesLista =
      converterTextoEmLista(
        instrucoes,
      );

    if (
      !descricao.trim() ||
      objetivosLista.length ===
        0 ||
      instrucoesLista.length ===
        0
    ) {
      setErroConteudo(
        "Preencha a descrição, os objetivos e as instruções da atividade.",
      );

      return false;
    }

    setErroConteudo("");

    const novosErros:
      ErrosRespostas = {};

    let primeiroErro:
      CriterioValidacaoId | null =
        null;

    solicitacao.criteriosPendentes.forEach(
      (criterio) => {
        const resposta =
          respostas[
            criterio.criterioId
          ]?.trim();

        if (!resposta) {
          novosErros[
            criterio.criterioId
          ] =
            "Descreva obrigatoriamente o que foi alterado para este critério.";

          if (!primeiroErro) {
            primeiroErro =
              criterio.criterioId;
          }
        }
      },
    );

    setErrosRespostas(
      novosErros,
    );

    if (primeiroErro) {
      document
        .getElementById(
          `resposta-${primeiroErro}`,
        )
        ?.focus();

      return false;
    }

    return true;
  }

  /* Reenvia atividade corrigida */
  async function handleReenviar() {
    if (
      !id ||
      !atividade ||
      !solicitacao
    ) {
      return;
    }

    if (!validarFormulario()) {
      return;
    }

    try {
      setIsSubmitting(true);
      setErroEnvio("");

      await reenviarAtividadeAjustada({
        atividadeId: id,

        professorNome:
          "Ana Martins",

        respostasAjustes:
          solicitacao.criteriosPendentes.map(
            (criterio) => ({
              criterioId:
                criterio.criterioId,

              titulo:
                criterio.titulo,

              resposta:
                respostas[
                  criterio.criterioId
                ]?.trim() ??
                "",
            }),
          ),

        conteudoAtualizado: {
          descricao:
            descricao.trim(),

          objetivosAprendizagem:
            converterTextoEmLista(
              objetivos,
            ),

          instrucoesAplicacao:
            converterTextoEmLista(
              instrucoes,
            ),
        },
      });

      navigate(
        "/professor/atividades",
        {
          state: {
            mensagem:
              "Atividade reenviada para validação.",
          },
        },
      );
    } catch {
      setErroEnvio(
        "Não foi possível reenviar a atividade. Verifique os campos e tente novamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-6xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando ajustes solicitados...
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

          {/* Botão para voltar às atividades */}
          <button
            type="button"
            onClick={() => {
              navigate(
                "/professor/atividades",
              );
            }}
            className="mt-6 rounded-lg bg-red-700 px-5 py-3 font-semibold text-white"
          >
            Voltar para Minhas Atividades
          </button>
        </section>
      </main>
    );
  }

  if (!solicitacao) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section className="mx-auto max-w-6xl rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-gray-900">
            Nenhum ajuste pendente
          </h1>

          <p className="mt-2 text-gray-600">
            Esta atividade não possui uma solicitação de ajustes aguardando resposta.
          </p>

          {/* Botão para ver detalhes da atividade */}
          <button
            type="button"
            onClick={() => {
              navigate(
                `/professor/atividades/${atividade.id}`,
              );
            }}
            className="mt-6 rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            Ver Detalhes da Atividade
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Botão para voltar às atividades */}
        <button
          type="button"
          onClick={() => {
            navigate(
              "/professor/atividades",
            );
          }}
          className="mb-6 min-h-11 text-sm font-semibold text-gray-600 hover:text-indigo-700"
        >
          ← Voltar para Minhas Atividades
        </button>

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Corrigir e Reenviar Atividade
          </h1>

          <p className="mt-2 max-w-3xl text-gray-600">
            Atualize o conteúdo da atividade e informe o que foi alterado para cada critério apontado pela curadoria.
          </p>
        </header>

        <section className="mb-8 rounded-xl border border-amber-300 bg-amber-50 p-6">
          <h2 className="text-xl font-bold text-amber-950">
            Ajustes Solicitados
          </h2>

          <p className="mt-2 text-sm text-amber-900">
            Foram identificados{" "}
            <strong>
              {
                solicitacao
                  .criteriosPendentes
                  .length
              }
            </strong>{" "}
            critérios que precisam de correção.
          </p>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-900">
              Conteúdo Atualizado
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              Altere o conteúdo da atividade conforme os apontamentos recebidos.
            </p>

            <div className="mt-6 space-y-6">
              <div>
                <label
                  htmlFor="descricao-atividade"
                  className="block text-sm font-semibold text-gray-800"
                >
                  Descrição da Atividade
                  <span className="ml-1 text-red-600">
                    *
                  </span>
                </label>

                <textarea
                  id="descricao-atividade"
                  rows={7}
                  value={descricao}
                  onChange={(event) => {
                    setDescricao(
                      event.target.value,
                    );

                    if (
                      event.target.value
                        .trim()
                    ) {
                      setErroConteudo(
                        "",
                      );
                    }
                  }}
                  className="mt-2 w-full resize-y rounded-lg border border-gray-300 p-3 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </div>

              <div>
                <label
                  htmlFor="objetivos-atividade"
                  className="block text-sm font-semibold text-gray-800"
                >
                  Objetivos de Aprendizagem
                  <span className="ml-1 text-red-600">
                    *
                  </span>
                </label>

                <p className="mt-1 text-xs text-gray-500">
                  Escreva um objetivo por linha.
                </p>

                <textarea
                  id="objetivos-atividade"
                  rows={7}
                  value={objetivos}
                  onChange={(event) => {
                    setObjetivos(
                      event.target.value,
                    );

                    if (
                      event.target.value
                        .trim()
                    ) {
                      setErroConteudo(
                        "",
                      );
                    }
                  }}
                  className="mt-2 w-full resize-y rounded-lg border border-gray-300 p-3 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </div>

              <div>
                <label
                  htmlFor="instrucoes-atividade"
                  className="block text-sm font-semibold text-gray-800"
                >
                  Instruções de Aplicação
                  <span className="ml-1 text-red-600">
                    *
                  </span>
                </label>

                <p className="mt-1 text-xs text-gray-500">
                  Escreva uma instrução por linha.
                </p>

                <textarea
                  id="instrucoes-atividade"
                  rows={9}
                  value={instrucoes}
                  onChange={(event) => {
                    setInstrucoes(
                      event.target.value,
                    );

                    if (
                      event.target.value
                        .trim()
                    ) {
                      setErroConteudo(
                        "",
                      );
                    }
                  }}
                  className="mt-2 w-full resize-y rounded-lg border border-gray-300 p-3 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </div>

              {erroConteudo && (
                <p
                  className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700"
                  role="alert"
                >
                  {erroConteudo}
                </p>
              )}
            </div>
          </section>

          <aside className="lg:sticky lg:top-24">
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-gray-900">
                Respostas à Curadoria
              </h2>

              <p className="mt-2 text-sm leading-6 text-gray-600">
                Explique obrigatoriamente o que foi alterado em cada ponto.
              </p>

              <div className="mt-6 space-y-5">
                {solicitacao.criteriosPendentes.map(
                  (criterio) => {
                    const erro =
                      errosRespostas[
                        criterio.criterioId
                      ];

                    return (
                      <section
                        key={
                          criterio.criterioId
                        }
                        className="rounded-xl border border-amber-200 bg-amber-50 p-4"
                      >
                        <h3 className="font-semibold text-gray-900">
                          {
                            criterio.titulo
                          }
                        </h3>

                        <div className="mt-3 rounded-lg bg-white p-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            Parecer da Curadoria
                          </p>

                          <p className="mt-2 text-sm leading-6 text-gray-700">
                            {
                              criterio.parecer
                            }
                          </p>
                        </div>

                        <label
                          htmlFor={`resposta-${criterio.criterioId}`}
                          className="mt-4 block text-sm font-semibold text-gray-800"
                        >
                          O que foi alterado?
                          <span className="ml-1 text-red-600">
                            *
                          </span>
                        </label>

                        <textarea
                          id={`resposta-${criterio.criterioId}`}
                          rows={5}
                          maxLength={1000}
                          value={
                            respostas[
                              criterio.criterioId
                            ] ?? ""
                          }
                          onChange={(event) => {
                            atualizarResposta(
                              criterio.criterioId,
                              event.target.value,
                            );
                          }}
                          placeholder="Descreva exatamente onde e como este ponto foi corrigido."
                          aria-invalid={
                            Boolean(erro)
                          }
                          className={[
                            "mt-2 w-full resize-y rounded-lg border p-3 text-sm",
                            "focus:outline-none focus:ring-2",

                            erro
                              ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                              : "border-gray-300 focus:border-indigo-500 focus:ring-indigo-200",
                          ].join(" ")}
                        />

                        {erro && (
                          <p
                            className="mt-2 text-sm font-medium text-red-600"
                            role="alert"
                          >
                            {erro}
                          </p>
                        )}

                        <p className="mt-1 text-right text-xs text-gray-500">
                          {
                            respostas[
                              criterio.criterioId
                            ]?.length ?? 0
                          }
                          /1000
                        </p>
                      </section>
                    );
                  },
                )}
              </div>

              {erroEnvio && (
                <p
                  className="mt-5 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700"
                  role="alert"
                >
                  {erroEnvio}
                </p>
              )}

              {/* Botão para reenviar atividade */}
              <button
                type="button"
                onClick={() => {
                  void handleReenviar();
                }}
                disabled={isSubmitting}
                className="mt-6 min-h-12 w-full rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? "Reenviando..."
                  : "Reenviar para Validação"}
              </button>

              <p className="mt-4 text-xs leading-5 text-gray-500">
                Após o reenvio, a atividade voltará para a Fila de Curadoria.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}