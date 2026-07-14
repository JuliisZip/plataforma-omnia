import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function AplicarAtividadePage() {
  useTituloPagina("Aplicar atividade");
  return <PaginaEmConstrucao titulo="Aplicar atividade" />;
}
