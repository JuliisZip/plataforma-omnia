/*
 * Define os tipos utilizados na área do aluno.
 *
 * Reúne:
 * - dados básicos do aluno;
 * - atividades disponibilizadas;
 * - status de execução;
 * - progresso;
 * - respostas produzidas durante a atividade;
 * - anexos enviados pelo aluno;
 * - feedback pós-atividade.
 */

import type {
  Atipicidade,
} from "./atividade.types";

export type StatusAtividadeAluno =
  | "pendente"
  | "em_andamento"
  | "concluida";

export type FiltroStatusAtividadeAluno =
  | StatusAtividadeAluno
  | "todas";

export interface AlunoAtual {
  id: string;
  nome: string;
  turmaId: string;
  turmaNome: string;
}

export interface AtividadeAlunoResumo {
  aplicacaoId: string;
  atividadeId: string;

  titulo: string;
  disciplina: string;

  tempoEstimadoMinutos: number;

  atipicidade:
    Atipicidade;

  professorNome: string;

  dataInicio: string;
  dataEncerramento: string;

  observacoesProfessor?: string;

  status:
    StatusAtividadeAluno;

  progressoPercentual: number;

  passoAtual: number;
  totalPassos: number;

  feedbackEnviado: boolean;
}

export interface ResumoPainelAluno {
  totalAtividades: number;

  pendentes: number;
  emAndamento: number;
  concluidas: number;

  progressoGeralPercentual: number;
}

export interface PainelAluno {
  aluno:
    AlunoAtual;

  atividades:
    AtividadeAlunoResumo[];

  resumo:
    ResumoPainelAluno;
}

export interface RegistroProgressoAluno {
  alunoId: string;
  atividadeId: string;

  passoAtual: number;
  totalPassos: number;

  concluida: boolean;
  feedbackEnviado: boolean;

  atualizadoEm: string;
}

/*
 * Representa um arquivo anexado pelo aluno.
 *
 * Durante o mock, o arquivo é convertido para Data URL para
 * permitir que continue disponível após atualizar a página.
 */
export interface AnexoRespostaAluno {
  id: string;

  nome: string;
  tipo: string;

  tamanhoBytes: number;

  dados: string;
}

/* Representa a resposta produzida pelo aluno durante a atividade. */
export interface RespostaAtividadeAluno {
  alunoId: string;
  atividadeId: string;

  texto: string;

  anexos:
    AnexoRespostaAluno[];

  finalizada: boolean;

  atualizadoEm: string;
}

export interface SalvarRespostaAtividadeAlunoPayload {
  atividadeId: string;

  texto: string;

  anexos:
    AnexoRespostaAluno[];
}

export type SentimentoFeedbackAluno =
  | "muito_bem"
  | "bem"
  | "mais_ou_menos"
  | "dificil";

export type NivelAjudaFeedbackAluno =
  | "nao_precisei"
  | "um_pouco"
  | "precisei";

export type RecursoFeedbackAluno =
  | "etapas_separadas"
  | "leitura_voz_alta"
  | "texto_ajustavel"
  | "materiais_apoio"
  | "recado_professor"
  | "nenhum";

export interface FeedbackAtividadeAluno {
  id: string;

  alunoId: string;
  atividadeId: string;

  sentimento:
    SentimentoFeedbackAluno;

  nivelAjuda:
    NivelAjudaFeedbackAluno;

  recursosAjudaram:
    RecursoFeedbackAluno[];

  comentario?: string;

  enviadoEm: string;
}

export interface EnviarFeedbackAtividadeAlunoPayload {
  atividadeId: string;

  sentimento:
    SentimentoFeedbackAluno;

  nivelAjuda:
    NivelAjudaFeedbackAluno;

  recursosAjudaram:
    RecursoFeedbackAluno[];

  comentario?: string;
}