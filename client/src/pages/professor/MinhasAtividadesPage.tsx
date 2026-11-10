/*
 * Página principal de atividades do professor.
 *
 * Lista:
 * - atividades;
 * - favoritos;
 * - busca;
 * - filtros por status de curadoria;
 * - atividades publicadas/aplicadas;
 * - criação de novas atividades em rascunho;
 * - estados de carregamento, erro e lista vazia.
 *
 * Importante:
 * "Publicada" não é um status da Curadoria.
 * Uma atividade é considerada publicada quando possui
 * pelo menos uma aplicação registrada pelo professor.
 */

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  AtividadeCard,
} from "../../components/shared/AtividadeCard";

import {
  AtividadeFavoritaCard,
} from "../../components/shared/AtividadeFavoritaCard";

import {
  NovaAtividadeModal,
} from "../../components/professor/NovaAtividadeModal";

import type {
  NovaAtividadeDados,
} from "../../components/professor/NovaAtividadeModal";

import {
  criarAtividadeRascunho,
  getAtividades,
  getAtividadesPublicadas,
} from "../../services/atividadeService";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getAtividadesFavoritas,
} from "../../utils/favoritosAtividade";

import type {
  Atividade,
  StatusAtividade,
} from "../../types/atividade.types";

/*
 * Filtros utilizados somente pela interface desta página.
 *
 * "publicadas" é separado de StatusAtividade,
 * pois representa uma aplicação e não um estado
 * da Curadoria.
 */
type FiltroStatus =
  | StatusAtividade
  | "todas"
  | "publicadas";

interface OpcaoFiltro {
  rotulo: string;

  valor:
    FiltroStatus;
}

const OPCOES_FILTRO:
  OpcaoFiltro[] = [
    {
      rotulo:
        "Todas",

      valor:
        "todas",
    },
    {
      rotulo:
        "Rascunhos",

      valor:
        "rascunho",
    },
    {
      rotulo:
        "Em análise",

      valor:
        "em_analise",
    },
    {
      rotulo:
        "Ajustes solicitados",

      valor:
        "ajustes_solicitados",
    },
    {
      rotulo:
        "Validadas",

      valor:
        "validada",
    },
    {
      rotulo:
        "Publicadas",

      valor:
        "publicadas",
    },
  ];

export function MinhasAtividadesPage() {
  useTituloPagina(
    "Minhas Atividades",
  );

  const [
    atividades,
    setAtividades,
  ] =
    useState<
      Atividade[]
    >([]);

  const [
    atividadesFavoritas,
    setAtividadesFavoritas,
  ] =
    useState<
      Atividade[]
    >([]);

  const [
    statusSelecionado,
    setStatusSelecionado,
  ] =
    useState<FiltroStatus>(
      "todas",
    );

  const [
    termoBusca,
    setTermoBusca,
  ] =
    useState("");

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
   * Estados da criação de atividade.
   */
  const [
    modalNovaAtividadeAberto,
    setModalNovaAtividadeAberto,
  ] =
    useState(false);

  const [
    salvandoNovaAtividade,
    setSalvandoNovaAtividade,
  ] =
    useState(false);

  const [
    mensagemNovaAtividade,
    setMensagemNovaAtividade,
  ] =
    useState("");

  /*
   * Carrega as atividades de acordo com o filtro.
   *
   * "Publicadas" utiliza a consulta de aplicações.
   * Os demais filtros utilizam o status da Curadoria.
   */
  const carregarAtividades =
    useCallback(
      async () => {
        setIsLoading(
          true,
        );

        setHasError(
          false,
        );

        try {
          let resultado:
            Atividade[];

          if (
            statusSelecionado ===
            "publicadas"
          ) {
            resultado =
              await getAtividadesPublicadas();
          } else if (
            statusSelecionado ===
            "todas"
          ) {
            resultado =
              await getAtividades();
          } else {
            resultado =
              await getAtividades(
                {
                  status:
                    statusSelecionado,
                },
              );
          }

          setAtividades(
            resultado,
          );
        } catch {
          setAtividades(
            [],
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
        statusSelecionado,
      ],
    );

  /*
   * Carrega favoritos independentemente
   * do filtro selecionado.
   */
  const carregarFavoritos =
    useCallback(
      async () => {
        try {
          const idsFavoritos =
            getAtividadesFavoritas();

          if (
            idsFavoritos.length ===
            0
          ) {
            setAtividadesFavoritas(
              [],
            );

            return;
          }

          const todasAtividades =
            await getAtividades();

          const favoritas =
            todasAtividades.filter(
              (
                atividade,
              ) =>
                idsFavoritos.includes(
                  atividade.id,
                ),
            );

          setAtividadesFavoritas(
            favoritas,
          );
        } catch {
          setAtividadesFavoritas(
            [],
          );
        }
      },
      [],
    );

  /*
   * Atualiza a listagem quando o filtro muda.
   */
  useEffect(
    () => {
      void carregarAtividades();
    },
    [
      carregarAtividades,
    ],
  );

  /*
   * Carrega os favoritos ao abrir a página.
   */
  useEffect(
    () => {
      void carregarFavoritos();
    },
    [
      carregarFavoritos,
    ],
  );

  /*
   * Cria a nova atividade.
   *
   * O service define automaticamente:
   * status = "rascunho".
   */
  async function handleSalvarNovaAtividade(
    dados:
      NovaAtividadeDados,
  ) {
    setSalvandoNovaAtividade(
      true,
    );

    setMensagemNovaAtividade(
      "",
    );

    try {
      await criarAtividadeRascunho(
        dados,
      );

      /*
       * Depois de criar, mudamos automaticamente
       * para Rascunhos.
       *
       * Isso permite que o professor veja
       * imediatamente a atividade criada.
       */
      if (
        statusSelecionado !==
        "rascunho"
      ) {
        setStatusSelecionado(
          "rascunho",
        );
      } else {
        /*
         * Se já estivermos em Rascunhos,
         * precisamos recarregar manualmente.
         */
        await carregarAtividades();
      }

      /*
       * Favoritos também são atualizados para manter
       * a página sincronizada.
       */
      await carregarFavoritos();

      setModalNovaAtividadeAberto(
        false,
      );

      setMensagemNovaAtividade(
        "Atividade salva como rascunho.",
      );
    } finally {
      setSalvandoNovaAtividade(
        false,
      );
    }
  }

  /*
   * Busca local.
   */
  const buscaNormalizada =
    termoBusca
      .trim()
      .toLowerCase();

  const atividadesVisiveis =
    atividades.filter(
      (
        atividade,
      ) => {
        if (
          !buscaNormalizada
        ) {
          return true;
        }

        return (
          atividade.titulo
            .toLowerCase()
            .includes(
              buscaNormalizada,
            ) ||
          atividade.disciplina
            .toLowerCase()
            .includes(
              buscaNormalizada,
            )
        );
      },
    );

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

          <button
            type="button"
            onClick={() => {
              setMensagemNovaAtividade(
                "",
              );

              setModalNovaAtividadeAberto(
                true,
              );
            }}
            className="min-h-11 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Nova atividade
          </button>
        </header>

        {mensagemNovaAtividade && (
          <div
            className="mt-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700"
            role="status"
          >
            ✓{" "}
            {
              mensagemNovaAtividade
            }
          </div>
        )}

        {atividadesFavoritas.length >
          0 && (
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
                (
                  atividade,
                ) => (
                  <AtividadeFavoritaCard
                    key={
                      atividade.id
                    }
                    atividade={
                      atividade
                    }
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
            value={
              termoBusca
            }
            onChange={(
              event,
            ) => {
              setTermoBusca(
                event.target.value,
              );
            }}
            placeholder="Busque por título ou disciplina"
            className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4 py-2 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          />

          <div
            className="mt-5 flex flex-wrap gap-2"
            aria-label="Filtros de atividades"
          >
            {OPCOES_FILTRO.map(
              (
                opcao,
              ) => {
                const isSelecionado =
                  opcao.valor ===
                  statusSelecionado;

                return (
                  <button
                    key={
                      opcao.valor
                    }
                    type="button"
                    onClick={() => {
                      setStatusSelecionado(
                        opcao.valor,
                      );

                      setMensagemNovaAtividade(
                        "",
                      );
                    }}
                    className={[
                      "min-h-10 rounded-lg px-4 py-2",
                      "text-sm font-semibold transition",
                      "focus:outline-none focus:ring-2",
                      "focus:ring-indigo-500 focus:ring-offset-2",

                      isSelecionado
                        ? "bg-indigo-600 text-white"
                        : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
                    ].join(
                      " ",
                    )}
                    aria-pressed={
                      isSelecionado
                    }
                  >
                    {
                      opcao.rotulo
                    }
                  </button>
                );
              },
            )}
          </div>
        </div>

        <section className="mt-8">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-gray-900">
              {statusSelecionado ===
              "publicadas"
                ? "Atividades Publicadas"
                : statusSelecionado ===
                    "rascunho"
                  ? "Rascunhos"
                  : "Minhas Atividades"}
            </h2>

            <p className="mt-1 text-sm text-gray-600">
              {statusSelecionado ===
              "publicadas"
                ? "Atividades que já foram aplicadas para uma turma ou para alunos selecionados."
                : statusSelecionado ===
                    "rascunho"
                  ? "Atividades criadas e ainda não enviadas para a Curadoria."
                  : "Acompanhe as atividades enviadas e seus respectivos status."}
            </p>
          </div>

          {isLoading && (
            <div
              className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-600"
              role="status"
            >
              Carregando atividades...
            </div>
          )}

          {!isLoading &&
            hasError && (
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
            atividadesVisiveis.length ===
              0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
                <h2 className="font-semibold text-gray-900">
                  {statusSelecionado ===
                  "publicadas"
                    ? "Nenhuma atividade publicada"
                    : statusSelecionado ===
                        "rascunho"
                      ? "Nenhum rascunho encontrado"
                      : "Nenhuma atividade encontrada"}
                </h2>

                <p className="mt-2 text-sm text-gray-600">
                  {statusSelecionado ===
                  "publicadas"
                    ? "As atividades aparecerão aqui depois que forem aplicadas para uma turma ou para alunos."
                    : statusSelecionado ===
                        "rascunho"
                      ? "Crie uma nova atividade para começar um rascunho."
                      : "Altere o filtro ou utilize outro termo de busca."}
                </p>
              </div>
            )}

          {!isLoading &&
            !hasError &&
            atividadesVisiveis.length >
              0 && (
              <div className="space-y-4">
                {atividadesVisiveis.map(
                  (
                    atividade,
                  ) => (
                    <AtividadeCard
                      key={
                        atividade.id
                      }
                      atividade={
                        atividade
                      }
                    />
                  ),
                )}
              </div>
            )}
        </section>
      </section>

      <NovaAtividadeModal
        aberto={
          modalNovaAtividadeAberto
        }
        salvando={
          salvandoNovaAtividade
        }
        onFechar={() => {
          setModalNovaAtividadeAberto(
            false,
          );
        }}
        onSalvar={
          handleSalvarNovaAtividade
        }
      />
    </main>
  );
}