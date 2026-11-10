/*
 * Página de confirmação exibida após a aplicação bem-sucedida de uma atividade. Resume os dados do envio e oferece atalhos para as atividades ou para o painel.
 */

import {
  useLocation,
  useNavigate,
} from "react-router-dom";

import { useTituloPagina } from "../../hooks/useTituloPagina";

import type {
  AplicarAtividadePayload,
} from "../../types/atividade.types";

interface ConfirmacaoEnvioState {
  payload?: AplicarAtividadePayload;
  turmaNome?: string;
}

/* Formata data e hora */
function formatarDataHora(
  data: string | undefined,
): string {
  if (!data) {
    return "Não informada";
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
  ).format(new Date(data));
}

/* Página de confirmação do envio */
export function ConfirmacaoEnvioPage() {
  useTituloPagina(
    "Atividade Aplicada",
  );

  const navigate = useNavigate();
  const location = useLocation();

  const state =
    location.state as
      | ConfirmacaoEnvioState
      | null;

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Botão para voltar às atividades */}
        <button
          type="button"
          onClick={() => {
            navigate(
              "/professor/atividades",
            );
          }}
          className="mb-6 min-h-11 text-sm font-semibold text-gray-600 hover:text-indigo-700"
        >
          ← Voltar para Minhas Atividades
        </button>

        <section className="rounded-xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl text-emerald-700"
            aria-hidden="true"
          >
            ✓
          </div>

          <h1 className="mt-5 text-3xl font-bold text-gray-900">
            Atividade Aplicada com Sucesso
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-gray-600">
            A atividade foi configurada e disponibilizada conforme as informações selecionadas.
          </p>

          {state?.payload && (
            <div className="mx-auto mt-8 max-w-xl rounded-xl bg-gray-50 p-6 text-left">
              <dl className="space-y-4">
                <div>
                  <dt className="text-sm font-semibold text-gray-500">
                    Turma
                  </dt>

                  <dd className="mt-1 font-semibold text-gray-900">
                    {state.turmaNome ??
                      "Turma selecionada"}
                  </dd>
                </div>

                <div>
                  <dt className="text-sm font-semibold text-gray-500">
                    Destinatários
                  </dt>

                  <dd className="mt-1 text-gray-900">
                    {state.payload
                      .tipoDestinatario ===
                    "turma_completa"
                      ? "Turma Completa"
                      : `${state.payload.alunosIds.length} aluno(s) selecionado(s)`}
                  </dd>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm font-semibold text-gray-500">
                      Início
                    </dt>

                    <dd className="mt-1 text-gray-900">
                      {formatarDataHora(state.payload.dataInicio,)}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-sm font-semibold text-gray-500">
                      Encerramento
                    </dt>

                    <dd className="mt-1 text-gray-900">
                      {formatarDataHora(
                        state.payload
                          .dataEncerramento,
                      )}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>
          )}

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            {/* Botão para ver atividades */}
            <button
              type="button"
              onClick={() => {
                navigate(
                  "/professor/atividades",
                );
              }}
              className="min-h-11 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              Ver Minhas Atividades
            </button>

            {/* Botão para voltar ao painel */}
            <button
              type="button"
              onClick={() => {
                navigate("/painel");
              }}
              className="min-h-11 rounded-lg border border-gray-300 bg-white px-6 py-3 font-semibold text-gray-700 hover:bg-gray-50"
            >
              Voltar ao Painel
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}