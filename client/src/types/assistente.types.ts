// Formato da resposta de POST /api/biblioteca/assistente/pesquisa (plano da fatia 1, seção 1).

export type EstadoDaBuscaAssistida = 'interno' | 'externo' | 'vazio' | 'reformular' | 'recusada';
export type FiltroInferivel = 'disciplina' | 'nivel';

export interface FichaInterna {
  id: string;
  titulo: string;
  descricao: string;
  disciplina: string;
  nivel: string;
  objetivos: string[];
  instrucoes: string[];
  credito: string;
  origem_publica: string;
  versao_numero: number;
  termos_aceitos: string;
}

export interface ReferenciaExterna {
  titulo: string;
  autor: string;
  fonte: string;
  url: string;
  descricao: string;
  condicoes: string;
}

export interface JanelaDeLimite {
  limite: number;
  restante: number;
  reiniciaEmSegundos: number;
}

export interface RespostaDoAssistente {
  estado: EstadoDaBuscaAssistida;
  internos: FichaInterna[];
  externos: ReferenciaExterna[];
  assistente: {
    textoUsado: string;
    filtrosInferidos: { disciplina: string | null; nivel: string | null };
    filtrosRelaxados: boolean;
    termosNaoEncontrados: string[];
    dadosPessoais: { recusa: { categoria: string; orientacao: string } | null; avisoNomeProvavel: boolean };
    sinonimos: { versao: number | null; termosAcrescentados: number; truncado: boolean };
    limite: { minuto: JanelaDeLimite; dia: JanelaDeLimite };
  };
}

export interface CorpoDaBusca {
  busca: string;
  pagina: number;
  semFiltrosInferidos?: FiltroInferivel[];
}

export type ResultadoDoServicoDoAssistente =
  | { tipo: 'ok'; dados: RespostaDoAssistente }
  | { tipo: 'limite'; janela: 'minuto' | 'dia'; retryAfter: number }
  | { tipo: 'indisponivel' }
  | { tipo: 'erro' };
