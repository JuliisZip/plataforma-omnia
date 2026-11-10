interface PaginaEmConstrucaoProps {
  titulo: string;
}

export function PaginaEmConstrucao({
  titulo,
}: PaginaEmConstrucaoProps) {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <section className="mx-auto max-w-5xl rounded-lg bg-white p-8 shadow-sm">
        <span className="text-sm font-semibold text-indigo-600">
             Plataforma Omnia
        </span>

        <h1 className="mt-2 text-2xl font-bold text-gray-900">
          {titulo}
        </h1>

        <p className="mt-3 text-gray-600">
          Esta página está preparada para iniciar o desenvolvimento.
        </p>
      </section>
    </main>
  );
}