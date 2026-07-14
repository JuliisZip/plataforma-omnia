import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function PainelInteligentePage() {
  useTituloPagina("Painel Inteligente");
  return <PaginaEmConstrucao titulo="Painel inteligente" />;
}
