/*
 * Página do painel inteligente. Será responsável por reunir indicadores, informações e recursos inteligentes do sistema.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página do painel inteligente */
export function PainelInteligentePage() {
  useTituloPagina("Painel Inteligente");
  return <PaginaEmConstrucao titulo="Painel inteligente" />;
}
