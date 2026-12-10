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

// Fatia 2: prévia do que seria enviado à fonte externa (só o professor recebe, e só com a busca externa ligada no servidor).
export type BloqueioDaFonteExterna = 'contexto_pessoal' | 'nome_provavel' | 'termos_insuficientes';
export interface PreviaDaFonteExterna {
  fonte: 'OpenAlex';
  disponivel: boolean;
  termos: string[];
  naoEnviados: number;
  bloqueio: BloqueioDaFonteExterna | null;
}

export interface RespostaDoAssistente {
  estado: EstadoDaBuscaAssistida;
  internos: FichaInterna[];
  externos: ReferenciaExterna[];
  fonteExterna?: PreviaDaFonteExterna;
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

// Fatia 2: POST /api/biblioteca/assistente/externa (só professor). Todos os campos das referências vêm direto da OpenAlex.
export type TipoDeObra = 'article' | 'preprint' | 'book' | 'book-chapter' | 'conference-paper' | 'dissertation' | 'report' | 'review';
export interface ReferenciaCientifica {
  titulo: string;
  autores: string[];
  maisAutores: number;
  instituicoes: string[];
  periodico: string | null;
  ano: number | null;
  doi: string | null;
  link: string;
  tipo: TipoDeObra;
  preprint: boolean;
  acessoAberto: boolean | null;
  statusAcessoAberto: string | null;
  linkAcessoAberto: string | null;
  idioma: string | null;
}
export type EstadoDaBuscaExterna = 'ok' | 'sem_resultado' | 'indisponivel' | 'limite_externo' | 'bloqueada';
export interface RespostaDaBuscaExterna {
  estado: EstadoDaBuscaExterna;
  fonte: 'OpenAlex';
  termosEnviados: string[];
  naoEnviados: number;
  referencias: ReferenciaCientifica[];
  bloqueio: 'dados_pessoais' | BloqueioDaFonteExterna | null;
  orientacao: string | null;
  limite: { minuto: JanelaDeLimite; dia: JanelaDeLimite };
}
export type ResultadoDaBuscaExterna =
  | { tipo: 'ok'; dados: RespostaDaBuscaExterna }
  | { tipo: 'limite'; janela: 'minuto' | 'dia'; retryAfter: number }
  | { tipo: 'indisponivel' }
  | { tipo: 'erro' };
