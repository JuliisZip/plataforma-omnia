/*
 * Modal responsável pela criação de uma nova atividade.
 *
 * Toda atividade criada pelo professor é salva
 * inicialmente com status "rascunho".
 */

import {
  useState,
} from "react";

import type {
  Atipicidade,
} from "../../types/atividade.types";

/*
 * Dados preenchidos pelo professor.
 *
 * ID, status e data são definidos posteriormente
 * pelo atividadeService.
 */
export interface NovaAtividadeDados {
  titulo: string;

  disciplina: string;

  nivelEnsino: string;

  tempoEstimadoMinutos:
    number;

  atipicidade:
    Atipicidade;

  descricao: string;

  objetivosAprendizagem:
    string[];

  instrucoesAplicacao:
    string[];
}

interface NovaAtividadeModalProps {
  aberto: boolean;

  salvando?: boolean;

  onFechar: () => void;

  onSalvar: (
    dados:
      NovaAtividadeDados,
  ) =>
    Promise<void> | void;
}

export function NovaAtividadeModal({
  aberto,

  salvando = false,

  onFechar,

  onSalvar,
}: NovaAtividadeModalProps) {
  const [
    titulo,
    setTitulo,
  ] =
    useState("");

  const [
    disciplina,
    setDisciplina,
  ] =
    useState("");

  const [
    nivelEnsino,
    setNivelEnsino,
  ] =
    useState("");

  const [
    tempoEstimadoMinutos,
    setTempoEstimadoMinutos,
  ] =
    useState("");

  const [
    atipicidade,
    setAtipicidade,
  ] =
    useState<Atipicidade>(
      "geral",
    );

  const [
    descricao,
    setDescricao,
  ] =
    useState("");

  const [
    objetivosAprendizagem,
    setObjetivosAprendizagem,
  ] =
    useState<string[]>(
      [],
    );

  const [
    objetivoAtual,
    setObjetivoAtual,
  ] =
    useState("");

  const [
    instrucoesAplicacao,
    setInstrucoesAplicacao,
  ] =
    useState<string[]>(
      [],
    );

  const [
    instrucaoAtual,
    setInstrucaoAtual,
  ] =
    useState("");

  const [
    erro,
    setErro,
  ] =
    useState("");

  /*
   * Limpa todos os campos.
   */
  function limparFormulario() {
    setTitulo("");

    setDisciplina("");

    setNivelEnsino("");

    setTempoEstimadoMinutos(
      "",
    );

    setAtipicidade(
      "geral",
    );

    setDescricao("");

    setObjetivosAprendizagem(
      [],
    );

    setObjetivoAtual("");

    setInstrucoesAplicacao(
      [],
    );

    setInstrucaoAtual("");

    setErro("");
  }

  /*
   * Fecha o modal descartando os dados atuais.
   */
  function handleFechar() {
    if (salvando) {
      return;
    }

    limparFormulario();

    onFechar();
  }

  /*
   * Adiciona objetivo.
   */
  function adicionarObjetivo() {
    const objetivo =
      objetivoAtual.trim();

    if (!objetivo) {
      return;
    }

    setObjetivosAprendizagem(
      (
        atuais,
      ) => [
        ...atuais,
        objetivo,
      ],
    );

    setObjetivoAtual("");
  }

  /*
   * Remove objetivo.
   */
  function removerObjetivo(
    index:
      number,
  ) {
    setObjetivosAprendizagem(
      (
        atuais,
      ) =>
        atuais.filter(
          (
            _,
            indice,
          ) =>
            indice !==
            index,
        ),
    );
  }

  /*
   * Adiciona instrução.
   */
  function adicionarInstrucao() {
    const instrucao =
      instrucaoAtual.trim();

    if (!instrucao) {
      return;
    }

    setInstrucoesAplicacao(
      (
        atuais,
      ) => [
        ...atuais,
        instrucao,
      ],
    );

    setInstrucaoAtual("");
  }

  /*
   * Remove instrução.
   */
  function removerInstrucao(
    index:
      number,
  ) {
    setInstrucoesAplicacao(
      (
        atuais,
      ) =>
        atuais.filter(
          (
            _,
            indice,
          ) =>
            indice !==
            index,
        ),
    );
  }

  /*
   * Valida e envia os dados para a página.
   */
  async function handleSalvar() {
    setErro("");

    if (
      !titulo.trim() ||
      !disciplina.trim() ||
      !nivelEnsino.trim() ||
      !descricao.trim()
    ) {
      setErro(
        "Preencha todos os campos obrigatórios.",
      );

      return;
    }

    const duracao =
      Number(
        tempoEstimadoMinutos,
      );

    if (
      !Number.isFinite(
        duracao,
      ) ||
      duracao <= 0
    ) {
      setErro(
        "Informe uma duração válida.",
      );

      return;
    }

    if (
      objetivosAprendizagem.length ===
      0
    ) {
      setErro(
        "Adicione pelo menos um objetivo de aprendizagem.",
      );

      return;
    }

    if (
      instrucoesAplicacao.length ===
      0
    ) {
      setErro(
        "Adicione pelo menos uma instrução de aplicação.",
      );

      return;
    }

    try {
      await onSalvar(
        {
          titulo:
            titulo.trim(),

          disciplina:
            disciplina.trim(),

          nivelEnsino:
            nivelEnsino.trim(),

          tempoEstimadoMinutos:
            duracao,

          atipicidade,

          descricao:
            descricao.trim(),

          objetivosAprendizagem,

          instrucoesAplicacao,
        },
      );

      limparFormulario();
    } catch {
      setErro(
        "Não foi possível salvar a atividade.",
      );
    }
  }

  if (!aberto) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-nova-atividade"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <header className="flex items-start justify-between border-b border-gray-200 p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
              Banco de Atividades
            </p>

            <h2
              id="titulo-nova-atividade"
              className="mt-1 text-2xl font-bold text-gray-900"
            >
              Nova atividade
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              Preencha os dados da atividade. Ela será salva inicialmente como rascunho.
            </p>
          </div>

          <button
            type="button"
            onClick={
              handleFechar
            }
            disabled={
              salvando
            }
            aria-label="Fechar"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-xl text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ×
          </button>
        </header>

        <div className="overflow-y-auto p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="nova-atividade-titulo"
                className="text-sm font-semibold text-gray-800"
              >
                Título *
              </label>

              <input
                id="nova-atividade-titulo"
                type="text"
                value={
                  titulo
                }
                onChange={(
                  event,
                ) => {
                  setTitulo(
                    event.target.value,
                  );
                }}
                placeholder="Ex.: Cores e emoções"
                className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <div>
              <label
                htmlFor="nova-atividade-disciplina"
                className="text-sm font-semibold text-gray-800"
              >
                Disciplina *
              </label>

              <input
                id="nova-atividade-disciplina"
                type="text"
                value={
                  disciplina
                }
                onChange={(
                  event,
                ) => {
                  setDisciplina(
                    event.target.value,
                  );
                }}
                placeholder="Ex.: Matemática"
                className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <div>
              <label
                htmlFor="nova-atividade-nivel"
                className="text-sm font-semibold text-gray-800"
              >
                Nível de ensino *
              </label>

              <input
                id="nova-atividade-nivel"
                type="text"
                value={
                  nivelEnsino
                }
                onChange={(
                  event,
                ) => {
                  setNivelEnsino(
                    event.target.value,
                  );
                }}
                placeholder="Ex.: 5º Ano"
                className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 px-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <div>
              <label
                htmlFor="nova-atividade-atipicidade"
                className="text-sm font-semibold text-gray-800"
              >
                Neurodivergência / perfil *
              </label>

              <select
                id="nova-atividade-atipicidade"
                value={
                  atipicidade
                }
                onChange={(
                  event,
                ) => {
                  setAtipicidade(
                    event.target.value as Atipicidade,
                  );
                }}
                className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              >
                <option value="geral">
                  Geral
                </option>

                <option value="tdah">
                  TDAH
                </option>

                <option value="tea">
                  TEA
                </option>

                <option value="dislexia">
                  Dislexia
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="nova-atividade-duracao"
                className="text-sm font-semibold text-gray-800"
              >
                Duração estimada *
              </label>

              <div className="mt-2 flex items-center gap-3">
                <input
                  id="nova-atividade-duracao"
                  type="number"
                  min="1"
                  value={
                    tempoEstimadoMinutos
                  }
                  onChange={(
                    event,
                  ) => {
                    setTempoEstimadoMinutos(
                      event.target.value,
                    );
                  }}
                  placeholder="30"
                  className="min-h-11 w-full rounded-lg border border-gray-300 px-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                />

                <span className="text-sm text-gray-500">
                  minutos
                </span>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="nova-atividade-descricao"
                className="text-sm font-semibold text-gray-800"
              >
                Sobre a atividade *
              </label>

              <textarea
                id="nova-atividade-descricao"
                value={
                  descricao
                }
                onChange={(
                  event,
                ) => {
                  setDescricao(
                    event.target.value,
                  );
                }}
                rows={
                  4
                }
                placeholder="Descreva a proposta da atividade..."
                className="mt-2 w-full resize-y rounded-lg border border-gray-300 p-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
            </div>
          </div>

          <section className="mt-8 border-t border-gray-200 pt-6">
            <h3 className="text-lg font-bold text-gray-900">
              Objetivos de Aprendizagem
            </h3>

            <p className="mt-1 text-sm text-gray-600">
              Adicione pelo menos um objetivo.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={
                  objetivoAtual
                }
                onChange={(
                  event,
                ) => {
                  setObjetivoAtual(
                    event.target.value,
                  );
                }}
                onKeyDown={(
                  event,
                ) => {
                  if (
                    event.key ===
                    "Enter"
                  ) {
                    event.preventDefault();

                    adicionarObjetivo();
                  }
                }}
                placeholder="Digite um objetivo"
                className="min-h-11 flex-1 rounded-lg border border-gray-300 px-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />

              <button
                type="button"
                onClick={
                  adicionarObjetivo
                }
                className="min-h-11 rounded-lg border border-indigo-600 px-5 font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                + Adicionar
              </button>
            </div>

            {objetivosAprendizagem.length >
              0 && (
              <ol className="mt-4 space-y-3">
                {objetivosAprendizagem.map(
                  (
                    objetivo,
                    index,
                  ) => (
                    <li
                      key={`${objetivo}-${index}`}
                      className="flex items-center gap-3 rounded-lg bg-gray-50 p-3"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                        {index + 1}
                      </span>

                      <span className="flex-1 text-sm text-gray-700">
                        {
                          objetivo
                        }
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          removerObjetivo(
                            index,
                          );
                        }}
                        className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                      >
                        Remover
                      </button>
                    </li>
                  ),
                )}
              </ol>
            )}
          </section>

          <section className="mt-8 border-t border-gray-200 pt-6">
            <h3 className="text-lg font-bold text-gray-900">
              Instruções de Aplicação
            </h3>

            <p className="mt-1 text-sm text-gray-600">
              Informe a sequência que deverá ser seguida durante a atividade.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={
                  instrucaoAtual
                }
                onChange={(
                  event,
                ) => {
                  setInstrucaoAtual(
                    event.target.value,
                  );
                }}
                onKeyDown={(
                  event,
                ) => {
                  if (
                    event.key ===
                    "Enter"
                  ) {
                    event.preventDefault();

                    adicionarInstrucao();
                  }
                }}
                placeholder="Digite uma instrução"
                className="min-h-11 flex-1 rounded-lg border border-gray-300 px-4 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />

              <button
                type="button"
                onClick={
                  adicionarInstrucao
                }
                className="min-h-11 rounded-lg border border-indigo-600 px-5 font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                + Adicionar
              </button>
            </div>

            {instrucoesAplicacao.length >
              0 && (
              <ol className="mt-4 space-y-3">
                {instrucoesAplicacao.map(
                  (
                    instrucao,
                    index,
                  ) => (
                    <li
                      key={`${instrucao}-${index}`}
                      className="flex items-center gap-3 rounded-lg bg-gray-50 p-3"
                    >
                      <span className="font-bold text-indigo-600">
                        {index + 1}.
                      </span>

                      <span className="flex-1 text-sm text-gray-700">
                        {
                          instrucao
                        }
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          removerInstrucao(
                            index,
                          );
                        }}
                        className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                      >
                        Remover
                      </button>
                    </li>
                  ),
                )}
              </ol>
            )}
          </section>

          <section className="mt-8 border-t border-gray-200 pt-6">
            <h3 className="text-lg font-bold text-gray-900">
              Materiais e Anexos
            </h3>

            <div className="mt-4 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-5 text-sm text-gray-600">
              O envio de arquivos será disponibilizado após a integração com a API.
              O rascunho pode ser salvo sem anexos.
            </div>
          </section>

          {erro && (
            <div
              className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              role="alert"
            >
              {
                erro
              }
            </div>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-3 border-t border-gray-200 bg-gray-50 p-6 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={
              handleFechar
            }
            disabled={
              salvando
            }
            className="min-h-11 rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={() => {
              void handleSalvar();
            }}
            disabled={
              salvando
            }
            className="min-h-11 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {salvando
              ? "Salvando..."
              : "Salvar Rascunho"}
          </button>
        </footer>
      </div>
    </div>
  );
}