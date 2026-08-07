/*
 * Página de perfil e conta. Será responsável pela visualização e edição dos dados do usuário e das configurações da conta.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";
/* Página de perfil e conta */
export function PerfilContaPage() {
  useTituloPagina("Perfil e Conta");
  return <PaginaEmConstrucao titulo="Perfil e conta" />;
}
