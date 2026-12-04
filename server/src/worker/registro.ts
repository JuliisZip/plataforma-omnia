import { logger } from '../shared/logger.js';

// Registro do worker. Só aceita campos de uma lista fixa (ator interno, operação, IDs, resultado, código e instante): o tipo
// não admite conteúdo, caminho, token de lease nem nome de arquivo, então nada disso pode vazar por descuido.
export interface CamposDeRegistro {
  operacao: string;
  resultado: string;
  objetoId?: string | undefined;
  instituicaoId?: string | undefined;
  // Código curto do erro (por exemplo AUSENTE, INTEGRIDADE, 40P01); nunca a mensagem, que pode conter caminho.
  codigo?: string | undefined;
  tentativas?: number | undefined;
}

export const ATOR_DO_WORKER = 'worker-inspecao';

function campos(c: CamposDeRegistro) {
  return {
    ator: ATOR_DO_WORKER,
    operacao: c.operacao,
    resultado: c.resultado,
    objetoId: c.objetoId,
    instituicaoId: c.instituicaoId,
    codigo: c.codigo,
    tentativas: c.tentativas,
    instante: new Date().toISOString(),
  };
}

export const registrarInfo = (c: CamposDeRegistro) => logger.info(campos(c), 'worker de inspeção');
export const registrarAviso = (c: CamposDeRegistro) => logger.warn(campos(c), 'worker de inspeção');
export const registrarErro = (c: CamposDeRegistro) => logger.error(campos(c), 'worker de inspeção');
export const registrarDepuracao = (c: CamposDeRegistro) => logger.debug(campos(c), 'worker de inspeção');

// Código seguro de um erro qualquer: SQLSTATE do banco ou código de sistema/armazenamento; nunca a mensagem.
export function codigoSeguroDe(erro: unknown): string {
  const e = erro as { codigo?: unknown; code?: unknown; meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } } } | undefined;
  const sqlstate = e?.meta?.driverAdapterError?.cause?.originalCode;
  if (typeof sqlstate === 'string') return sqlstate;
  if (typeof e?.codigo === 'string') return e.codigo;
  if (typeof e?.code === 'string') return e.code;
  return 'ERRO_DESCONHECIDO';
}
