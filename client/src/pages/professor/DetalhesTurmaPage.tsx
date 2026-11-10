/*
 * Página de detalhes de uma turma.
 *
 * Esta página permite ao professor:
 * - visualizar a turma selecionada;
 * - consultar a quantidade de alunos;
 * - consultar o ano letivo;
 * - visualizar os alunos pertencentes à turma;
 * - identificar a neurodivergência de cada aluno;
 * - acessar os detalhes individuais;
 * - adicionar à turma alunos que já possuem cadastro.
 */

import {
  useCallback,
  useEffect,
  useMemo,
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
  getTurmaPorId,
  removerAlunoDaTurma,
} from "../../services/turmaService";

import {
  adicionarAlunoNaTurma,
  getAlunosDisponiveisParaTurma,
} from "../../services/vinculoAlunoTurmaService";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import type {
  Turma,
} from "../../types/turma.types";

import type {
  AlunoDisponivel,
} from "../../services/vinculoAlunoTurmaService";

import { TurmaForm } from '../../components/professor/TurmaForm';

export function DetalhesTurmaPage() {
  const [editando, setEditando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [erroRemocao, setErroRemocao] = useState('');
  const [buscandoAlunos, setBuscandoAlunos] = useState(false);
  useTituloPagina(
    "Detalhes da Turma",
  );

  const navigate =
    useNavigate();

  const {
    id,
  } =
    useParams<{
      id: string;
    }>();

  const [
    turma,
    setTurma,
  ] =
    useState<
      Turma | null
    >(null);

  const [
    alunosDisponiveis,
    setAlunosDisponiveis,
  ] =
    useState<
      AlunoDisponivel[]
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

  const [
    modalAberto,
    setModalAberto,
  ] =
    useState(false);

  const [
    termoBusca,
    setTermoBusca,
  ] =
    useState("");

  const [
    isAdding,
    setIsAdding,
  ] =
    useState(false);

  const [
    mensagemModal,
    setMensagemModal,
  ] =
    useState<
      string | null
    >(null);

  /*
   * Carrega a turma diretamente do turmaService.
   *
   * Todos os alunos, inclusive os adicionados pelo
   * professor, agora fazem parte da mesma estrutura.
   */
  const carregarTurma =
    useCallback(
      async () => {
        if (!id) {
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
            await getTurmaPorId(
              id,
            );

          if (!resultado) {
            setTurma(
              null,
            );

            setHasError(
              true,
            );

            return;
          }

          setTurma(
            resultado,
          );
        } catch {
          setTurma(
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
        id,
      ],
    );

  useEffect(() => {
    void carregarTurma();
  }, [
    carregarTurma,
  ]);

  /*
   * Filtra os alunos disponíveis pelo nome
   * ou número de matrícula.
   */
  const alunosFiltrados =
    useMemo(
      () => {
        const busca =
          termoBusca
            .trim()
            .toLocaleLowerCase(
              "pt-BR",
            );

        if (!busca) {
          return alunosDisponiveis;
        }

        return alunosDisponiveis.filter(
          (aluno) =>
            aluno.nome
              .toLocaleLowerCase(
                "pt-BR",
              )
              .includes(
                busca,
              ) ||
            aluno.matricula
              .toLocaleLowerCase(
                "pt-BR",
              )
              .includes(
                busca,
              ),
        );
      },
      [
        alunosDisponiveis,
        termoBusca,
      ],
    );

  /*
   * Abre a interface de busca.
   */
  async function abrirAdicionarAluno() {
    if (!id) {
      return;
    }

    setModalAberto(
      true,
    );

    setTermoBusca(
      "",
    );

    setMensagemModal(
      null,
    );

    setBuscandoAlunos(true);
    setAlunosDisponiveis([]);
    try { setAlunosDisponiveis(await getAlunosDisponiveisParaTurma(id)); }
    catch { setMensagemModal('Não foi possível buscar alunos. Feche e tente novamente.'); }
    finally { setBuscandoAlunos(false); }
  }

  function fecharAdicionarAluno() {
    if (isAdding) {
      return;
    }

    setModalAberto(
      false,
    );

    setTermoBusca(
      "",
    );

    setMensagemModal(
      null,
    );
  }

  /*
   * Adiciona o aluno e recarrega a turma.
   *
   * A confirmação permanece somente dentro
   * do modal, conforme definido para a interface.
   */
  async function adicionarAluno(
    aluno:
      AlunoDisponivel,
  ) {
    if (
      !id ||
      isAdding
    ) {
      return;
    }

    try {
      setIsAdding(
        true,
      );

      setMensagemModal(
        null,
      );

      const sucesso =
        await adicionarAlunoNaTurma(
          id,
          aluno.id,
        );

      if (!sucesso) {
        setMensagemModal(
          "Não foi possível adicionar o aluno à turma.",
        );

        return;
      }

      const [
        turmaAtualizada,
        disponiveisAtualizados,
      ] =
        await Promise.all([
          getTurmaPorId(
            id,
          ),

          getAlunosDisponiveisParaTurma(
            id,
          ),
        ]);

      setTurma(
        turmaAtualizada,
      );

      setAlunosDisponiveis(
        disponiveisAtualizados,
      );

      setMensagemModal(
        `${aluno.nome} foi adicionado à turma.`,
      );
    } catch {
      setMensagemModal(
        "Não foi possível adicionar o aluno à turma.",
      );
    } finally {
      setIsAdding(
        false,
      );
    }
  }

  async function removerAluno(alunoId: string, nome: string) {
    if (!id || removendo || !window.confirm(`Remover ${nome} desta turma? A conta do aluno será preservada.`)) return;
    setRemovendo(true); setErroRemocao('');
    try { await removerAlunoDaTurma(id, alunoId); await carregarTurma(); }
    catch { setErroRemocao('Não foi possível remover o aluno. Tente novamente.'); }
    finally { setRemovendo(false); }
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-7xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Carregando turma...
        </div>
      </main>
    );
  }

  if (
    hasError ||
    !turma
  ) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section
          className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-red-50 p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível carregar a turma
          </h1>

          <p className="mt-2 text-red-700">
            A turma informada não foi encontrada ou os dados não puderam ser carregados.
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

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">

        <button
          type="button"
          onClick={() => {
            navigate(
              "/professor/turmas",
            );
          }}
          className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
        >
          ← Minhas Turmas
        </button>

        <header className="mt-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
                Gestão de Turmas
              </p>

              <h1 className="mt-1 text-3xl font-bold text-gray-900">
                {turma.nome}
              </h1>

              <p className="mt-2 text-gray-600">
                Consulte e organize os alunos pertencentes a esta turma.
              </p>
            </div>

            <div className="flex flex-wrap items-stretch gap-3">
              <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Alunos
                </p>

                <p className="mt-1 text-lg font-bold text-gray-900">
                  {turma.alunos.length}
                </p>
              </div>

              <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Ano letivo
                </p>

                <p className="mt-1 text-lg font-bold text-gray-900">
                  {turma.anoLetivo}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  void abrirAdicionarAluno();
                }}
                className="min-h-11 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                + Adicionar aluno
              </button>
            </div>
          </div>
        </header>

        <section
          className="mt-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
          aria-labelledby="titulo-alunos-turma"
        >
          <div className="border-b border-gray-100 pb-5">
            <h2
              id="titulo-alunos-turma"
              className="text-xl font-bold text-gray-900"
            >
              Alunos
            </h2>

            <p className="mt-1 text-sm text-gray-600">
              {turma.alunos.length}{" "}
              {turma.alunos.length ===
              1
                ? "aluno cadastrado"
                : "alunos cadastrados"}{" "}
              nesta turma.
            </p>
          </div>

          {turma.alunos.length ===
          0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-gray-300 p-10 text-center">
              <div
                className="text-4xl"
                aria-hidden="true"
              >
                👤
              </div>

              <h3 className="mt-4 text-lg font-bold text-gray-900">
                Nenhum aluno vinculado
              </h3>

              <p className="mt-1 text-sm text-gray-600">
                Adicione à turma um aluno que já possui cadastro no sistema.
              </p>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-gray-100">
              {turma.alunos.map(
                (
                  aluno,
                ) => (
                  <article
                    key={
                      aluno.id
                    }
                    className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-lg"
                        aria-hidden="true"
                      >
                        👤
                      </div>

                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-gray-900">
                          {aluno.nome}
                        </h3>

                        <p className="mt-1 text-sm text-gray-500">
                          {turma.nome}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button type="button" disabled={removendo} onClick={() => void removerAluno(aluno.id, aluno.nome)} className="min-h-10 rounded-lg border border-red-200 px-3 text-sm text-red-700 disabled:opacity-50">Remover da turma</button>
                      <AtipicidadeBadge
                        atipicidade={
                          aluno.atipicidade
                        }
                      />

                      <button
                        type="button"
                        onClick={() => {
                          navigate(
                            `/professor/turmas/${turma.id}/alunos/${aluno.id}`,
                          );
                        }}
                        className="min-h-10 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                      >
                        Ver aluno
                      </button>
                    </div>
                  </article>
                ),
              )}
            </div>
          )}
        </section>
      </section>

      <section className="mx-auto mt-6 max-w-7xl">
        {erroRemocao && <p role="alert" className="text-red-700">{erroRemocao}</p>}
        <button type="button" onClick={() => setEditando(true)} className="min-h-11 rounded-lg border bg-white px-5 py-2 font-semibold">Editar turma</button>
        {editando && <TurmaForm turma={turma} onCancel={() => setEditando(false)} onSaved={async () => { setEditando(false); await carregarTurma(); }} />}
      </section>

      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onMouseDown={(
            event,
          ) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              fecharAdicionarAluno();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-adicionar-aluno"
            className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-xl"
          >
            <header className="flex items-start justify-between gap-5 border-b border-gray-200 p-6">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
                  {turma.nome}
                </p>

                <h2
                  id="titulo-adicionar-aluno"
                  className="mt-1 text-2xl font-bold text-gray-900"
                >
                  Adicionar aluno
                </h2>

                <p className="mt-2 text-sm text-gray-600">
                  Localize um aluno que já possui cadastro no sistema.
                </p>
              </div>

              <button
                type="button"
                onClick={
                  fecharAdicionarAluno
                }
                disabled={
                  isAdding
                }
                aria-label="Fechar"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl text-gray-500 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ×
              </button>
            </header>

            <div className="p-6">
              <label
                htmlFor="busca-aluno"
                className="block text-sm font-semibold text-gray-700"
              >
                Buscar aluno
              </label>

              <input
                id="busca-aluno"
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
                placeholder="Nome ou matrícula..."
                className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />

              {mensagemModal && (
                <div
                  className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-800"
                  role="status"
                >
                  {mensagemModal}
                </div>
              )}

              {buscandoAlunos && <p role="status" className="mt-4">Buscando alunos cadastrados…</p>}
              <div className="mt-5 max-h-[45vh] overflow-y-auto">
                {alunosFiltrados.length ===
                0 ? (
                  <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                    <p className="font-semibold text-gray-800">
                      Nenhum aluno disponível
                    </p>

                    <p className="mt-1 text-sm text-gray-500">
                      Não encontramos outro aluno disponível para esta busca.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                    {alunosFiltrados.map(
                      (
                        aluno,
                      ) => (
                        <article
                          key={
                            aluno.id
                          }
                          className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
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
                                {aluno.nome}
                              </h3>

                              <p className="mt-1 text-sm text-gray-500">
                                Matrícula{" "}
                                {aluno.matricula}
                              </p>

                              <div className="mt-2">
                                <AtipicidadeBadge
                                  atipicidade={
                                    aluno.atipicidade
                                  }
                                />
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={
                              isAdding
                            }
                            onClick={() => {
                              void adicionarAluno(
                                aluno,
                              );
                            }}
                            className="min-h-10 shrink-0 rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isAdding
                              ? "Adicionando..."
                              : "+ Adicionar"}
                          </button>
                        </article>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>

            <footer className="flex justify-end border-t border-gray-200 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={
                  fecharAdicionarAluno
                }
                disabled={
                  isAdding
                }
                className="min-h-10 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Fechar
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}
