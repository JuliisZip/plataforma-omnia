import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function RevisaoAtividadePage() {
  useTituloPagina("Revisão");
  return <PaginaEmConstrucao titulo="Revisão da atividade" />;
}
