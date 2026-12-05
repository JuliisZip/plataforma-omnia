export type StatusAtividade =
  | "rascunho"
  | "em_analise"
  | "ajustes_solicitados"
  | "validada"
  | "recusada";

export type Atipicidade =
  | "tdah"
  | "tea"
  | "dislexia"
  | "geral";

export interface Atividade {
  versaoId?: string;
  numeroVersao?: number;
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
  status?:
    | StatusAtividade
    | "todas";

  busca?: string;
}

export interface AnexoAtividade {
  id: string;
  nome: string;
  tipo: string;
  tamanho: string;
}

export interface SolicitacaoAjuste {
  id: string;
  categorias: string[];
  ajustesObrigatorios: string;
  sugestaoPratica?: string;
  solicitadoPor: string;
  solicitadoEm: string;
}

export interface AtividadeDetalhada
  extends Atividade {
  adaptacoesPropostas?: string[];
  descricao: string;

  objetivosAprendizagem:
    string[];

  instrucoesAplicacao:
    string[];

  anexos: AnexoAtividade[];

  origem?: {credito:string;origem_publica:string;versao_numero:number;adaptador:string};
  validadaPor?: string;
  validadaEm?: string;

  solicitacaoAjuste?:
    SolicitacaoAjuste;
}

export type TipoDestinatario =
  | "turma_completa"
  | "alunos_especificos";

export interface AplicarAtividadePayload {
  atividadeId: string;
  turmaId: string;

  tipoDestinatario:
    TipoDestinatario;

  alunosIds: string[];

  dataInicio: string;
  dataEncerramento: string;

  observacoes?: string;

  enviarNotificacao: boolean;
}

export interface AplicacaoAtividade {
  id: string;
  atividadeId: string;
  turmaId: string;
  aplicadaEm: string;
}
