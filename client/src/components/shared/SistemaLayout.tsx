import { Outlet } from "react-router-dom";

import { FooterSistema } from "./FooterSistema";
import { HeaderSistema } from "./HeaderSistema";

export function SistemaLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <HeaderSistema />

      <div className="flex-1">
        <Outlet />
      </div>

      <FooterSistema />
    </div>
  );
}
