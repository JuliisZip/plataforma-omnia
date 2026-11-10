/*
 * Página de Gestão de Turmas do professor.
 *
 * Esta página organiza as turmas por série para facilitar
 * a localização dos alunos.
 *
 * Estrutura:
 * - série;
 * - quantidade de turmas;
 * - quantidade de alunos;
 * - turmas pertencentes à série.
 *
 * Os detalhes de cada turma serão exibidos em uma página
 * própria na próxima etapa.
 */

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import {
  getTurmasPorSerie,
} from "../../services/turmaService";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import type {
  SerieComTurmas,
} from "../../types/turma.types";

/*
 * Página principal da Gestão de Turmas.
 */
import { TurmaForm } from '../../components/professor/TurmaForm';

export function MinhasTurmasPage() {
  const [criando, setCriando] = useState(false);
  useTituloPagina(
    "Minhas Turmas",
  );

  const navigate =
    useNavigate();

  const [
    series,
    setSeries,
  ] =
    useState<
      SerieComTurmas[]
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
   * Carrega as turmas e organiza os dados por série.
   */
  const carregarTurmas =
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
            await getTurmasPorSerie();

          setSeries(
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
   * Carrega os dados ao abrir a página.
   */
  useEffect(() => {
    void carregarTurmas();
  }, [
    carregarTurmas,
  ]);

  /*
   * Exibe o carregamento inicial.
   */
  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-7xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando turmas...
        </div>
      </main>
    );
  }

  /*
   * Exibe uma mensagem caso os dados não possam ser carregados.
   */
  if (hasError) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section
          className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar as turmas
          </h1>

          <p className="mt-2 text-red-700">
            Tente carregar os dados novamente.
          </p>

          {/* Botão tenta carregar novamente as turmas. */}
          <button
            type="button"
            onClick={() => {
              void carregarTurmas();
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

        {/* Cabeçalho identifica a área de Gestão de Turmas. */}
        <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
              Gestão de Turmas
            </p>

            <h1 className="mt-1 text-3xl font-bold text-gray-900">
              Minhas Turmas
            </h1>

            <p className="mt-2 max-w-2xl text-gray-600">
              Consulte suas turmas e os alunos organizados por série.
            </p>
          </div>

          {/* Botão retorna ao Dashboard Professor. */}
          <button
            type="button"
            onClick={() => {
              navigate(
                "/professor/painel",
              );
            }}
            className="min-h-11 rounded-lg border border-gray-300 bg-white px-5 py-2 font-semibold text-gray-700 transition hover:bg-gray-50"
          >
            Voltar ao Painel
          </button>
        </header>

        <button type="button" onClick={() => setCriando(true)} className="mt-6 min-h-11 rounded-lg bg-indigo-700 px-5 py-2 font-semibold text-white">Nova turma</button>
        {criando && <TurmaForm onCancel={() => setCriando(false)} onSaved={async () => { setCriando(false); await carregarTurmas(); }} />}

        {series.length ===
        0 ? (
          /*
           * Estado apresentado quando o professor
           * ainda não possui nenhuma turma.
           */
          <section className="mt-8 rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <div
              className="text-4xl"
              aria-hidden="true"
            >
              👥
            </div>

            <h2 className="mt-4 text-xl font-bold text-gray-900">
              Nenhuma turma encontrada
            </h2>

            <p className="mt-2 text-gray-600">
              As turmas vinculadas ao professor aparecerão aqui.
            </p>
          </section>
        ) : (
          /*
           * Cada bloco representa uma série e contém
           * somente as turmas pertencentes a ela.
           */
          <div className="mt-8 space-y-8">
            {series.map(
              (
                grupoSerie,
              ) => (
                <section
                  key={
                    grupoSerie.serie
                  }
                  className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
                >
                  {/* Cabeçalho da série. */}
                  <div className="flex flex-col gap-3 border-b border-gray-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900">
                        {
                          grupoSerie.serie
                        }
                      </h2>

                      <p className="mt-1 text-sm text-gray-600">
                        {
                          grupoSerie.quantidadeTurmas
                        }{" "}
                        {grupoSerie.quantidadeTurmas ===
                        1
                          ? "turma"
                          : "turmas"}{" "}
                        •{" "}
                        {
                          grupoSerie.quantidadeAlunos
                        }{" "}
                        {grupoSerie.quantidadeAlunos ===
                        1
                          ? "aluno"
                          : "alunos"}
                      </p>
                    </div>
                  </div>

                  {/* Cards apresentam as turmas pertencentes à série. */}
                  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {grupoSerie.turmas.map(
                      (
                        turma,
                      ) => (
                        <article
                          key={
                            turma.id
                          }
                          className="flex min-h-48 flex-col rounded-xl border border-gray-200 bg-gray-50 p-5"
                        >
                          <div
                            className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-xl"
                            aria-hidden="true"
                          >
                            👥
                          </div>

                          <h3 className="mt-4 text-lg font-bold text-gray-900">
                            {
                              turma.nome
                            }
                          </h3>

                          <p className="mt-1 text-sm text-gray-600">
                            {
                              turma.quantidadeAlunos
                            }{" "}
                            {turma.quantidadeAlunos ===
                            1
                              ? "aluno"
                              : "alunos"}
                          </p>

                          <p className="mt-1 text-sm text-gray-500">
                            Ano letivo{" "}
                            {
                              turma.anoLetivo
                            }
                          </p>

                          <div className="mt-auto pt-5">
                            {/*
                             * Botão abre a turma selecionada.
                             *
                             * A página de detalhes será criada
                             * na próxima etapa.
                             */}
                            <button
                              type="button"
                              onClick={() => {
                                navigate(
                                  `/professor/turmas/${turma.id}`,
                                );
                              }}
                              className="min-h-10 w-full rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                            >
                              Ver turma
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
