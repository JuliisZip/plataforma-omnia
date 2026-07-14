import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function RecomendacaoInteligentePage() {
  useTituloPagina("Recomendações");
  return <PaginaEmConstrucao titulo="Recomendação inteligente" />;
}
