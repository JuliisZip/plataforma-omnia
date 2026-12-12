/*
 * Página responsável pela Central de Notificações.
 *
 * Permite:
 * - visualizar notificações do perfil atual;
 * - filtrar todas ou somente não lidas;
 * - marcar uma notificação como lida;
 * - marcar todas como lidas;
 * - acessar diretamente a ação relacionada.
 *
 * O perfil vem da sessão autenticada; parâmetros da URL não alteram a identidade.
 */

import {
  useMemo,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getNotificacoes,
  marcarNotificacaoComoLida,
  marcarTodasNotificacoesComoLidas,
} from "../../services/notificacaoService";

import type {
  Notificacao,
  PerfilDestinoNotificacao,
} from "../../types/notificacao.types";

import { useAtualizacaoNotificacoes } from "../../hooks/useAtualizacaoNotificacoes";
import { IconeInterface } from "../../components/shared/IconeInterface";
import { useAuth } from "../../contexts/AuthContext";

type FiltroNotificacao =
  | "todas"
  | "nao_lidas";

/* Retorna o título contextual da Central. */
function getTituloPerfil(
  perfil:
    PerfilDestinoNotificacao,
): string {
  if (
    perfil ===
    "psicologo"
  ) {
    return "Notificações da Curadoria";
  }

  if (
    perfil ===
    "aluno"
  ) {
    return "Minhas Notificações";
  }

  return perfil==="admin"?"Minhas Notificações":"Notificações do Professor";
}

/* Define o ícone visual de cada tipo de notificação. */
function getIconeNotificacao(
  notificacao:
    Notificacao,
): string {
  switch (
    notificacao.tipo
  ) {
    case "atividade_reenviada":
      return "↻";

    case "ajustes_solicitados":
      return "✎";

    case "atividade_aprovada":
      return "✓";

    case "atividade_recusada":
      return "✕";

    case "atividade_disponibilizada":
      return "📘";

    default:
      return "🔔";
  }
}

/* Define a rota relacionada à notificação selecionada. */
function getRotaNotificacao(
  notificacao:
    Notificacao,
): string | null {
  if (notificacao.perfilDestino === "admin") {
    return notificacao.tipo === "curadoria_pendente" ? "/administracao" : null;
  }
  if (notificacao.perfilDestino === "psicologo" && notificacao.tipo === "curadoria_designada") {
    return "/psicologo/curadoria";
  }
  if (!notificacao.atividadeId && !notificacao.aplicacaoId) return null;

  if (
    notificacao.tipo ===
    "atividade_reenviada"
  ) {
    return `/psicologo/curadoria/${notificacao.atividadeId}`;
  }

  if (
    notificacao.tipo ===
    "ajustes_solicitados"
  ) {
    return `/professor/atividades/${notificacao.atividadeId}/ajustes`;
  }

  if (
    notificacao.tipo ===
      "atividade_aprovada" ||
    notificacao.tipo ===
      "atividade_recusada"
  ) {
    return `/professor/atividades/${notificacao.atividadeId}`;
  }

  if (
    notificacao.tipo ===
    "atividade_disponibilizada"
  ) {
    return notificacao.aplicacaoId ? '/aluno/aplicacoes/'+notificacao.aplicacaoId+'/executar' : null;
  }

  return null;
}

/* Define o texto do botão de ação da notificação. */
function getRotuloAcao(
  notificacao:
    Notificacao,
): string {
  if (notificacao.tipo === "curadoria_pendente") return "Ver designações de curadoria";
  if (notificacao.tipo === "curadoria_designada") return "Ver fila de curadoria";
  if (
    notificacao.tipo ===
    "atividade_reenviada"
  ) {
    return "Revisar Atividade";
  }

  if (
    notificacao.tipo ===
    "ajustes_solicitados"
  ) {
    return "Ver Ajustes";
  }

  if (
    notificacao.tipo ===
    "atividade_recusada"
  ) {
    return "Ver Recusa";
  }

  if (
    notificacao.tipo ===
    "atividade_disponibilizada"
  ) {
    return "Ver Atividade";
  }

  return "Ver Atividade";
}

/* Formata a data e hora da notificação. */
function formatarDataHora(
  dataIso: string,
): string {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day:
        "2-digit",

      month:
        "2-digit",

      year:
        "numeric",

      hour:
        "2-digit",

      minute:
        "2-digit",
    },
  ).format(
    new Date(
      dataIso,
    ),
  );
}

export function CentralNotificacoesPage() {
  const { usuario, escola } = useAuth();
  if (!usuario || !escola) return null;
  return <Central key={`${usuario.id}:${escola}`} />;
}

function Central() {
  useTituloPagina(
    "Notificações",
  );

  const navigate =
    useNavigate();

  const { usuario } = useAuth();
  const perfilAtual = usuario!.perfil as PerfilDestinoNotificacao;

  const { dados, setDados, erro: hasError, setErro: setHasError, carregando: isLoading, atualizar: carregarNotificacoes } = useAtualizacaoNotificacoes(getNotificacoes);
  const notificacoes = useMemo(() => dados ?? [], [dados]);
  const [filtro, setFiltro] = useState<FiltroNotificacao>("todas");

  const quantidadeNaoLidas =
    useMemo(
      () =>
        notificacoes.filter(
          (notificacao) =>
            !notificacao.lida,
        ).length,
      [
        notificacoes,
      ],
    );

  const notificacoesFiltradas =
    useMemo(
      () => {
        if (
          filtro ===
          "nao_lidas"
        ) {
          return notificacoes.filter(
            (notificacao) =>
              !notificacao.lida,
          );
        }

        return notificacoes;
      },
      [
        filtro,
        notificacoes,
      ],
    );

  /*
   * Marca a notificação como lida e executa
   * a ação relacionada quando existir.
   */
  async function handleAbrirNotificacao(
    notificacao:
      Notificacao,
  ) {
    try {
      if (
        !notificacao.lida
      ) {
        const atualizada =
          await marcarNotificacaoComoLida(
            notificacao.id,
          );

        setDados(
          (atuais) =>
            (atuais ?? []).map(
              (item) =>
                item.id ===
                atualizada.id
                  ? atualizada
                  : item,
            ),
        );
      }

      const rota =
        getRotaNotificacao(
          notificacao,
        );

      if (rota) {
        navigate(
          rota,
        );
      }
    } catch {
      setHasError(
        true,
      );
    }
  }

  /* Marca somente uma notificação como lida sem navegar. */
  async function handleMarcarComoLida(
    notificacao:
      Notificacao,
  ) {
    if (
      notificacao.lida
    ) {
      return;
    }

    try {
      const atualizada =
        await marcarNotificacaoComoLida(
          notificacao.id,
        );

      setDados(
        (atuais) =>
          (atuais ?? []).map(
            (item) =>
              item.id ===
              atualizada.id
                ? atualizada
                : item,
          ),
      );
    } catch {
      setHasError(
        true,
      );
    }
  }

  /* Marca todas as notificações do perfil como lidas. */
  async function handleMarcarTodasComoLidas() {
    try {
      await marcarTodasNotificacoesComoLidas();

      // O evento emitido pelo serviço recarrega a lista real; não marca novas chegadas por engano.
    } catch {
      setHasError(
        true,
      );
    }
  }

  if (dados === null && !hasError) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-5xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando notificações...
        </div>
      </main>
    );
  }

  if (hasError && dados === null) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section
          className="mx-auto max-w-5xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar as notificações
          </h1>

          <p className="mt-2 text-red-700">
            Tente novamente em alguns instantes.
          </p>

          {/* Botão tenta carregar as notificações novamente. */}
          <button
            type="button"
            onClick={() => {
              void carregarNotificacoes();
            }}
            className="mt-5 min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
          >
            Tentar Novamente
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="omnia-container-amplo mx-auto max-w-5xl">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              {
                getTituloPerfil(
                  perfilAtual,
                )
              }
            </h1>

            <p className="mt-2 text-gray-600">
              Acompanhe atualizações importantes e acesse rapidamente as ações relacionadas.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void carregarNotificacoes()} disabled={isLoading} className="min-h-11 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60">{isLoading ? 'Atualizando…' : 'Atualizar'}</button>
          {quantidadeNaoLidas >
            0 && (
            /* Botão marca todas as notificações do perfil como lidas. */
            <button
              type="button"
              onClick={() => {
                void handleMarcarTodasComoLidas();
              }}
              className="min-h-11 rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              Marcar todas como lidas
            </button>
          )}
          </div>
        </header>
        {hasError && <p role="alert" className="mt-4 rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-700">Não foi possível concluir a última operação de notificações. Exibindo o último resultado disponível; tente novamente.</p>}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {/* Botão mostra todas as notificações. */}
            <button
              type="button"
              onClick={() => {
                setFiltro(
                  "todas",
                );
              }}
              aria-pressed={
                filtro ===
                "todas"
              }
              className={[
                "min-h-10 rounded-lg px-4 py-2 text-sm font-semibold",

                filtro ===
                "todas"
                  ? "bg-indigo-600 text-white"
                  : "border border-gray-300 bg-white text-gray-700",
              ].join(
                " ",
              )}
            >
              Todas
            </button>

            {/* Botão mostra somente notificações ainda não lidas. */}
            <button
              type="button"
              onClick={() => {
                setFiltro(
                  "nao_lidas",
                );
              }}
              aria-pressed={
                filtro ===
                "nao_lidas"
              }
              className={[
                "min-h-10 rounded-lg px-4 py-2 text-sm font-semibold",

                filtro ===
                "nao_lidas"
                  ? "bg-indigo-600 text-white"
                  : "border border-gray-300 bg-white text-gray-700",
              ].join(
                " ",
              )}
            >
              Não Lidas
              {quantidadeNaoLidas >
                0 &&
                ` (${quantidadeNaoLidas})`}
            </button>
          </div>

          <p className="text-sm text-gray-500">
            {
              notificacoes.length
            }{" "}
            {notificacoes.length === 1 ? "notificação" : "notificações"}
          </p>
        </div>

        {notificacoesFiltradas.length ===
        0 ? (
          <div className="mt-6 rounded-xl border border-gray-200 bg-white p-10 text-center">
            <div
              className="flex justify-center"
              aria-hidden="true"
            >
              <IconeInterface tipo="notificacoes" />
            </div>

            <h2 className="mt-4 font-bold text-gray-900">
              Nenhuma notificação
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              {filtro ===
              "nao_lidas"
                ? "Você não possui notificações não lidas."
                : "As atualizações importantes aparecerão aqui."}
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {notificacoesFiltradas.map(
              (
                notificacao,
              ) => (
                <article
                  key={
                    notificacao.id
                  }
                  className={[
                    "rounded-xl border bg-white p-5 shadow-sm transition",

                    notificacao.lida
                      ? "border-gray-200"
                      : "border-indigo-200 bg-indigo-50/30",
                  ].join(
                    " ",
                  )}
                >
                  <div className="flex gap-4">
                    <div
                      className={[
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-bold",

                        notificacao.lida
                          ? "bg-gray-100 text-gray-600"
                          : "bg-indigo-100 text-indigo-700",
                      ].join(
                        " ",
                      )}
                      aria-hidden="true"
                    >
                      {
                        getIconeNotificacao(
                          notificacao,
                        )
                      }
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-bold text-gray-900">
                            {
                              notificacao.titulo
                            }
                          </h2>

                          <p className="mt-1 text-sm leading-6 text-gray-600">
                            {
                              notificacao.mensagem
                            }
                          </p>
                        </div>

                        {!notificacao.lida && (
                          <span className="inline-flex min-h-7 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">
                            Nova
                          </span>
                        )}
                      </div>

                      <p className="mt-3 text-xs text-gray-500">
                        {
                          formatarDataHora(
                            notificacao.criadaEm,
                          )
                        }
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {getRotaNotificacao(
                          notificacao,
                        ) && (
                          /* Botão abre a ação relacionada à notificação. */
                          <button
                            type="button"
                            onClick={() => {
                              void handleAbrirNotificacao(
                                notificacao,
                              );
                            }}
                            className="min-h-10 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                          >
                            {
                              getRotuloAcao(
                                notificacao,
                              )
                            }
                          </button>
                        )}

                        {!notificacao.lida && (
                          /* Botão marca a notificação como lida sem sair da página. */
                          <button
                            type="button"
                            onClick={() => {
                              void handleMarcarComoLida(
                                notificacao,
                              );
                            }}
                            className="min-h-10 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            Marcar como lida
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ),
            )}
          </div>
        )}
      </section>
    </main>
  );
}
