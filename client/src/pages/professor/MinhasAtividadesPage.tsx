/*
 * Página principal de atividades do professor. Lista atividades, favoritos, busca e filtros por status, além de tratar carregamento, erro e lista vazia.
 */

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import { AtividadeCard } from "../../components/shared/AtividadeCard";

import { getAtividades } from "../../services/atividadeService";

import type {
  Atividade,
  StatusAtividade,
} from "../../types/atividade.types";

import { useTituloPagina } from "../../hooks/useTituloPagina";

import { AtividadeFavoritaCard } from "../../components/shared/AtividadeFavoritaCard";

import {
  getAtividadesFavoritas,
} from "../../utils/favoritosAtividade";

type FiltroStatus =
  | StatusAtividade
  | "todas";

interface OpcaoFiltro {
  rotulo: string;
  valor: FiltroStatus;
}

const OPCOES_FILTRO: OpcaoFiltro[] = [
  {
    rotulo: "Todas",
    valor: "todas",
  },
  {
    rotulo: "Em análise",
    valor: "em_analise",
  },
  {
    rotulo: "Validadas",
    valor: "validada",
  },
  {
    rotulo: "Ajustes solicitados",
    valor: "ajustes_solicitados",
  },
  {
    rotulo: "Rascunhos",
    valor: "rascunho",
  },
];

/* Página de atividades do professor */
export function MinhasAtividadesPage() {
  useTituloPagina("Minhas Atividades");
  const [atividades, setAtividades] = useState<
    Atividade[]
  >([]);

  const [atividadesFavoritas,setAtividadesFavoritas,] = useState<
    Atividade[]
  >([]);

  const [statusSelecionado, setStatusSelecionado] =
    useState<FiltroStatus>("todas");

  const [termoBusca, setTermoBusca] =
    useState("");

  const [isLoading, setIsLoading] =
    useState(true);

  const [hasError, setHasError] =
    useState(false);

  /* Carrega atividades conforme o filtro */
  const carregarAtividades = useCallback(
    async () => {
      setIsLoading(true);
      setHasError(false);

      try {
        const resultado = await getAtividades({
          status: statusSelecionado,
        });

        setAtividades(resultado);
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    },
    [statusSelecionado],
  );

  /* Carrega atividades favoritas */
  const carregarFavoritos =
    useCallback(async () => {
      try {
        const idsFavoritos =
          getAtividadesFavoritas();

        if (idsFavoritos.length === 0) {
          setAtividadesFavoritas([]);
          return;
        }

        const todasAtividades =
          await getAtividades({
            status: "todas",
          });

        const favoritas =
          todasAtividades.filter(
            (atividade) =>
              idsFavoritos.includes(
                atividade.id,
              ),
          );

        setAtividadesFavoritas(
          favoritas,
        );
      } catch {
        setAtividadesFavoritas([]);
      }
    }, []);

  /* Atualiza atividades ao alterar o filtro */
  /* Atualiza favoritos ao abrir ou retornar para a página */
  useEffect(() => {
    void carregarAtividades();
  }, [carregarAtividades]);

  useEffect(() => {
    void carregarFavoritos();
  }, [carregarFavoritos]);

  const buscaNormalizada =
    termoBusca.trim().toLowerCase();

  const atividadesVisiveis =
    atividades.filter((atividade) => {
      if (!buscaNormalizada) {
        return true;
      }

      return (
        atividade.titulo
          .toLowerCase()
          .includes(buscaNormalizada) ||
        atividade.disciplina
          .toLowerCase()
          .includes(buscaNormalizada)
      );
    });

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-6xl">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="mt-1 text-3xl font-bold text-gray-900">
              Minhas atividades
            </h1>

            <p className="mt-2 text-gray-600">
              Acompanhe o status de curadoria de cada envio.
            </p>
          </div>

          {/* Botão para criar nova atividade */}
          <button
            type="button"
            className="min-h-11 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Nova atividade
          </button>
        </header>

        {atividadesFavoritas.length > 0 && (
          <section
            className="mt-8"
            aria-labelledby="titulo-favoritos"
          >
            <div className="flex items-center gap-3">
              <span
                className="text-2xl text-amber-500"
                aria-hidden="true"
              >
                ★
              </span>

              <div>
                <h2
                  id="titulo-favoritos"
                  className="text-xl font-bold text-gray-900"
                >
                  Atividades Favoritas
                </h2>

                <p className="mt-1 text-sm text-gray-600">
                  Acesse rapidamente as atividades que você salvou.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {atividadesFavoritas.map(
                (atividade) => (
                  <AtividadeFavoritaCard
                    key={atividade.id}
                    atividade={atividade}
                  />
                ),
              )}
            </div>
          </section>
        )}

        <div className="mt-8 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <label
            htmlFor="busca-atividade"
            className="text-sm font-semibold text-gray-800"
          >
            Buscar atividade
          </label>

          <input
            id="busca-atividade"
            type="search"
            value={termoBusca}
            onChange={(event) => {
              setTermoBusca(event.target.value);
            }}
            placeholder="Busque por título ou disciplina"
            className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4 py-2 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          />

          <div
            className="mt-5 flex flex-wrap gap-2"
            aria-label="Filtros de status"
          >
            {OPCOES_FILTRO.map((opcao) => {
              const isSelecionado =
                opcao.valor === statusSelecionado;

              /* Botão de filtro por status */
              return (
                <button
                  key={opcao.valor}
                  type="button"
                  onClick={() => {
                    setStatusSelecionado(opcao.valor);
                  }}
                  className={[
                    "min-h-10 rounded-lg px-4 py-2",
                    "text-sm font-semibold transition",
                    "focus:outline-none focus:ring-2",
                    "focus:ring-indigo-500 focus:ring-offset-2",
                    isSelecionado
                      ? "bg-indigo-600 text-white"
                      : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
                  ].join(" ")}
                  aria-pressed={isSelecionado}
                >
                  {opcao.rotulo}
                </button>
              );
            })}
          </div>
        </div>

        <section className="mt-8">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-gray-900">
              Minhas Atividades
            </h2>

            <p className="mt-1 text-sm text-gray-600">
              Acompanhe as atividades enviadas e seus respectivos status.
            </p>
          </div>

          {!isLoading && hasError && (
            <div
              className="rounded-xl border border-red-200 bg-red-50 p-8 text-center"
              role="alert"
            >
              <h2 className="font-semibold text-red-800">
                Não foi possível carregar as atividades
              </h2>

              <p className="mt-2 text-sm text-red-700">
                Tente novamente em alguns instantes.
              </p>

              {/* Botão para tentar carregar novamente */}
              <button
                type="button"
                onClick={() => {
                  void carregarAtividades();
                }}
                className="mt-4 min-h-11 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {!isLoading &&
            !hasError &&
            atividadesVisiveis.length === 0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
                <h2 className="font-semibold text-gray-900">
                  Nenhuma atividade encontrada
                </h2>

                <p className="mt-2 text-sm text-gray-600">
                  Altere o filtro ou utilize outro termo de busca.
                </p>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            atividadesVisiveis.length > 0 && (
              <div className="space-y-4">
                {atividadesVisiveis.map(
                  (atividade) => (
                    <AtividadeCard
                      key={atividade.id}
                      atividade={atividade}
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