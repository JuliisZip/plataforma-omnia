import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function PainelAdministrativoPage() {
  useTituloPagina("Painel Administrativo");
  return <PaginaEmConstrucao titulo="Painel administrativo" />;
}
