import type {
  Atipicidade,
} from "./atividade.types";


export interface ItemFilaCuradoria {
  id: string;
  atividadeId: string;
  titulo: string;
  professorNome: string;
  disciplina: string;
  atipicidade: Atipicidade;
  enviadoEm: string;
}

export type FiltroAtipicidadeCuradoria =
  | Atipicidade
  | "todas";

export interface FiltrosFilaCuradoria {
  atipicidade?: FiltroAtipicidadeCuradoria;
}