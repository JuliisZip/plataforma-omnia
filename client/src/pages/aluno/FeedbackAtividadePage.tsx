/*
 * Página destinada ao feedback do aluno após uma atividade. Atualmente mantém a rota e o espaço visual enquanto a funcionalidade está em desenvolvimento.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página de feedback da atividade */
export function FeedbackAtividadePage() {
  useTituloPagina("Feedback");
  return <PaginaEmConstrucao titulo="Feedback da atividade" />;
}
