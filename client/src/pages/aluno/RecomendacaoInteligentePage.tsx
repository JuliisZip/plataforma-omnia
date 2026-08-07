/*
 * Página de recomendações inteligentes para o aluno. Atualmente mantém a rota e o espaço visual enquanto a funcionalidade está em desenvolvimento.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página de recomendação inteligente */
export function RecomendacaoInteligentePage() {
  useTituloPagina("Recomendações");
  return <PaginaEmConstrucao titulo="Recomendação inteligente" />;
}
