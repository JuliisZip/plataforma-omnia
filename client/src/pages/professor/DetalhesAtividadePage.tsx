import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function DetalhesAtividadePage() {
  useTituloPagina("Detalhes da Atividade");
  return <PaginaEmConstrucao titulo="Detalhes da atividade" />;
}
