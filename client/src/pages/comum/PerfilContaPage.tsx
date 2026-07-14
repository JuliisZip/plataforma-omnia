import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";
export function PerfilContaPage() {
  useTituloPagina("Perfil e Conta");
  return <PaginaEmConstrucao titulo="Perfil e conta" />;
}
