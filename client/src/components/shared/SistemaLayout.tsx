import { Outlet } from "react-router-dom";

import { FooterSistema } from "./FooterSistema";
import { HeaderSistema } from "./HeaderSistema";

export function SistemaLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <HeaderSistema />
      {import.meta.env.VITE_USE_MOCK === 'true' && <p role="status" className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">Atividades e notificações ainda são demonstrativas. Login, turmas, matrículas e acompanhamento são persistidos na API.</p>}

      <div className="flex-1">
        <Outlet />
      </div>

      <FooterSistema />
    </div>
  );
}
