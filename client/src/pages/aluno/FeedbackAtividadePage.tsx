import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function FeedbackAtividadePage() {
  useTituloPagina("Feedback");
  return <PaginaEmConstrucao titulo="Feedback da atividade" />;
}
