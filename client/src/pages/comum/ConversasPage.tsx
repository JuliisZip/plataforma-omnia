/*
 * Página de conversas do sistema. Apresenta o espaço destinado à comunicação entre professores, psicólogos e demais usuários.
 */

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página de conversas */
export function ConversasPage() {
  useTituloPagina("Conversas");

  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-6xl">
        <header>
          <h1 className="text-3xl font-bold text-gray-900">
            Conversas
          </h1>

          <p className="mt-2 max-w-2xl text-gray-600">
            Acompanhe mensagens e comunicações relacionadas às
            atividades e aos processos de validação.
          </p>
        </header>

        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
          <h2 className="text-xl font-bold text-gray-900">
            Canal de Conversas
          </h2>

          <p className="mt-3 leading-7 text-gray-600">
            Esta área será utilizada para a comunicação entre
            professores, psicólogos e demais usuários da plataforma.
          </p>

          <div className="mt-6 rounded-lg border border-indigo-200 bg-indigo-50 p-5">
            <p className="font-semibold text-indigo-950">
              Funcionalidade em desenvolvimento
            </p>

            <p className="mt-2 text-sm leading-6 text-indigo-900">
              A listagem de contatos, o histórico de mensagens e o
              envio de novas conversas serão implementados em uma
              próxima etapa.
            </p>
          </div>
        </section>
      </section>
    </main>
  );
}