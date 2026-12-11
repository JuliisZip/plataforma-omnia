import { Outlet } from "react-router-dom";

import { FooterSistema } from "./FooterSistema";
import { HeaderSistema } from "./HeaderSistema";
import { TrilhaInterna } from "./TrilhaNavegacao";

export function SistemaLayout() {
  return (
    <div className="omnia-layout-interno flex min-h-screen min-w-0 flex-col bg-gray-50">
      <a href="#omnia-conteudo" className="omnia-pular-conteudo" onClick={(evento) => {
        const destino = document.getElementById('omnia-conteudo');
        if (destino) { evento.preventDefault(); destino.focus(); }
      }}>Ir para o conteúdo principal</a>
      <HeaderSistema />
      <TrilhaInterna />

      <div id="omnia-conteudo" tabIndex={-1} className="omnia-conteudo-interno min-w-0 flex-1">
        <Outlet />
      </div>

      <FooterSistema />
    </div>
  );
}
