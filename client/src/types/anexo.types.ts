// Contratos de anexos da proposta (docs/proposta-gerenciamento-anexos-fase4.md, "Jornada e contratos propostos").
// A proposta fixa as rotas, os acessos e os códigos de erro; o formato do item abaixo é o contrato que a interface assume
// e que o backend deve cumprir na integração (sem caminho físico, sem hash, sem motivo técnico).

export type FormatoDeAnexo = 'application/pdf' | 'image/png' | 'image/jpeg' | 'text/plain';

// Estado mostrado ao usuário. O autor vê "bloqueado"; aluno e psicólogo recebem "indisponivel" para tudo que não está liberado.
export type EstadoDoAnexo = 'em_verificacao' | 'liberado' | 'bloqueado' | 'indisponivel';

export interface AnexoDaVersao {
  id: string;
  nome: string;
  mime: FormatoDeAnexo;
  bytes: number;
  estado: EstadoDoAnexo;
  // Texto alternativo (obrigatório para PNG e JPEG antes da curadoria).
  alternativo: string | null;
  slot: number;
  // Chave de operação (UUID) do envio; a herança entre versões a preserva.
  operacao: string;
}

// MB decimal (decisão de 04/12/2026): 10.000.000 bytes são exibidos como "10 MB".
export const LIMITES_DE_ANEXO = {
  bytesMaxPorArquivo: 10_000_000,
  itensMaxPorVersao: 5,
  alternativoMaxCaracteres: 1000,
} as const;

export const FORMATOS_ACEITOS: Record<FormatoDeAnexo, { rotulo: string; extensoes: string[] }> = {
  'application/pdf': { rotulo: 'PDF', extensoes: ['.pdf'] },
  'image/png': { rotulo: 'PNG', extensoes: ['.png'] },
  'image/jpeg': { rotulo: 'JPEG', extensoes: ['.jpg', '.jpeg'] },
  'text/plain': { rotulo: 'TXT', extensoes: ['.txt'] },
};

export type CodigoDeErroDeAnexo =
  | 'VERSAO_DESATUALIZADA'
  | 'OPERACAO_REUTILIZADA'
  | 'ANEXO_INDISPONIVEL'
  | 'ANEXO_PENDENTE'
  | 'ANEXO_DUPLICADO'
  | 'LIMITE_ANEXOS'
  | 'COTA_EXCEDIDA'
  | 'ARQUIVO_MUITO_GRANDE'
  | 'IMAGEM_MUITO_GRANDE'
  | 'FORMATO_INVALIDO'
  | 'NOME_ARQUIVO_INVALIDO'
  | 'TEXTO_ALTERNATIVO_OBRIGATORIO'
  | 'CONFLITO_TEMPORARIO'
  | 'TRANSFERENCIAS_SIMULTANEAS'
  | 'REDE'
  | 'CANCELADO'
  | 'DESCONHECIDO';

export class ErroDeAnexo extends Error {
  constructor(
    readonly codigo: CodigoDeErroDeAnexo,
    readonly status: number,
    mensagem: string,
    // Só em VERSAO_DESATUALIZADA: a versão mais recente, para repetir o envio com a mesma chave.
    readonly versaoAtual?: string,
    // Só em CONFLITO_TEMPORARIO (503): espera sugerida pelo servidor.
    readonly retryAfterSegundos?: number,
  ) {
    super(mensagem);
    this.name = 'ErroDeAnexo';
  }
}
