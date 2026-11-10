/*
 * Página de conversas do professor. Atualmente mantém a rota e o espaço visual enquanto a funcionalidade específica está em desenvolvimento.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página de conversas */
export function ConversasPage() {
  useTituloPagina("Conversas");
  return <PaginaEmConstrucao titulo="Conversas" />;
}
