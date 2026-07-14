import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function FilaDeCuradoriaPage() {
  useTituloPagina("Fila de Curadoria");
  return <PaginaEmConstrucao titulo="Fila de curadoria" />;
}
