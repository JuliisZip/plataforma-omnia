/*
 * Página de alunos em acompanhamento.
 *
 * Esta página apresenta somente os alunos que foram
 * marcados pelo professor como "Em acompanhamento".
 *
 * Os alunos são organizados por turma para manter
 * a mesma lógica utilizada na Gestão de Turmas.
 *
 * A página permite:
 * - consultar os alunos acompanhados;
 * - identificar a turma de cada aluno;
 * - visualizar sua neurodivergência;
 * - acessar diretamente os detalhes do aluno.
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
  getAlunosEmAcompanhamento,
} from "../../services/turmaService";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import type {
  AlunoComTurma,
} from "../../services/turmaService";

/*
 * Representa uma turma contendo somente
 * seus alunos em acompanhamento.
 */
interface GrupoAcompanhamento {
  turmaId: string;
  turmaNome: string;
  alunos: AlunoComTurma[];
}

/*
 * Página responsável pela listagem dos
 * alunos acompanhados pelo professor.
 */
export function AlunosAcompanhamentoPage() {
  useTituloPagina(
    "Alunos em Acompanhamento",
  );

  const navigate =
    useNavigate();

  const [
    alunos,
    setAlunos,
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
   * Carrega somente os alunos que possuem
   * a marcação "Em acompanhamento".
   */
  const carregarAlunos =
    useCallback(
      async () => {
        try {
          setIsLoading(
            true,
          );

          setHasError(
            false,
          );

          const resultado =
            await getAlunosEmAcompanhamento();

          setAlunos(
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

  /*
   * Carrega os alunos ao abrir a página.
   */
  useEffect(() => {
    void carregarAlunos();
  }, [
    carregarAlunos,
  ]);

  /*
   * Agrupa os alunos acompanhados pela turma
   * à qual cada um pertence.
   */
  const grupos =
    useMemo<
      GrupoAcompanhamento[]
    >(
      () => {
        const mapa =
          new Map<
            string,
            GrupoAcompanhamento
          >();

        alunos.forEach(
          (
            item,
          ) => {
            const grupoExistente =
              mapa.get(
                item.turma.id,
              );

            if (
              grupoExistente
            ) {
              grupoExistente.alunos.push(
                item,
              );

              return;
            }

            mapa.set(
              item.turma.id,
              {
                turmaId:
                  item.turma.id,

                turmaNome:
                  item.turma.nome,

                alunos: [
                  item,
                ],
              },
            );
          },
        );

        return Array.from(
          mapa.values(),
        );
      },
      [
        alunos,
      ],
    );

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
          Carregando alunos em acompanhamento...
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
            Não foi possível carregar os alunos
          </h1>

          <p className="mt-2 text-red-700">
            Tente carregar os dados novamente.
          </p>

          {/* Botão tenta carregar novamente os alunos acompanhados. */}
          <button
            type="button"
            onClick={() => {
              void carregarAlunos();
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

        {/* Botão retorna ao Dashboard do professor. */}
        <button
          type="button"
          onClick={() => {
            navigate(
              "/professor/painel",
            );
          }}
          className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
        >
          ← Painel do Professor
        </button>

        {/* Cabeçalho identifica a área de acompanhamento. */}
        <header className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
              Acompanhamento
            </p>

            <h1 className="mt-1 text-3xl font-bold text-gray-900">
              Alunos em Acompanhamento
            </h1>

            <p className="mt-2 max-w-2xl text-gray-600">
              Consulte os alunos que foram marcados para acompanhamento individual.
            </p>
          </div>

          {/* Contador apresenta somente alunos efetivamente acompanhados. */}
          <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Total
            </p>

            <p className="mt-1 text-2xl font-bold text-gray-900">
              {alunos.length}
            </p>

            <p className="text-sm text-gray-500">
              {alunos.length ===
              1
                ? "aluno"
                : "alunos"}
            </p>
          </div>
        </header>

        {alunos.length ===
        0 ? (
          /*
           * Estado vazio apresentado quando nenhum
           * aluno está marcado para acompanhamento.
           */
          <section className="mt-8 rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <div
              className="text-4xl"
              aria-hidden="true"
            >
              👤
            </div>

            <h2 className="mt-4 text-xl font-bold text-gray-900">
              Nenhum aluno em acompanhamento
            </h2>

            <p className="mx-auto mt-2 max-w-xl text-gray-600">
              Para adicionar um aluno, acesse uma turma, abra os detalhes do aluno e marque a opção "Aluno em acompanhamento".
            </p>

            {/* Botão direciona para a Gestão de Turmas. */}
            <button
              type="button"
              onClick={() => {
                navigate(
                  "/professor/turmas",
                );
              }}
              className="mt-6 min-h-11 rounded-lg bg-indigo-600 px-5 py-2 font-semibold text-white transition hover:bg-indigo-700"
            >
              Ir para Minhas Turmas
            </button>
          </section>
        ) : (
          /*
           * Cada bloco representa uma turma que possui
           * pelo menos um aluno em acompanhamento.
           */
          <div className="mt-8 space-y-6">
            {grupos.map(
              (
                grupo,
              ) => (
                <section
                  key={
                    grupo.turmaId
                  }
                  className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
                >
                  {/* Cabeçalho identifica a turma. */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-5">
                    <div>
                      <h2 className="text-xl font-bold text-gray-900">
                        {
                          grupo.turmaNome
                        }
                      </h2>

                      <p className="mt-1 text-sm text-gray-600">
                        {
                          grupo.alunos.length
                        }{" "}
                        {grupo.alunos.length ===
                        1
                          ? "aluno em acompanhamento"
                          : "alunos em acompanhamento"}
                      </p>
                    </div>

                    {/* Botão abre a turma completa. */}
                    <button
                      type="button"
                      onClick={() => {
                        navigate(
                          `/professor/turmas/${grupo.turmaId}`,
                        );
                      }}
                      className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
                    >
                      Ver turma
                    </button>
                  </div>

                  {/* Lista apresenta os alunos acompanhados desta turma. */}
                  <div className="divide-y divide-gray-100">
                    {grupo.alunos.map(
                      (
                        item,
                      ) => (
                        <article
                          key={
                            item.aluno.id
                          }
                          className="flex flex-col gap-4 py-5 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-4">
                            <div
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-lg"
                              aria-hidden="true"
                            >
                              👤
                            </div>

                            <div className="min-w-0">
                              <h3 className="truncate font-bold text-gray-900">
                                {
                                  item.aluno.nome
                                }
                              </h3>

                              <p className="mt-1 text-sm text-gray-500">
                                {
                                  item.turma.nome
                                }
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            {/* Badge mantém as mesmas cores das neurodivergências do sistema. */}
                            <AtipicidadeBadge
                              atipicidade={
                                item.aluno.atipicidade
                              }
                            />

                            {/* Botão abre diretamente os detalhes do aluno. */}
                            <button
                              type="button"
                              onClick={() => {
                                navigate(
                                  `/professor/turmas/${item.turma.id}/alunos/${item.aluno.id}`,
                                );
                              }}
                              className="min-h-10 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              Ver aluno
                            </button>
                          </div>
                        </article>
                      ),
                    )}
                  </div>
                </section>
              ),
            )}
          </div>
        )}
      </section>
    </main>
  );
}