/*
 * Página destinada à execução de uma atividade pelo aluno. Atualmente mantém a rota e o espaço visual enquanto a funcionalidade está em desenvolvimento.
 */

import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

/* Página de execução da atividade */
export function ExecutarAtividadePage() {
  useTituloPagina("Atividades");
  return <PaginaEmConstrucao titulo="Executar atividade" />;
}
