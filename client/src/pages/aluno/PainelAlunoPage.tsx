import { PaginaEmConstrucao } from "../../components/shared/PaginaEmConstrucao";

import { useTituloPagina } from "../../hooks/useTituloPagina";

export function PainelAlunoPage() {
  useTituloPagina("Painel do Aluno");
  return <PaginaEmConstrucao titulo="Painel do aluno" />;
}
