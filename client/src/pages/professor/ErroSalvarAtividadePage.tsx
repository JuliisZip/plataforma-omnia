/*
 * Página exibida quando ocorre erro ao aplicar uma atividade. Permite tentar o envio novamente ou salvar os dados preenchidos como rascunho.
 */

import {
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import { useTituloPagina } from "../../hooks/useTituloPagina";

import type {
  AplicarAtividadePayload,
} from "../../types/atividade.types";

import {
  saveRascunhoAplicacao,
} from "../../utils/rascunhoAplicacaoAtividade";

interface ErroAplicacaoState {
  payload?: AplicarAtividadePayload;
}

/* Página de erro da aplicação */
export function ErroSalvarAtividadePage() {
  useTituloPagina(
    "Erro ao Aplicar Atividade",
  );

  const { id } = useParams<{
    id: string;
  }>();

  const navigate = useNavigate();
  const location = useLocation();

  const state =
    location.state as
      | ErroAplicacaoState
      | null;

  /* Tenta aplicar novamente */
  function handleTentarNovamente() {
    if (!id) {
      return;
    }

    navigate(
      `/professor/atividades/${id}/aplicar`,
      {
        state: {
          rascunho:
            state?.payload,
        },
      },
    );
  }

  /* Salva aplicação como rascunho */
  function handleSalvarRascunho() {
    if (!state?.payload) {
      return;
    }

    saveRascunhoAplicacao(
      state.payload,
    );

    navigate(
      "/professor/atividades",
    );
  }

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

        <section className="rounded-xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <div
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-3xl font-bold text-red-700"
            aria-hidden="true"
          >
            !
          </div>

          <h1 className="mt-5 text-3xl font-bold text-gray-900">
            Não foi Possível Aplicar a Atividade
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-gray-600">
            Ocorreu um erro durante o envio. Você pode tentar novamente ou salvar as informações preenchidas como rascunho.
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            {/* Botão para tentar novamente */}
            <button
              type="button"
              onClick={
                handleTentarNovamente
              }
              className="min-h-11 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              Tentar Novamente
            </button>

            {/* Botão para salvar rascunho */}
            <button
              type="button"
              onClick={
                handleSalvarRascunho
              }
              disabled={
                !state?.payload
              }
              className="min-h-11 rounded-lg border border-gray-300 bg-white px-6 py-3 font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-400"
            >
              Salvar como Rascunho
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}