/*
 * Página que apresenta todos os detalhes de uma atividade do professor. Exibe conteúdo, status, anexos, ajustes solicitados e permite favoritar ou aplicar atividades validadas.
 */

import { AtipicidadeBadge } from "../../components/shared/AtipicidadeBadge";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
  useParams,
} from "react-router-dom";

import { StatusAtividadeBadge } from "../../components/shared/StatusAtividadeBadge";

import { useTituloPagina } from "../../hooks/useTituloPagina";

import { getAtividadeById } from "../../services/atividadeService";

import type {
  AtividadeDetalhada,
} from "../../types/atividade.types";

import {
  getAtividadesFavoritas,
  toggleAtividadeFavorita,
} from "../../utils/favoritosAtividade";

/* Formata data */
function formatarData(
  dataIso: string,
): string {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    },
  ).format(new Date(dataIso));
}

/* Página de detalhes da atividade */
export function DetalhesAtividadePage() {
  useTituloPagina(
    "Detalhes da Atividade",
  );

  const { id } = useParams<{
    id: string;
  }>();

  const navigate = useNavigate();

  const [
    atividade,
    setAtividade,
  ] = useState<
    AtividadeDetalhada | null
  >(null);

  const [
    isFavorita,
    setIsFavorita,
  ] = useState(false);

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);

  const [
    hasError,
    setHasError,
  ] = useState(false);

  /* Carrega detalhes da atividade */
  const carregarAtividade =
    useCallback(async () => {
      if (!id) {
        setHasError(true);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setHasError(false);

      try {
        const resultado =
          await getAtividadeById(id);

        setAtividade(resultado);

        setIsFavorita(
          getAtividadesFavoritas()
            .includes(id),
        );
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    }, [id]);

  /* Carrega atividade ao abrir a página */
  useEffect(() => {
    void carregarAtividade();
  }, [carregarAtividade]);

  /* Alterna atividade favorita */
  function handleFavoritar() {
    if (!atividade) {
      return;
    }

    const novoEstado =
      toggleAtividadeFavorita(
        atividade.id,
      );

    setIsFavorita(novoEstado);
  }

  /* Abre aplicação da atividade */
  function handleAplicar() {
    if (!atividade) {
      return;
    }

    navigate(
      `/professor/atividades/${atividade.id}/aplicar`,
    );
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-5xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando detalhes da atividade...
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
          className="mx-auto max-w-5xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar a atividade
          </h1>

          <p className="mt-2 text-red-700">
            A atividade pode não existir ou ocorreu um erro durante o carregamento.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {/* Botão para tentar carregar novamente */}
            <button
              type="button"
              onClick={() => {
                void carregarAtividade();
              }}
              className="min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
            >
              Tentar Novamente
            </button>

            {/* Botão para voltar às atividades */}
            <button
              type="button"
              onClick={() => {
                navigate(
                  "/professor/atividades",
                );
              }}
              className="min-h-11 rounded-lg border border-gray-300 bg-white px-5 py-2 font-semibold text-gray-700 hover:bg-gray-50"
            >
              Voltar para Atividades
            </button>
          </div>
        </section>
      </main>
    );
  }

  const podeAplicar =
    atividade.status === "validada";

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Botão para voltar às atividades */}
        <button
          type="button"
          onClick={() => {
            navigate(
              "/professor/atividades",
            );
          }}
          className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-gray-600 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <span aria-hidden="true">
            ←
          </span>

          Voltar para Minhas Atividades
        </button>

        <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <header className="border-b border-gray-200 p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <AtipicidadeBadge
                    atipicidade={
                      atividade.atipicidade
                    }
                  />

                  <StatusAtividadeBadge
                    status={
                      atividade.status
                    }
                  />
                </div>

                <h1 className="mt-4 text-3xl font-bold text-gray-900">
                  {atividade.titulo}
                </h1>

                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-600">
                  <span>
                    <strong>
                      Disciplina:
                    </strong>{" "}
                    {
                      atividade.disciplina
                    }
                  </span>

                  <span>
                    <strong>
                      Nível:
                    </strong>{" "}
                    {
                      atividade.nivelEnsino
                    }
                  </span>

                  <span>
                    <strong>
                      Duração:
                    </strong>{" "}
                    {
                      atividade.tempoEstimadoMinutos
                    }{" "}
                    minutos
                  </span>
                </div>
              </div>

              {atividade.status ===
                "validada" && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
                  <p className="font-semibold text-emerald-800">
                    ✓ Conteúdo Validado
                  </p>

                  {atividade.validadaPor && (
                    <p className="mt-1 text-sm text-emerald-700">
                      {
                        atividade.validadaPor
                      }
                    </p>
                  )}

                  {atividade.validadaEm && (
                    <p className="mt-1 text-xs text-emerald-600">
                      Validado em{" "}
                      {formatarData(
                        atividade.validadaEm,
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          </header>

          <div className="space-y-10 p-6 sm:p-8">
            <section>
              {atividade.status === "ajustes_solicitados" &&
                  atividade.solicitacaoAjuste && (
                    <section className="mb-8 rounded-xl border border-amber-300 bg-amber-50 p-6">
                      <div className="flex items-start gap-4">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xl"
                          aria-hidden="true"
                        >
                          ⚠
                        </div>

                        <div className="flex-1">
                          <h2 className="text-xl font-bold text-amber-950">
                            Ajustes Solicitados
                          </h2>

                          <p className="mt-2 text-sm leading-6 text-amber-900">
                            A equipe de curadoria identificou alguns pontos que precisam ser
                            revisados antes que esta atividade possa ser validada.
                          </p>
                        </div>
                      </div>

                      <div className="mt-6 border-t border-amber-200 pt-6">
                        <h3 className="font-semibold text-gray-900">
                          Pontos para Revisão
                        </h3>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {atividade.solicitacaoAjuste.categorias.map(
                            (categoria) => (
                              <span
                                key={categoria}
                                className="rounded-full border border-amber-300 bg-white px-3 py-1 text-sm font-medium text-amber-900"
                              >
                                {categoria}
                              </span>
                            ),
                          )}
                        </div>
                      </div>

                      <div className="mt-6">
                        <h3 className="font-semibold text-gray-900">
                          Ajustes Obrigatórios
                        </h3>

                        <p className="mt-2 leading-7 text-gray-700">
                          {atividade.solicitacaoAjuste.ajustesObrigatorios}
                        </p>
                      </div>

                      {atividade.solicitacaoAjuste.sugestaoPratica && (
                        <div className="mt-6 rounded-lg bg-white p-5">
                          <h3 className="font-semibold text-gray-900">
                            Sugestão da Curadoria
                          </h3>

                          <p className="mt-2 leading-7 text-gray-600">
                            {atividade.solicitacaoAjuste.sugestaoPratica}
                          </p>
                        </div>
                      )}

                      <div className="mt-6 border-t border-amber-200 pt-4 text-sm text-gray-600">
                        <p>
                          <strong>Solicitado por:</strong>{" "}
                          {atividade.solicitacaoAjuste.solicitadoPor}
                        </p>

                        <p className="mt-1">
                          <strong>Data:</strong>{" "}
                          {formatarData(
                            atividade.solicitacaoAjuste.solicitadoEm,
                          )}
                        </p>
                      </div>
                    </section>
                  )}

              <h2 className="text-xl font-bold text-gray-900">
                Sobre a Atividade
              </h2>

              <p className="mt-4 leading-7 text-gray-600">
                {
                  atividade.descricao
                }
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-gray-900">
                Objetivos de Aprendizagem
              </h2>

              <ul className="mt-4 space-y-3">
                {atividade.objetivosAprendizagem.map(
                  (
                    objetivo,
                    index,
                  ) => (
                    <li
                      key={`${objetivo}-${index}`}
                      className="flex gap-3 text-gray-600"
                    >
                      <span
                        className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700"
                        aria-hidden="true"
                      >
                        {index + 1}
                      </span>

                      <span className="leading-6">
                        {objetivo}
                      </span>
                    </li>
                  ),
                )}
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-gray-900">
                Instruções de Aplicação
              </h2>

              <ol className="mt-4 space-y-4">
                {atividade.instrucoesAplicacao.map(
                  (
                    instrucao,
                    index,
                  ) => (
                    <li
                      key={`${instrucao}-${index}`}
                      className="rounded-lg bg-gray-50 p-4"
                    >
                      <div className="flex gap-4">
                        <span className="font-bold text-indigo-600">
                          {index + 1}.
                        </span>

                        <p className="leading-6 text-gray-600">
                          {instrucao}
                        </p>
                      </div>
                    </li>
                  ),
                )}
              </ol>
            </section>

            <section>
              <h2 className="text-xl font-bold text-gray-900">
                Materiais e Anexos
              </h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {atividade.anexos.map(
                  (anexo) => (
                    <div
                      key={anexo.id}
                      className="flex items-center gap-4 rounded-xl border border-gray-200 p-4"
                    >
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xl"
                        aria-hidden="true"
                      >
                        📎
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-gray-900">
                          {anexo.nome}
                        </p>

                        <p className="mt-1 text-sm text-gray-500">
                          {anexo.tipo}
                          {" • "}
                          {anexo.tamanho}
                        </p>
                      </div>

                      {/* Botão de download do anexo */}
                      <button
                        type="button"
                        disabled
                        title="Download disponível após integração com a API"
                        className="rounded-lg px-3 py-2 text-sm font-semibold text-gray-400"
                      >
                        Baixar
                      </button>
                    </div>
                  ),
                )}
              </div>
            </section>
          </div>

          <footer className="border-t border-gray-200 bg-gray-50 p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              {/* Botão para favoritar atividade */}
              <button
                type="button"
                onClick={
                  handleFavoritar
                }
                aria-pressed={
                  isFavorita
                }
                className="min-h-11 rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-700 transition hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                {isFavorita
                  ? "★ Salva nos Favoritos"
                  : "☆ Salvar nos Favoritos"}
              </button>

              <div>
                {/* Botão para aplicar atividade */}
                <button
                  type="button"
                  onClick={
                    handleAplicar
                  }
                  disabled={
                    !podeAplicar
                  }
                  className={[
                    "min-h-11 rounded-lg px-6 py-3",
                    "font-semibold transition",
                    "focus:outline-none focus:ring-2",
                    "focus:ring-indigo-500 focus:ring-offset-2",
                    podeAplicar
                      ? "bg-indigo-600 text-white hover:bg-indigo-700"
                      : "cursor-not-allowed bg-gray-200 text-gray-500",
                  ].join(" ")}
                >
                  Aplicar Atividade
                </button>

                {!podeAplicar && (
                  <p className="mt-2 max-w-xs text-sm text-gray-500">
                    Esta atividade precisa ser validada antes de ser aplicada.
                  </p>
                )}
              </div>
            </div>
          </footer>
        </article>
      </div>
    </main>
  );
}