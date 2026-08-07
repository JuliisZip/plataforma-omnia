/*
 * Página comum de recomendação inteligente. Apresenta o espaço destinado às sugestões de atividades com base no perfil e nas necessidades dos alunos.
 */

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página de recomendação inteligente */
export function RecomendacaoInteligentePage() {
  useTituloPagina("Recomendação Inteligente");

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-6xl">
        <header>
          <h1 className="text-3xl font-bold text-gray-900">
            Recomendação Inteligente
          </h1>

          <p className="mt-2 max-w-2xl text-gray-600">
            Encontre atividades recomendadas de acordo com o
            perfil e as necessidades dos alunos.
          </p>
        </header>

        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
          <h2 className="text-xl font-bold text-gray-900">
            Recomendações em Desenvolvimento
          </h2>

          <p className="mt-3 leading-7 text-gray-600">
            Esta funcionalidade será responsável por apresentar
            sugestões de atividades inclusivas com base nos
            critérios selecionados pelo usuário.
          </p>

          <div className="mt-6 rounded-lg border border-indigo-200 bg-indigo-50 p-5">
            <p className="font-semibold text-indigo-950">
              Funcionalidade prevista
            </p>

            <p className="mt-2 text-sm leading-6 text-indigo-900">
              A integração com o sistema de recomendação será
              implementada em uma próxima etapa do desenvolvimento.
            </p>
          </div>
        </section>
      </section>
    </main>
  );
}