/*
 * Página exibida quando uma rota não existe. Informa o erro 404 e oferece opções para voltar ao painel ou à página anterior.
 */

import { Link } from "react-router-dom";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página de erro 404 */
export function PaginaNaoEncontrada() {
  useTituloPagina("Página Não Encontrada");

  return (
    <main className="px-4 py-12 sm:px-8">
      <section className="mx-auto max-w-3xl rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm sm:p-12">
        <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">
          Erro 404
        </p>

        <h1 className="mt-3 text-3xl font-bold text-gray-900">
          Página Não Encontrada
        </h1>

        <p className="mx-auto mt-4 max-w-xl leading-7 text-gray-600">
          A página que você tentou acessar não existe, foi removida ou
          teve o endereço alterado.
        </p>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          {/* Link para voltar ao painel */}
          <Link
            to="/painel"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Voltar ao Painel
          </Link>

          {/* Botão para voltar à página anterior */}
          <button
            type="button"
            onClick={() => {
              window.history.back();
            }}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-700 transition hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Voltar à Página Anterior
          </button>
        </div>
      </section>
    </main>
  );
}