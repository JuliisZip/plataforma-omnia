import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function ExecutarAtividadePage() {
  useTituloPagina("Atividades");
  return <PaginaEmConstrucao titulo="Executar atividade" />;
}
