import axios from 'axios';
/*
 * Página utilizada pelo professor para aplicar uma atividade validada.
 *
 * Permite escolher turma e alunos, definir período de disponibilização,
 * observações e notificação antes de enviar a aplicação.
 *
 * Uma atividade que já possui publicação não pode ser aplicada novamente.
 */

import {
  type FormEvent,
  useCallback,
  useEffect,
  useState,
} from "react";

import {

  useNavigate,
  useParams,
} from "react-router-dom";

import {
  deleteRascunhoAplicacao,
  getRascunhoAplicacao,saveRascunhoAplicacao,registrarEnvio,
} from "../../utils/rascunhoAplicacaoAtividade";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  applyAtividade,
  getAplicacaoAtividade,
  getAtividadeById,
} from "../../services/atividadeService";

import {
  getTurmas,getDestinatarios,
} from "../../services/turmaService";

import type {
  AplicarAtividadePayload,
  AtividadeDetalhada,
  TipoDestinatario,
} from "../../types/atividade.types";

import type {
  TurmaResumo,
} from "../../types/turma.types";

interface ErrosFormulario {
  turmaId?: string;
  alunos?: string;
  dataInicio?: string;
  dataEncerramento?: string;
}

export function AplicarAtividadePage() {
  useTituloPagina(
    "Aplicar Atividade",
  );

  const {
    id,
  } = useParams<{
    id: string;
  }>();

  const navigate =
    useNavigate();

  const rascunhoInicial = (id
      ? getRascunhoAplicacao(
          id,
        )
      : null);

  const [
    atividade,
    setAtividade,
  ] =
    useState<
      AtividadeDetalhada | null
    >(null);

  const [
    turmas,
    setTurmas,
  ] =
    useState<TurmaResumo[]>([]);

  const [
    jaPublicada,
    setJaPublicada,
  ] =
    useState(false);

  const [
    turmaId,
    setTurmaId,
  ] =
    useState(
      rascunhoInicial?.turmaId ??
        "",
    );

  const [
    tipoDestinatario,
    setTipoDestinatario,
  ] =
    useState<TipoDestinatario>(
      rascunhoInicial
        ?.tipoDestinatario ??
        "turma_completa",
    );

  const [
    alunosIds,
    setAlunosIds,
  ] =
    useState<string[]>(
      rascunhoInicial
        ?.alunosIds ?? [],
    );

  const [
    dataInicio,
    setDataInicio,
  ] =
    useState(
      rascunhoInicial
        ?.dataInicio ?? "",
    );

  const [
    dataEncerramento,
    setDataEncerramento,
  ] =
    useState(
      rascunhoInicial
        ?.dataEncerramento ?? "",
    );

  const [
    observacoes,
    setObservacoes,
  ] =
    useState(
      rascunhoInicial
        ?.observacoes ?? "",
    );

  const [
    enviarNotificacao,
    setEnviarNotificacao,
  ] =
    useState(
      rascunhoInicial
        ?.enviarNotificacao ??
        true,
    );

  const [
    erros,
    setErros,
  ] =
    useState<ErrosFormulario>(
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

  /*
   * Carrega:
   * - atividade;
   * - turmas;
   * - publicação existente.
   */
  const carregarDados =
    useCallback(
      async () => {
        if (!id) {
          setHasError(
            true,
          );

          setIsLoading(
            false,
          );

          return;
        }

        try {
          setIsLoading(
            true,
          );

          setHasError(
            false,
          );

          const [
            atividadeResultado,
            turmasResultado,
            aplicacaoExistente,
          ] =
            await Promise.all([
              getAtividadeById(
                id,
              ),

              getTurmas(),

              getAplicacaoAtividade(
                id,
              ),
            ]);

          setAtividade(
            atividadeResultado,
          );

          setTurmas(
            turmasResultado,
          );

          setJaPublicada(
            Boolean(
              aplicacaoExistente,
            ),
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
      [
        id,
      ],
    );

  useEffect(
    () => {
      void carregarDados();
    },
    [
      carregarDados,
    ],
  );

  const [lista,setLista]=useState<{turma:string,alunos:{id:string,nome:string}[]}|null>(null);
  useEffect(()=>{let atual=true;setLista(null);if(turmaId && tipoDestinatario==='alunos_especificos')getDestinatarios(turmaId).then(alunos=>{if(atual)setLista({turma:turmaId,alunos});}).catch(()=>{if(atual)setLista(null);});return ()=>{atual=false;};},[turmaId,tipoDestinatario]);
  const turmaSelecionada =
    turmas.find(
      (turma) =>
        turma.id ===
        turmaId,
    );

  function toggleAluno(
    alunoId: string,
  ) {
    setAlunosIds(
      (idsAtuais) =>
        idsAtuais.includes(
          alunoId,
        )
          ? idsAtuais.filter(
              (idAtual) =>
                idAtual !==
                alunoId,
            )
          : [
              ...idsAtuais,
              alunoId,
            ],
    );
  }

  function validarFormulario():
    boolean {
    const novosErros:
      ErrosFormulario = {};

    if (!turmaId) {
      novosErros.turmaId =
        "Selecione uma turma.";
    }

    if (
      tipoDestinatario ===
        "alunos_especificos" &&
      alunosIds.length === 0
    ) {
      novosErros.alunos =
        "Selecione pelo menos um aluno.";
    }

    if (!dataInicio) {
      novosErros.dataInicio =
        "Informe a data de início.";
    }

    if (!dataEncerramento) {
      novosErros.dataEncerramento =
        "Informe a data de encerramento.";
    }

    if (
      dataInicio &&
      dataEncerramento &&
      dataEncerramento <
        dataInicio
    ) {
      novosErros.dataEncerramento =
        "A data e hora de encerramento devem ser posteriores ao início.";
    }

    setErros(
      novosErros,
    );

    return (
      Object.keys(
        novosErros,
      ).length === 0
    );
  }

  async function handleSubmit(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !atividade ||
      jaPublicada ||
      !validarFormulario()
    ) {
      return;
    }

    const payload:
      AplicarAtividadePayload = {
        atividadeId:
          atividade.id,

        turmaId,

        tipoDestinatario,

        alunosIds:
          tipoDestinatario ===
          "alunos_especificos"
            ? alunosIds
            : [],

        dataInicio,

        dataEncerramento,

        observacoes:
          observacoes.trim() ||
          undefined,

        enviarNotificacao,
      };

    try {
      setIsSubmitting(
        true,
      );

      await applyAtividade(
        payload,
      );

      deleteRascunhoAplicacao(
        atividade.id,
      );

      registrarEnvio(payload,turmaSelecionada?.nome??'Turma selecionada');
      navigate(`/professor/atividades/${atividade.id}/aplicar/sucesso`);
    } catch (
      error
    ) {
      /*
       * Se outra ação já tiver publicado a atividade,
       * retornamos aos detalhes em vez de abrir o fluxo
       * de erro genérico.
       */
      if(axios.isCancel(error))return;
      if (
        error instanceof
          Error &&
        error.message ===
          "ATIVIDADE_JA_PUBLICADA"
      ) {
        navigate(
          `/professor/atividades/${atividade.id}`,
          {
            replace:
              true,
          },
        );

        return;
      }

      saveRascunhoAplicacao(payload);
      navigate(`/professor/atividades/${atividade.id}/aplicar/erro`);
    } finally {
      setIsSubmitting(
        false,
      );
    }
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-5xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando dados da atividade...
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
        <section className="mx-auto max-w-5xl rounded-xl border border-red-200 bg-red-50 p-8 text-center">
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar a atividade
          </h1>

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

  /*
   * Bloqueia acesso direto à página de aplicação
   * quando a atividade já foi publicada.
   */
  if (jaPublicada) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section className="mx-auto max-w-5xl rounded-xl border border-indigo-200 bg-indigo-50 p-8 text-center">
          <h1 className="text-xl font-bold text-indigo-950">
            Esta atividade já foi publicada
          </h1>

          <p className="mt-2 text-indigo-800">
            A atividade já foi disponibilizada e não pode ser aplicada novamente.
          </p>

          <button
            type="button"
            onClick={() => {
              navigate(
                `/professor/atividades/${atividade.id}`,
                {
                  replace:
                    true,
                },
              );
            }}
            className="mt-6 min-h-11 rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            Ver Publicação
          </button>
        </section>
      </main>
    );
  }

  if (
    atividade.status !==
    "validada"
  ) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section className="mx-auto max-w-5xl rounded-xl border border-amber-200 bg-amber-50 p-8 text-center">
          <h1 className="text-xl font-bold text-amber-900">
            Esta atividade ainda não pode ser aplicada
          </h1>

          <p className="mt-2 text-amber-800">
            Apenas atividades validadas podem ser disponibilizadas aos alunos.
          </p>

          <button
            type="button"
            onClick={() => {
              navigate(
                `/professor/atividades/${atividade.id}`,
              );
            }}
            className="mt-6 rounded-lg bg-amber-700 px-5 py-3 font-semibold text-white"
          >
            Voltar para Detalhes da Atividade
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <button
          type="button"
          onClick={() => {
            navigate(
              `/professor/atividades/${atividade.id}`,
            );
          }}
          className="mb-6 min-h-11 text-sm font-semibold text-gray-600 hover:text-indigo-700"
        >
          ← Voltar para Detalhes da Atividade
        </button>

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Aplicar Atividade
          </h1>

          <p className="mt-2 text-gray-600">
            Defina para quem e quando esta atividade ficará disponível.
          </p>
        </div>

        <section className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-indigo-600">
            Atividade Selecionada
          </p>

          <h2 className="mt-2 text-xl font-bold text-gray-900">
            {atividade.titulo}
          </h2>

          <p className="mt-2 text-sm text-gray-600">
            {atividade.disciplina}
            {" • "}
            {atividade.nivelEnsino}
            {" • "}
            {atividade.tempoEstimadoMinutos} minutos
          </p>
        </section>

        <form
          onSubmit={
            handleSubmit
          }
          className="space-y-6"
          noValidate
        >
          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-900">
              Destinatários
            </h2>

            <label
              htmlFor="turma"
              className="mt-6 block text-sm font-semibold text-gray-800"
            >
              Turma
            </label>

            <select
              id="turma"
              value={
                turmaId
              }
              onChange={(
                event,
              ) => {
                setTurmaId(
                  event.target.value,
                );

                setAlunosIds(
                  [],
                );
              }}
              className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-4"
            >
              <option value="">
                Selecione uma turma
              </option>

              {turmas.map(
                (turma) => (
                  <option
                    key={
                      turma.id
                    }
                    value={
                      turma.id
                    }
                  >
                    {turma.nome} —{" "}
                    {
                      turma.quantidadeAlunos
                    }{" "}
                    alunos
                  </option>
                ),
              )}
            </select>

            {erros.turmaId && (
              <p className="mt-2 text-sm text-red-600">
                {
                  erros.turmaId
                }
              </p>
            )}

            {turmaSelecionada && (
              <div className="mt-6 space-y-3">
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-4">
                  <input
                    type="radio"
                    name="destinatario"
                    checked={
                      tipoDestinatario ===
                      "turma_completa"
                    }
                    onChange={() => {
                      setTipoDestinatario(
                        "turma_completa",
                      );

                      setAlunosIds(
                        [],
                      );
                    }}
                  />

                  <span>
                    <strong>
                      Turma Completa
                    </strong>

                    <span className="mt-1 block text-sm text-gray-600">
                      Todos os alunos receberão a atividade.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-4">
                  <input
                    type="radio"
                    name="destinatario"
                    checked={
                      tipoDestinatario ===
                      "alunos_especificos"
                    }
                    onChange={() => {
                      setTipoDestinatario(
                        "alunos_especificos",
                      );
                    }}
                  />

                  <span>
                    <strong>
                      Alunos Específicos
                    </strong>

                    <span className="mt-1 block text-sm text-gray-600">
                      Escolha individualmente os alunos.
                    </span>
                  </span>
                </label>

                {tipoDestinatario ===
                  "alunos_especificos" && (
                  <div className="mt-4 rounded-lg bg-gray-50 p-4">
                    <p className="mb-3 text-sm font-semibold text-gray-800">
                      Selecione os alunos
                    </p>

                    <div className="space-y-2">
                      {(lista?.turma===turmaId?lista.alunos:[]).map(
                        (aluno) => (
                          <label
                            key={
                              aluno.id
                            }
                            className="flex cursor-pointer items-center gap-3 rounded-lg bg-white p-3"
                          >
                            <input
                              type="checkbox"
                              checked={alunosIds.includes(
                                aluno.id,
                              )}
                              onChange={() => {
                                toggleAluno(
                                  aluno.id,
                                );
                              }}
                            />

                            <span>
                              {
                                aluno.nome
                              }
                            </span>
                          </label>
                        ),
                      )}
                    </div>

                    {erros.alunos && (
                      <p className="mt-3 text-sm text-red-600">
                        {
                          erros.alunos
                        }
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-900">
              Período da Atividade
            </h2>

            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="data-inicio"
                  className="block text-sm font-semibold text-gray-800"
                >
                  Data e Hora de Início
                </label>

                <input
                  id="data-inicio"
                  type="datetime-local"
                  value={
                    dataInicio
                  }
                  onChange={(
                    event,
                  ) => {
                    setDataInicio(
                      event.target.value,
                    );
                  }}
                  className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4"
                />

                {erros.dataInicio && (
                  <p className="mt-2 text-sm text-red-600">
                    {
                      erros.dataInicio
                    }
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="data-encerramento"
                  className="block text-sm font-semibold text-gray-800"
                >
                  Data e Hora de Encerramento
                </label>

                <input
                  id="data-encerramento"
                  type="datetime-local"
                  value={
                    dataEncerramento
                  }
                  onChange={(
                    event,
                  ) => {
                    setDataEncerramento(
                      event.target.value,
                    );
                  }}
                  className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4"
                />

                {erros.dataEncerramento && (
                  <p className="mt-2 text-sm text-red-600">
                    {
                      erros.dataEncerramento
                    }
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-900">
              Orientações
            </h2>

            <label
              htmlFor="observacoes"
              className="mt-6 block text-sm font-semibold text-gray-800"
            >
              Observações para os Alunos
            </label>

            <textarea
              id="observacoes"
              rows={5}
              maxLength={500}
              value={
                observacoes
              }
              onChange={(
                event,
              ) => {
                setObservacoes(
                  event.target.value,
                );
              }}
              placeholder="Adicione orientações opcionais para a realização da atividade."
              className="mt-2 w-full resize-y rounded-lg border border-gray-300 p-4"
            />

            <p className="mt-1 text-right text-xs text-gray-500">
              {observacoes.length}/500
            </p>

            <label className="mt-6 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={
                  enviarNotificacao
                }
                onChange={(
                  event,
                ) => {
                  setEnviarNotificacao(
                    event.target.checked,
                  );
                }}
              />

              <span>
                <strong>
                  Notificar os alunos
                </strong>

                <span className="mt-1 block text-sm text-gray-600">
                  Enviar uma notificação quando a atividade for disponibilizada.
                </span>
              </span>
            </label>
          </section>

          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                navigate(
                  `/professor/atividades/${atividade.id}`,
                );
              }}
              className="min-h-11 rounded-lg border border-gray-300 bg-white px-6 py-3 font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={
                isSubmitting
              }
              className="min-h-11 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-400"
            >
              {isSubmitting
                ? "Aplicando..."
                : "Aplicar Atividade"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}