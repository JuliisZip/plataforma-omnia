export function FooterSistema() {
  const anoAtual = new Date().getFullYear();

  return (
    <footer className="border-t border-gray-200 bg-white">
      <div className="omnia-container-amplo mx-auto flex w-full max-w-7xl flex-col justify-between gap-3 px-4 py-6 text-sm text-gray-600 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <p>
          © {anoAtual} Plataforma Omnia.
        </p>

        <p>
          Projeto acadêmico — Universidade Cruzeiro do Sul
        </p>
      </div>
    </footer>
  );
}