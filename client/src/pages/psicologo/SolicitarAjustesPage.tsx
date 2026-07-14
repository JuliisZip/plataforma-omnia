import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";
export function SolicitarAjustesPage() {
  useTituloPagina("Ajustes");
  return <PaginaEmConstrucao titulo="Solicitar ajustes" />;
}
