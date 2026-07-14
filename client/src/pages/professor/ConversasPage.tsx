import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function ConversasPage() {
  useTituloPagina("Conversas");
  return <PaginaEmConstrucao titulo="Conversas" />;
}
