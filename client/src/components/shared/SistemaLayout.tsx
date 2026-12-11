import { Outlet } from "react-router-dom";

import { FooterSistema } from "./FooterSistema";
import { HeaderSistema } from "./HeaderSistema";

export function SistemaLayout() {
  return (
    <div className="omnia-layout-interno flex min-h-screen min-w-0 flex-col bg-gray-50">
      <HeaderSistema />

      <div className="omnia-conteudo-interno min-w-0 flex-1">
        <Outlet />
      </div>

      <FooterSistema />
    </div>
  );
}
