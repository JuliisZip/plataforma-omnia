/*
 * Página responsável por apresentar os detalhes completos de uma atividade.
 *
 * Exibe:
 * - informações gerais da atividade;
 * - neurodivergência e status;
 * - envio de rascunhos para a Curadoria;
 * - marcação de atividade aprovada ou recusada;
 * - aviso resumido quando a atividade foi recusada;
 * - acesso ao histórico da Curadoria;
 * - solicitações de ajustes;
 * - objetivos;
 * - instruções;
 * - materiais e anexos;
 * - favoritos;
 * - aplicação da atividade;
 * - resumo da publicação quando a atividade já foi aplicada.
 */

import { anexosHabilitados } from "../../config/anexosUi";
import { MateriaisDaVersao } from "../../components/anexos/MateriaisDaVersao";
import { leituraDaVersao, mensagemDeEnvioComAnexos } from "../../services/anexosService";
import { PublicarMaterial } from '../comum/BibliotecaPage';
import { VersoesAtividade } from '../../components/professor/VersoesAtividade';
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
  StatusAtividadeBadge,
} from "../../components/shared/StatusAtividadeBadge";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  enviarAtividadeParaCuradoria,
  getAplicacoesAtividade,
  getAtividadeById,
  getVersoesAtividade,
} from "../../services/atividadeService";

import {
  getTurmaPorId,
} from "../../services/turmaService";

import {
  getHistoricoValidacoes,
} from "../../services/historicoValidacoesService";

import type {
  AplicacaoAtividadeSalvaMock,
} from "../../services/atividadeService";

import type {
  AtividadeDetalhada,
} from "../../types/atividade.types";

import type {
  Turma,
} from "../../types/turma.types";

import type {
  RegistroValidacaoCuradoria,
} from "../../types/curadoria.types";

import {
  getAtividadesFavoritas,
  toggleAtividadeFavorita,
} from "../../utils/favoritosAtividade";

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
  ).format(
    new Date(dataIso),
  );
}

function formatarDataHora(
  dataIso: string,
): string {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(
    new Date(dataIso),
  );
}

function formatarDataHoraFormulario(
  valor: string,
): string {
  if (!valor) {
    return "Não informado";
  }

  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return valor;
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(data);
}

function ordenarValidacoes(
  registros:
    RegistroValidacaoCuradoria[],
): RegistroValidacaoCuradoria[] {
  return [
    ...registros,
  ].sort(
    (
      registroA,
      registroB,
    ) =>
      new Date(
        registroB.validadoEm,
      ).getTime() -
      new Date(
        registroA.validadoEm,
      ).getTime(),
  );
}

export function DetalhesAtividadePage() {
  useTituloPagina(
    "Detalhes da Atividade",
  );

  const {
    id,
  } =
    useParams<{
      id: string;
    }>();

  const navigate =
    useNavigate();

  const [
    atividade,
    setAtividade,
  ] =
    useState<
      AtividadeDetalhada | null
    >(null);

  const [
    aplicacoes,
    setAplicacoes,
  ] =
    useState<
      AplicacaoAtividadeSalvaMock[]
    >([]);

  const [
    turmasPublicacao,
    setTurmasPublicacao,
  ] =
    useState<
      Record<string, Turma | null>
    >({});

  // Número da versão distribuída em cada aplicação, indexado pelo ID da versão.
  const [
    numerosVersao,
    setNumerosVersao,
  ] =
    useState<
      Record<string, number>
    >({});

  const [
    validacoesAtividade,
    setValidacoesAtividade,
  ] =
    useState<
      RegistroValidacaoCuradoria[]
    >([]);

  const [
    isFavorita,
    setIsFavorita,
  ] =
    useState(false);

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

  const [
    enviandoCuradoria,
    setEnviandoCuradoria,
  ] =
    useState(false);

  const [
    erroEnvioCuradoria,
    setErroEnvioCuradoria,
  ] =
    useState("");

  const [
    mensagemEnvioCuradoria,
    setMensagemEnvioCuradoria,
  ] =
    useState("");

  const carregarAtividade =
    useCallback(
      async () => {
        if (!id) {
          setHasError(true);
          setIsLoading(false);
          return;
        }

        setIsLoading(true);
        setHasError(false);

        try {
          const [
            resultado,
            aplicacoesEncontradas,
          ] =
            await Promise.all([
              getAtividadeById(id),
              getAplicacoesAtividade(id),
            ]);

          setAtividade(
            resultado,
          );

          setAplicacoes(
            aplicacoesEncontradas,
          );

          setIsFavorita((await getAtividadesFavoritas()).includes(id));

          // Uma consulta por turma distinta; a falha em uma turma não impede as demais.
          const turmas: Record<string, Turma | null> = {};

          for (const turmaId of new Set(
            aplicacoesEncontradas.map(
              (aplicacao) =>
                aplicacao.turmaId,
            ),
          )) {
            try {
              turmas[turmaId] =
                await getTurmaPorId(
                  turmaId,
                );
            } catch {
              turmas[turmaId] =
                null;
            }
          }

          setTurmasPublicacao(
            turmas,
          );

          // A versão atual já vem nos detalhes; o histórico só é consultado se alguma
          // distribuição usou uma versão anterior. Sem ele, o número da versão é omitido.
          const numeros: Record<string, number> = {};

          if (resultado.versaoId && resultado.numeroVersao) {
            numeros[resultado.versaoId] =
              resultado.numeroVersao;
          }

          if (
            aplicacoesEncontradas.some(
              (aplicacao) =>
                !(aplicacao.versaoId in numeros),
            )
          ) {
            try {
              for (const versao of await getVersoesAtividade(id)) {
                if (versao.versaoId && versao.numeroVersao) {
                  numeros[versao.versaoId] =
                    versao.numeroVersao;
                }
              }
            } catch {
              // Mantém apenas o número da versão atual.
            }
          }

          setNumerosVersao(
            numeros,
          );

          try {
            const historico =
              await getHistoricoValidacoes();

            const registrosDaAtividade =
              ordenarValidacoes(
                historico.filter(
                  (
                    registro,
                  ) =>
                    registro.atividadeId ===
                    id,
                ),
              );

            setValidacoesAtividade(
              registrosDaAtividade,
            );
          } catch {
            setValidacoesAtividade(
              [],
            );
          }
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
      void carregarAtividade();
    },
    [
      carregarAtividade,
    ],
  );

  async function handleFavoritar() {
    if (!atividade) {
      return;
    }

    const novoEstado = await toggleAtividadeFavorita(atividade.id);

    setIsFavorita(
      novoEstado,
    );
  }

  function handleAplicar() {
    if (
      !atividade ||
      atividade.status !==
        "validada"
    ) {
      return;
    }

    navigate(
      `/professor/atividades/${atividade.id}/aplicar`,
    );
  }

  async function handleEnviarCuradoria() {
    if (
      !atividade ||
      atividade.status !==
        "rascunho" ||
      enviandoCuradoria
    ) {
      return;
    }

    const confirmou =
      window.confirm(
        "Deseja enviar esta atividade para a Curadoria? Após o envio, ela ficará em análise.",
      );

    if (!confirmou) {
      return;
    }

    setEnviandoCuradoria(
      true,
    );

    setErroEnvioCuradoria(
      "",
    );

    setMensagemEnvioCuradoria(
      "",
    );

    try {
      const atividadeAtualizada =
        await enviarAtividadeParaCuradoria(
          atividade,
        );

      setAtividade(
        atividadeAtualizada,
      );

      setMensagemEnvioCuradoria(
        "Atividade enviada para a Curadoria com sucesso.",
      );
    } catch (error) {
      const mensagemDosAnexos = anexosHabilitados() ? await mensagemDeEnvioComAnexos(error) : undefined;
      setErroEnvioCuradoria(
        mensagemDosAnexos ??
        (error instanceof Error
          ? error.message
          : "Não foi possível enviar a atividade para a Curadoria."),
      );
    } finally {
      setEnviandoCuradoria(
        false,
      );
    }
  }

  function handleAbrirHistorico() {
    if (!atividade) {
      return;
    }

    navigate(
      `/professor/atividades/${atividade.id}/historico-curadoria`,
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
            <button
              type="button"
              onClick={() => {
                void carregarAtividade();
              }}
              className="min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
            >
              Tentar Novamente
            </button>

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

  const podeAplicar = atividade.status === 'validada';

  const temHistoricoCuradoria =
    validacoesAtividade.length >
    0;

  const ultimaValidacao =
    validacoesAtividade.find(registro => registro.versaoId === atividade.versaoId) ??
    null;

  const ultimaAprovacao =
    ultimaValidacao?.decisao ===
    "aprovada"
      ? ultimaValidacao
      : null;

  const ultimaRecusa =
    ultimaValidacao?.decisao ===
    "recusada"
      ? ultimaValidacao
      : null;

  const responsavelAprovacao =
    ultimaAprovacao
      ?.responsavelNome ??
    atividade.validadaPor;

  const dataAprovacao =
    ultimaAprovacao
      ?.validadoEm ??
    atividade.validadaEm;

  const turmaDe = (
    aplicacao: AplicacaoAtividadeSalvaMock,
  ) =>
    turmasPublicacao[
      aplicacao.turmaId
    ] ?? null;

  const alunosDe = (
    aplicacao: AplicacaoAtividadeSalvaMock,
  ) =>
    aplicacao.tipoDestinatario ===
    "alunos_especificos"
      ? (turmaDe(aplicacao)?.alunos.filter(
          (
            aluno,
          ) =>
            aplicacao.alunosIds.includes(
              aluno.id,
            ),
        ) ?? [])
      : [];

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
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

        {mensagemEnvioCuradoria && (
          <div
            className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-800"
            role="status"
          >
            ✓{" "}
            {
              mensagemEnvioCuradoria
            }
          </div>
        )}

        {erroEnvioCuradoria && (
          <div
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-700"
            role="alert"
          >
            {
              erroEnvioCuradoria
            }
          </div>
        )}

        <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b p-6">
            <span>Versão {atividade.numeroVersao}</span>
            {['rascunho', 'validada', 'recusada'].includes(atividade.status) && <button className="min-h-11 rounded border px-4 text-indigo-700" onClick={() => navigate(`/professor/atividades/${atividade.id}/editar`)}>Editar atividade</button>}
          </div>
          {atividade.origem&&<p className="p-4">Material original: {atividade.origem.credito} · {atividade.origem.origem_publica} · versão {atividade.origem.versao_numero}. Adaptação: {atividade.origem.adaptador}.</p>}
          {atividade.status==='validada'&&!atividade.origem&&<PublicarMaterial key={`publicar-${atividade.versaoId}`} atividade={atividade}/>}
          <VersoesAtividade key={`versoes-${atividade.versaoId}`} id={atividade.id} />
          <header className="border-b border-gray-200 p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
              <div className="min-w-0">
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

                  {aplicacoes.length > 0 && (
                    <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
                      Distribuída
                    </span>
                  )}
                </div>

                <h1 className="mt-4 text-3xl font-bold text-gray-900">
                  {
                    atividade.titulo
                  }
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
                <div className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 lg:min-w-56">
                  <p className="font-semibold text-emerald-800">
                    ✓ Conteúdo Validado
                  </p>

                  {responsavelAprovacao && (
                    <p className="mt-1 text-sm text-emerald-700">
                      {
                        responsavelAprovacao
                      }
                    </p>
                  )}

                  {dataAprovacao && (
                    <p className="mt-1 text-xs text-emerald-800">
                      Validado em{" "}
                      {formatarData(
                        dataAprovacao,
                      )}
                    </p>
                  )}
                </div>
              )}

              {atividade.status ===
                "recusada" && (
                <div className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-5 py-4 lg:min-w-56">
                  <p className="font-semibold text-red-800">
                    ✕ Conteúdo Recusado
                  </p>

                  {ultimaRecusa
                    ?.responsavelNome && (
                    <p className="mt-1 text-sm text-red-700">
                      {
                        ultimaRecusa.responsavelNome
                      }
                    </p>
                  )}

                  {ultimaRecusa
                    ?.validadoEm && (
                    <p className="mt-1 text-xs text-red-600">
                      Recusado em{" "}
                      {formatarData(
                        ultimaRecusa.validadoEm,
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          </header>

          <div className="space-y-10 p-6 sm:p-8">
            {atividade.status ===
              "rascunho" && (
              <section className="rounded-xl border border-gray-200 bg-gray-50 p-5">
                <h2 className="font-bold text-gray-900">
                  Atividade em rascunho
                </h2>

                <p className="mt-2 text-sm leading-6 text-gray-600">
                  Esta atividade ainda não foi enviada para análise. Confira o conteúdo e, quando estiver pronta, envie para a Curadoria.
                </p>
              </section>
            )}

            {atividade.status ===
              "em_analise" && (
              <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
                <h2 className="font-bold text-indigo-950">
                  Aguardando análise da Curadoria
                </h2>

                <p className="mt-2 text-sm leading-6 text-indigo-800">
                  Esta atividade já foi encaminhada para a primeira análise e aguarda avaliação da equipe de Curadoria.
                </p>
              </section>
            )}

            {atividade.status ===
              "recusada" && (
              <section className="rounded-xl border border-red-200 bg-red-50 p-6">
                <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                  <div className="flex items-start gap-4">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-xl font-bold text-red-700"
                      aria-hidden="true"
                    >
                      ✕
                    </div>

                    <div>
                      <h2 className="text-xl font-bold text-red-950">
                        Atividade recusada pela curadoria
                      </h2>

                      <p className="mt-2 max-w-2xl leading-7 text-red-900">
                        A atividade não atendeu aos critérios necessários para validação.
                        Consulte o histórico da curadoria para visualizar os pareceres
                        registrados pelo psicólogo responsável e entender os motivos da
                        recusa.
                      </p>

                      {ultimaRecusa && (
                        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-red-800">
                          <span>
                            <strong>
                              Responsável:
                            </strong>{" "}
                            {
                              ultimaRecusa.responsavelNome
                            }
                          </span>

                          <span>
                            <strong>
                              Data:
                            </strong>{" "}
                            {formatarData(
                              ultimaRecusa.validadoEm,
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {temHistoricoCuradoria && (
                    <button
                      type="button"
                      onClick={
                        handleAbrirHistorico
                      }
                      className="min-h-11 shrink-0 rounded-lg bg-red-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-800 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
                    >
                      Ver Histórico da Curadoria
                    </button>
                  )}
                </div>
              </section>
            )}

            {atividade.status ===
              "ajustes_solicitados" &&
              atividade.solicitacaoAjuste && (
                <section className="rounded-xl border border-amber-300 bg-amber-50 p-6">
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
                        (
                          categoria,
                        ) => (
                          <span
                            key={
                              categoria
                            }
                            className="rounded-full border border-amber-300 bg-white px-3 py-1 text-sm font-medium text-amber-900"
                          >
                            {
                              categoria
                            }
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
                      {
                        atividade.solicitacaoAjuste.ajustesObrigatorios
                      }
                    </p>
                  </div>

                  {atividade.solicitacaoAjuste.sugestaoPratica && (
                    <div className="mt-6 rounded-lg bg-white p-5">
                      <h3 className="font-semibold text-gray-900">
                        Sugestão da Curadoria
                      </h3>

                      <p className="mt-2 leading-7 text-gray-600">
                        {
                          atividade.solicitacaoAjuste.sugestaoPratica
                        }
                      </p>
                    </div>
                  )}

                  <div className="mt-6 border-t border-amber-200 pt-4 text-sm text-gray-600">
                    <p>
                      <strong>
                        Solicitado por:
                      </strong>{" "}
                      {
                        atividade.solicitacaoAjuste.solicitadoPor
                      }
                    </p>

                    <p className="mt-1">
                      <strong>
                        Data:
                      </strong>{" "}
                      {formatarData(
                        atividade.solicitacaoAjuste.solicitadoEm,
                      )}
                    </p>
                  </div>
                </section>
              )}

            {temHistoricoCuradoria &&
              atividade.status !==
                "recusada" && (
                <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="font-bold text-indigo-950">
                        Histórico da Curadoria
                      </h2>

                      <p className="mt-1 text-sm leading-6 text-indigo-800">
                        Esta atividade já possui registros de revisão. Consulte o histórico
                        para acompanhar decisões, pareceres e alterações realizadas durante
                        o processo de validação.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={
                        handleAbrirHistorico
                      }
                      className="min-h-11 shrink-0 rounded-lg border border-indigo-600 bg-white px-5 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                    >
                      Ver Histórico da Curadoria
                    </button>
                  </div>
                </section>
              )}

            <section>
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
                        {
                          objetivo
                        }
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
                          {
                            instrucao
                          }
                        </p>
                      </div>
                    </li>
                  ),
                )}
              </ol>
            </section>

            {anexosHabilitados() && atividade.versaoId ? (<MateriaisDaVersao key={atividade.versaoId} servico={leituraDaVersao(atividade.versaoId)} perspectiva="professor" nivelDoTitulo={2} />) : (<section>
              <h2 className="text-xl font-bold text-gray-900">
                Materiais e Anexos
              </h2>

              {atividade.anexos.length >
              0 ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {atividade.anexos.map(
                    (
                      anexo,
                    ) => (
                      <div
                        key={
                          anexo.id
                        }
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
                            {
                              anexo.nome
                            }
                          </p>

                          <p className="mt-1 text-sm text-gray-500">
                            {
                              anexo.tipo
                            }
                            {" • "}
                            {
                              anexo.tamanho
                            }
                          </p>
                        </div>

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
              ) : (
                <p className="mt-4 text-gray-500">
                  Nenhum material ou anexo foi adicionado a esta atividade.
                </p>
              )}
            </section>)}
          </div>

          <footer className="border-t border-gray-200 bg-gray-50 p-6 sm:p-8">
            {aplicacoes.length > 0 && (
              <section
                aria-labelledby="titulo-distribuicoes"
                className="mb-6 space-y-4"
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                    Distribuições
                  </p>

                  <h2
                    id="titulo-distribuicoes"
                    className="mt-1 text-xl font-bold text-gray-900"
                  >
                    {aplicacoes.length === 1
                      ? "Atividade distribuída 1 vez"
                      : `Atividade distribuída ${aplicacoes.length} vezes`}
                  </h2>

                  <p className="mt-1 text-sm text-gray-600">
                    Da distribuição mais recente para a mais antiga.
                  </p>
                </div>

                <ol className="space-y-4">
                  {aplicacoes.map(
                    (
                      aplicacao,
                      indice,
                    ) => {
                      const turma =
                        turmaDe(
                          aplicacao,
                        );

                      const alunos =
                        alunosDe(
                          aplicacao,
                        );

                      return (
                        <li
                          key={
                            aplicacao.id
                          }
                          aria-labelledby={`distribuicao-${aplicacao.id}`}
                          className="space-y-3 rounded-lg border border-gray-200 bg-white p-5"
                        >
                          <h3
                            id={`distribuicao-${aplicacao.id}`}
                            className="font-bold text-gray-900"
                          >
                            Distribuição{" "}
                            {aplicacoes.length -
                              indice}
                            :{" "}
                            {turma?.nome ??
                              "Turma não localizada"}
                          </h3>

                          {numerosVersao[
                            aplicacao.versaoId
                          ] && (
                            <p className="text-sm font-semibold text-gray-600">
                              Versão{" "}
                              {
                                numerosVersao[
                                  aplicacao.versaoId
                                ]
                              }
                            </p>
                          )}

                          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                Distribuída em
                              </dt>

                              <dd className="mt-1 font-semibold text-gray-900">
                                {formatarDataHora(
                                  aplicacao.aplicadaEm,
                                )}
                              </dd>
                            </div>

                            <div>
                              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                Início
                              </dt>

                              <dd className="mt-1 font-semibold text-gray-900">
                                {formatarDataHoraFormulario(
                                  aplicacao.dataInicio,
                                )}
                              </dd>
                            </div>

                            <div>
                              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                Encerramento
                              </dt>

                              <dd className="mt-1 font-semibold text-gray-900">
                                {formatarDataHoraFormulario(
                                  aplicacao.dataEncerramento,
                                )}
                              </dd>
                            </div>

                            <div>
                              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                Destinatários
                              </dt>

                              <dd className="mt-1 font-semibold text-gray-900">
                                {aplicacao.tipoDestinatario ===
                                "turma_completa"
                                  ? `Turma inteira${turma ? ` — ${turma.alunos.length} alunos` : ""}`
                                  : alunos.length >
                                      0
                                    ? alunos
                                        .map(
                                          (
                                            aluno,
                                          ) =>
                                            aluno.nome,
                                        )
                                        .join(
                                          ", ",
                                        )
                                    : "Alunos específicos"}
                              </dd>
                            </div>
                          </dl>

                          {aplicacao.observacoes && (
                            <p className="leading-6 text-gray-700">
                              <strong>
                                Orientações enviadas:
                              </strong>{" "}
                              {
                                aplicacao.observacoes
                              }
                            </p>
                          )}
                        </li>
                      );
                    },
                  )}
                </ol>
              </section>
            )}

            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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

              {atividade.status ===
              "rascunho" ? (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => {
                      void handleEnviarCuradoria();
                    }}
                    disabled={
                      enviandoCuradoria
                    }
                    className="min-h-11 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {enviandoCuradoria
                      ? "Enviando..."
                      : "Enviar para Curadoria"}
                  </button>

                  <p className="mt-2 max-w-xs text-sm text-gray-500">
                    A atividade será encaminhada para a primeira análise.
                  </p>
                </div>
              ) : atividade.status ===
                "em_analise" ? (
                <div className="text-right">
                  <span className="inline-flex min-h-11 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-5 py-3 font-semibold text-indigo-700">
                    Aguardando Curadoria
                  </span>

                  <p className="mt-2 max-w-xs text-sm text-gray-500">
                    A atividade já foi enviada e está aguardando análise.
                  </p>
                </div>
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={
                      handleAplicar
                    }
                    disabled={
                      !podeAplicar
                    }
                    aria-describedby={
                      aplicacoes.length > 0
                        ? "ajuda-aplicar"
                        : undefined
                    }
                    className={[
                      "min-h-11 rounded-lg px-6 py-3",
                      "font-semibold transition",
                      "focus:outline-none focus:ring-2",
                      "focus:ring-indigo-500 focus:ring-offset-2",

                      podeAplicar
                        ? "bg-indigo-600 text-white hover:bg-indigo-700"
                        : "cursor-not-allowed bg-gray-200 text-gray-500",
                    ].join(
                      " ",
                    )}
                  >
                    Aplicar Atividade
                  </button>

                  {aplicacoes.length > 0 && (
                    <p
                      id="ajuda-aplicar"
                      className="mt-2 max-w-xs text-sm text-gray-500"
                    >
                      Esta atividade já foi distribuída. Você pode distribuí-la
                      novamente para outra turma ou período.
                    </p>
                  )}

                  {!podeAplicar && (
                    <p className="mt-2 max-w-xs text-sm text-gray-500">
                      {atividade.status ===
                      "recusada"
                        ? "Esta atividade foi recusada pela curadoria e não pode ser aplicada."
                        : atividade.status ===
                            "ajustes_solicitados"
                          ? "Esta atividade possui ajustes pendentes e precisa ser corrigida antes de ser aplicada."
                          : "A atividade precisa ser validada antes da distribuição."}
                    </p>
                  )}
                </div>
              )}
            </div>
          </footer>
        </article>
      </div>
    </main>
  );
}
