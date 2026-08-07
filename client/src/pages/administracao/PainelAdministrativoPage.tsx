/*
 * Página do painel administrativo. Reserva o espaço para os recursos de administração e gerenciamento do Omnia, que ainda serão implementados.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página do painel administrativo */
export function PainelAdministrativoPage() {
  useTituloPagina("Painel Administrativo");
  return <PaginaEmConstrucao titulo="Painel administrativo" />;
}
