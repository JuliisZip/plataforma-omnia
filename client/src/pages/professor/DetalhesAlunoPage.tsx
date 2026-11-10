/*
 * Página de detalhes de um aluno.
 *
 * Esta página permite ao professor:
 * - consultar os dados principais do aluno;
 * - visualizar sua matrícula;
 * - visualizar a turma à qual ele pertence;
 * - identificar sua neurodivergência;
 * - marcar ou desmarcar o aluno para acompanhamento;
 * - visualizar um resumo da área de atividades.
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
  atualizarAcompanhamentoAluno,
  getAlunoPorId,
} from "../../services/turmaService";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import type {
  AlunoComTurma,
} from "../../services/turmaService";

export function DetalhesAlunoPage() {
  useTituloPagina(
    "Detalhes do Aluno",
  );

  const navigate =
    useNavigate();

  const {
    id: turmaId,
    alunoId,
  } =
    useParams<{
      id: string;
      alunoId: string;
    }>();

  const [
    dadosAluno,
    setDadosAluno,
  ] =
    useState<
      AlunoComTurma | null
    >(null);

  const [
    isLoading,
    setIsLoading,
  ] =
    useState(true);

  const [
    isSaving,
    setIsSaving,
  ] =
    useState(false);

  const [
    hasError,
    setHasError,
  ] =
    useState(false);

  const [
    mensagem,
    setMensagem,
  ] =
    useState<string | null>(
      null,
    );

  /*
   * Carrega o aluno indicado pela rota.
   */
  const carregarAluno =
    useCallback(
      async () => {
        if (
          !alunoId ||
          !turmaId
        ) {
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

          const resultado =
            await getAlunoPorId(
              alunoId,
              turmaId,
            );

          if (
            !resultado ||
            resultado.turma.id !==
              turmaId
          ) {
            setDadosAluno(
              null,
            );

            setHasError(
              true,
            );

            return;
          }

          setDadosAluno(
            resultado,
          );
        } catch {
          setDadosAluno(
            null,
          );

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
        alunoId,
        turmaId,
      ],
    );

  useEffect(() => {
    void carregarAluno();
  }, [
    carregarAluno,
  ]);

  /*
   * Marca ou desmarca o aluno para acompanhamento.
   */
  async function alterarAcompanhamento(
    novoValor:
      boolean,
  ) {
    if (!dadosAluno) {
      return;
    }

    try {
      setIsSaving(
        true,
      );

      setMensagem(
        null,
      );

      const resultado =
        await atualizarAcompanhamentoAluno(
          dadosAluno.aluno.id,
          novoValor,
          dadosAluno.turma.id,
        );

      if (!resultado) {
        setMensagem(
          "Não foi possível atualizar o acompanhamento.",
        );

        return;
      }

      setDadosAluno(
        resultado,
      );

      setMensagem(
        novoValor
          ? "Aluno adicionado ao acompanhamento."
          : "Aluno removido do acompanhamento.",
      );
    } catch {
      setMensagem(
        "Não foi possível atualizar o acompanhamento.",
      );
    } finally {
      setIsSaving(
        false,
      );
    }
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-7xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando aluno...
        </div>
      </main>
    );
  }

  if (
    hasError ||
    !dadosAluno
  ) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section
          className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar o aluno
          </h1>

          <p className="mt-2 text-red-700">
            O aluno informado não foi encontrado nesta turma.
          </p>

          <button
            type="button"
            onClick={() => {
              navigate(
                "/professor/turmas",
              );
            }}
            className="mt-5 min-h-11 rounded-lg border border-red-300 bg-white px-5 py-2 font-semibold text-red-700 transition hover:bg-red-100"
          >
            Voltar para Minhas Turmas
          </button>
        </section>
      </main>
    );
  }

  const {
    aluno,
    turma,
  } =
    dadosAluno;

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">

        <button
          type="button"
          onClick={() => {
            navigate(
              `/professor/turmas/${turma.id}`,
            );
          }}
          className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
        >
          ← {turma.nome}
        </button>

        {/* Cabeçalho apresenta nome, matrícula, turma e neurodivergência. */}
        <header className="mt-5 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-2xl"
                aria-hidden="true"
              >
                👤
              </div>

              <div className="min-w-0">
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
                  Aluno
                </p>

                <h1 className="mt-1 truncate text-3xl font-bold text-gray-900">
                  {aluno.nome}
                </h1>

                {/* Matrícula aparece imediatamente abaixo do nome. */}
                <p className="mt-1 text-sm font-medium text-gray-500">
                  Matrícula:{" "}
                  {aluno.matricula ??
                    "Não informada"}
                </p>

                {/* Nome completo da turma sem repetição da série. */}
                <p className="mt-1 text-gray-600">
                  {turma.nome}
                </p>
              </div>
            </div>

            <AtipicidadeBadge
              atipicidade={
                aluno.atipicidade
              }
            />
          </div>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">

          <section
            className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
            aria-labelledby="titulo-acompanhamento"
          >
            <h2
              id="titulo-acompanhamento"
              className="text-xl font-bold text-gray-900"
            >
              Acompanhamento
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-600">
              Marque esta opção para destacar o aluno nos acompanhamentos do professor.
            </p>

            <label className="mt-6 flex cursor-pointer items-start gap-4 rounded-xl border border-gray-200 p-4 transition hover:bg-gray-50">
              <input
                type="checkbox"
                checked={
                  aluno.emAcompanhamento
                }
                disabled={
                  isSaving
                }
                onChange={(
                  event,
                ) => {
                  void alterarAcompanhamento(
                    event.target.checked,
                  );
                }}
                className="mt-1 h-5 w-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />

              <span>
                <span className="block font-semibold text-gray-900">
                  Aluno em acompanhamento
                </span>

                <span className="mt-1 block text-sm text-gray-600">
                  O aluno aparecerá na área de acompanhamento do Dashboard Professor.
                </span>
              </span>
            </label>

            {isSaving && (
              <p
                className="mt-4 text-sm font-medium text-gray-500"
                role="status"
              >
                Salvando alteração...
              </p>
            )}

            {!isSaving &&
              mensagem && (
                <p
                  className="mt-4 text-sm font-medium text-indigo-700"
                  role="status"
                >
                  {mensagem}
                </p>
              )}

            <div className="mt-6 rounded-lg bg-gray-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Situação atual
              </p>

              <div className="mt-2 flex items-center gap-2">
                <span
                  className={[
                    "inline-block h-2.5 w-2.5 rounded-full",
                    aluno.emAcompanhamento
                      ? "bg-green-500"
                      : "bg-gray-300",
                  ].join(
                    " ",
                  )}
                  aria-hidden="true"
                />

                <span className="font-semibold text-gray-800">
                  {aluno.emAcompanhamento
                    ? "Em acompanhamento"
                    : "Sem acompanhamento"}
                </span>
              </div>
            </div>
          </section>

          <section
            className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
            aria-labelledby="titulo-atividades-aluno"
          >
            <h2
              id="titulo-atividades-aluno"
              className="text-xl font-bold text-gray-900"
            >
              Atividades
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-600">
              As atividades aplicadas a este aluno serão apresentadas aqui.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <p className="text-sm font-semibold text-gray-600">
                  Recebidas
                </p>

                <p className="mt-2 text-2xl font-bold text-gray-900">
                  —
                </p>
              </div>

              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <p className="text-sm font-semibold text-gray-600">
                  Em andamento
                </p>

                <p className="mt-2 text-2xl font-bold text-gray-900">
                  —
                </p>
              </div>

              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <p className="text-sm font-semibold text-gray-600">
                  Concluídas
                </p>

                <p className="mt-2 text-2xl font-bold text-gray-900">
                  —
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-lg border border-dashed border-gray-300 p-5">
              <p className="text-sm text-gray-600">
                O histórico será preenchido a partir das aplicações registradas pelo professor.
              </p>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
