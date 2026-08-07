/*
 * Página principal do aluno. Será responsável por reunir atividades, acompanhamento e acessos rápidos do perfil do aluno.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página principal do aluno */
export function PainelAlunoPage() {
  useTituloPagina("Painel do Aluno");
  return <PaginaEmConstrucao titulo="Painel do aluno" />;
}
