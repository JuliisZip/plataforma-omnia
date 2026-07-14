export type StatusAtividade =
  | "rascunho"
  | "em_analise"
  | "ajustes_solicitados"
  | "validada";

export type Atipicidade =
  | "tdah"
  | "tea"
  | "dislexia"
  | "geral";

export interface Atividade {
  id: string;
  titulo: string;
  disciplina: string;
  nivelEnsino: string;
  tempoEstimadoMinutos: number;
  atipicidade: Atipicidade;
  status: StatusAtividade;
  enviadaEm: string;
}

export interface FiltrosAtividade {
  status?: StatusAtividade | "todas";
  busca?: string;
}