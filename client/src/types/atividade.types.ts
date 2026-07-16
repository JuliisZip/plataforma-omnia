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

export interface AnexoAtividade {
  id: string;
  nome: string;
  tipo: string;
  tamanho: string;
}

export interface AtividadeDetalhada extends Atividade {
  descricao: string;
  objetivosAprendizagem: string[];
  instrucoesAplicacao: string[];
  anexos: AnexoAtividade[];
  validadaPor?: string;
  validadaEm?: string;
}