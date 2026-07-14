import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function CentralNotificacoesPage() {
  useTituloPagina("Central de notificações");
  return <PaginaEmConstrucao titulo="Central de notificações" />;
}
