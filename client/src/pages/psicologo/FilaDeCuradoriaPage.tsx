/*
 * Página responsável por exibir as atividades que aguardam revisão da curadoria.
 * Permite filtrar por neurodivergência, acessar cada atividade para revisão
 * e consultar o histórico das validações já realizadas.
 */

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Link,
  useLocation,
} from "react-router-dom";

import {
  FilaDeCuradoriaCard,
} from "../../components/shared/FilaDeCuradoriaCard";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getFilaCuradoria,
} from "../../services/curadoriaService";

import type {
  FiltroAtipicidadeCuradoria,
  ItemFilaCuradoria,
} from "../../types/curadoria.types";

interface OpcaoFiltro {
  rotulo: string;
  valor: FiltroAtipicidadeCuradoria;
}

interface EstadoNavegacao {
  mensagem?: string;
}

const OPCOES_FILTRO:
  OpcaoFiltro[] = [
    {
      rotulo: "Todas",
      valor: "todas",
    },

    {
      rotulo: "TDAH",
      valor: "tdah",
    },

    {
      rotulo: "TEA",
      valor: "tea",
    },

    {
      rotulo: "Dislexia",
      valor: "dislexia",
    },
  ];

export function FilaDeCuradoriaPage() {
  useTituloPagina(
    "Fila de Curadoria",
  );

  const location =
    useLocation();

  const estadoNavegacao =
    location.state as
      | EstadoNavegacao
      | null;

  const [
    filaCuradoria,
    setFilaCuradoria,
  ] =
    useState<
      ItemFilaCuradoria[]
    >([]);

  const [
    filtroSelecionado,
    setFiltroSelecionado,
  ] =
    useState<FiltroAtipicidadeCuradoria>(
      "todas",
    );

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);

  const [
    hasError,
    setHasError,
  ] = useState(false);

  /* Carrega a fila conforme o filtro selecionado. */
  const carregarFila =
    useCallback(async () => {
      setIsLoading(true);
      setHasError(false);

      try {
        const resultado =
          await getFilaCuradoria({
            atipicidade:
              filtroSelecionado,
          });

        setFilaCuradoria(
          resultado,
        );
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    }, [
      filtroSelecionado,
    ]);

  useEffect(() => {
    void carregarFila();
  }, [carregarFila]);

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-6xl">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Fila de Curadoria
            </h1>

            <p className="mt-2 max-w-2xl text-gray-600">
              Revise as atividades que aguardam validação técnico-científica.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
            {/* Botão abre o histórico de validações. */}
            <Link
              to="/psicologo/historico"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-indigo-600 bg-white px-5 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              Ver Histórico
            </Link>

            <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
              <p className="text-sm text-gray-500">
                Pendências
              </p>

              <p className="mt-1 text-3xl font-bold text-gray-900">
                {isLoading
                  ? "—"
                  : filaCuradoria.length}
              </p>
            </div>
          </div>
        </header>

        {estadoNavegacao
          ?.mensagem && (
          <div
            className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-800"
            role="status"
          >
            {
              estadoNavegacao.mensagem
            }
          </div>
        )}

        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-800">
            Filtrar por Perfil
          </h2>

          <div
            className="mt-4 flex flex-wrap gap-2"
            aria-label="Filtros por perfil de neurodivergência"
          >
            {OPCOES_FILTRO.map(
              (opcao) => {
                const isSelecionado =
                  opcao.valor ===
                  filtroSelecionado;

                return (
                  /* Botão filtra a fila pela neurodivergência. */
                  <button
                    key={
                      opcao.valor
                    }
                    type="button"
                    onClick={() => {
                      setFiltroSelecionado(
                        opcao.valor,
                      );
                    }}
                    aria-pressed={
                      isSelecionado
                    }
                    className={[
                      "min-h-10 rounded-lg px-4 py-2",
                      "text-sm font-semibold",
                      "transition",
                      "focus:outline-none focus:ring-2",
                      "focus:ring-indigo-500",
                      "focus:ring-offset-2",

                      isSelecionado
                        ? "bg-indigo-600 text-white"
                        : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
                    ].join(
                      " ",
                    )}
                  >
                    {
                      opcao.rotulo
                    }
                  </button>
                );
              },
            )}
          </div>
        </section>

        <section className="mt-6">
          {isLoading && (
            <div
              className="rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
              role="status"
            >
              Carregando fila de curadoria...
            </div>
          )}

          {!isLoading &&
            hasError && (
              <div
                className="rounded-xl border border-red-200 bg-red-50 p-8 text-center"
                role="alert"
              >
                <h2 className="font-semibold text-red-800">
                  Não foi possível carregar a fila de curadoria
                </h2>

                <p className="mt-2 text-sm text-red-700">
                  Tente novamente em alguns instantes.
                </p>

                {/* Botão tenta carregar a fila novamente. */}
                <button
                  type="button"
                  onClick={() => {
                    void carregarFila();
                  }}
                  className="mt-5 min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
                >
                  Tentar Novamente
                </button>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            filaCuradoria.length ===
              0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <h2 className="text-lg font-semibold text-gray-900">
                  Nenhuma atividade pendente
                </h2>

                <p className="mt-2 text-gray-600">
                  Não existem atividades aguardando curadoria para este filtro.
                </p>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            filaCuradoria.length >
              0 && (
              <div className="space-y-4">
                {filaCuradoria.map(
                  (item) => (
                    <FilaDeCuradoriaCard
                      key={
                        item.id
                      }
                      item={
                        item
                      }
                    />
                  ),
                )}
              </div>
            )}
        </section>
      </section>
    </main>
  );
}