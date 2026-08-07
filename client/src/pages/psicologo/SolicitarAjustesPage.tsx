/*
 * Página destinada ao fluxo de solicitação de ajustes da curadoria. Atualmente mantém a rota e o espaço visual para a funcionalidade.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";
/* Página de solicitação de ajustes */
export function SolicitarAjustesPage() {
  useTituloPagina("Ajustes");
  return <PaginaEmConstrucao titulo="Solicitar ajustes" />;
}
