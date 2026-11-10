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
  criterioId:
    CriterioValidacaoId;

  titulo: string;
  atendido: boolean;
  parecer: string;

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
  quantidadeReenvios: number;
}

export type FiltroAtipicidadeCuradoria =
  | Atipicidade
  | "todas";

export interface FiltrosFilaCuradoria {
  atipicidade?:
    FiltroAtipicidadeCuradoria;
}

export type DecisaoValidacao =
  | "aprovada"
  | "recusada"
  | "ajustes_solicitados";

export interface RegistroValidacaoCuradoria {
  id: string;
  atividadeId: string;
  tituloAtividade: string;

  decisao:
    DecisaoValidacao;

  avaliacoesCriterios:
    AvaliacaoCriterioCuradoria[];

  responsavelNome: string;
  validadoEm: string;
  rodada: number;
}

export interface ConteudoAtividadeReenviado {
  descricao: string;

  objetivosAprendizagem:
    string[];

  instrucoesAplicacao:
    string[];
}

export interface RespostaAjusteProfessor {
  criterioId:
    CriterioValidacaoId;

  titulo: string;
  resposta: string;
}

export interface RegistroReenvioProfessor {
  id: string;
  atividadeId: string;
  professorNome: string;

  respostasAjustes:
    RespostaAjusteProfessor[];

  conteudoAtualizado:
    ConteudoAtividadeReenviado;

  reenviadoEm: string;
  numeroReenvio: number;
}

export interface SolicitacaoAjustesProfessor {
  registroValidacaoId: string;
  atividadeId: string;
  tituloAtividade: string;
  solicitadoEm: string;
  rodada: number;

  criteriosPendentes:
    AvaliacaoCriterioCuradoria[];
}

export interface ReenviarAtividadePayload {
  atividadeId: string;
  professorNome: string;

  respostasAjustes:
    RespostaAjusteProfessor[];

  conteudoAtualizado:
    ConteudoAtividadeReenviado;
}

export interface AtividadeRevisaoCuradoria
  extends ItemFilaCuradoria {
  nivelEnsino: string;

  tempoEstimadoMinutos:
    number;

  descricao: string;

  objetivosAprendizagem:
    string[];

  instrucoesAplicacao:
    string[];

  adaptacoesPropostas:
    string[];

  anexos: AnexoAtividade[];

  observacoesProfessor?: string;

  historicoRevisoes?:
    RegistroValidacaoCuradoria[];
}