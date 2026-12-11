import { useState } from 'react';
import { IconeInterface } from './IconeInterface';
import { useLocation } from 'react-router-dom';
import { ConfiguracoesAcessibilidadeModal } from './ConfiguracoesAcessibilidadeModal';

const ROTAS_PUBLICAS = new Set(['/', '/login', '/cadastro', '/recuperar-senha', '/redefinir-senha']);

/** Acesso às mesmas preferências globais nas páginas sem login. */
export function AcessibilidadePublica() {
  const { pathname } = useLocation();
  if (!ROTAS_PUBLICAS.has(pathname)) return null;
  return <ControlePublico key={pathname} />;
}

function ControlePublico() {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Abrir configurações de acessibilidade"
        title="Acessibilidade"
        className="fixed bottom-4 right-4 z-[60] inline-flex min-h-11 items-center gap-2 rounded-full border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow-md hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
      >
        <IconeInterface tipo="acessibilidade" />
        <span className="hidden sm:inline">Acessibilidade</span>
      </button>
      <ConfiguracoesAcessibilidadeModal aberto={aberto} onFechar={() => setAberto(false)} />
    </>
  );
}
