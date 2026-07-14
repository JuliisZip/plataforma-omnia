import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function HistoricoValidacoesPage() {
  useTituloPagina("Validações");
  return <PaginaEmConstrucao titulo="Histórico de validações" />;
}
