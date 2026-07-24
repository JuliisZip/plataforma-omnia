import type {
  AnexoAtividade,
  Atipicidade,
} from "./atividade.types";

export type CriterioValidacaoId =
  | "perfil"
  | "instrucoes"
  | "carga_cognitiva"
  | "objetivos"
  | "adaptacoes";

export interface DefinicaoCriterioValidacao {
  id: CriterioValidacaoId;
  titulo: string;
}

export interface AvaliacaoCriterioCuradoria {
  criterioId: CriterioValidacaoId;
  titulo: string;
  atendido: boolean;
  parecer: string;

  /**
   * Será preenchido futuramente pelo professor
   * quando a atividade retornar com ajustes solicitados.
   */
  respostaProfessor?: string;
}

export interface ItemFilaCuradoria {
  id: string;
  atividadeId: string;
  titulo: string;
  professorNome: string;
  disciplina: string;
  atipicidade: Atipicidade;
  enviadoEm: string;

  /**
   * 0 = Novo
   * 1 = 1 reenvio
   * 2 = 2 reenvios
   * etc.
   */
  quantidadeReenvios: number;
}

export type FiltroAtipicidadeCuradoria =
  | Atipicidade
  | "todas";

export interface FiltrosFilaCuradoria {
  atipicidade?: FiltroAtipicidadeCuradoria;
}

export type DecisaoValidacao =
  | "aprovada"
  | "recusada"
  | "ajustes_solicitados";

export interface RegistroValidacaoCuradoria {
  id: string;
  atividadeId: string;
  tituloAtividade: string;

  decisao: DecisaoValidacao;

  avaliacoesCriterios:
    AvaliacaoCriterioCuradoria[];

  responsavelNome: string;
  validadoEm: string;

  /**
   * Primeira análise = 1
   * Após primeiro reenvio = 2
   * Após segundo reenvio = 3
   */
  rodada: number;
}

export interface AtividadeRevisaoCuradoria
  extends ItemFilaCuradoria {
  nivelEnsino: string;
  tempoEstimadoMinutos: number;

  descricao: string;

  objetivosAprendizagem: string[];

  instrucoesAplicacao: string[];

  adaptacoesPropostas: string[];

  anexos: AnexoAtividade[];

  observacoesProfessor?: string;

  /**
   * Será utilizado nos reenvios para apresentar
   * as avaliações anteriores ao psicólogo.
   */
  historicoRevisoes?:
    RegistroValidacaoCuradoria[];
}