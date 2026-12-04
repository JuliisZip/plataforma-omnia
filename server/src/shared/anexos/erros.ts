import { AppError } from '../errors.js';

// Erros de domínio dos anexos. Os que viram resposta HTTP estendem AppError (status e código públicos controlados, sem
// caminhos, chaves físicas nem detalhes do armazenamento).

// 413: o arquivo passou do limite de bytes durante o fluxo (independe de Content-Length).
export class ErroDeLimite extends AppError {
  constructor() {
    super(413, 'ARQUIVO_MUITO_GRANDE', 'O arquivo excede o tamanho máximo permitido.');
  }
}
// 413: imagem com dimensões acima dos limites configurados.
export class ErroDeDimensao extends AppError {
  constructor() {
    super(413, 'IMAGEM_MUITO_GRANDE', 'As dimensões da imagem excedem o máximo permitido.');
  }
}
// 415: o conteúdo não é um dos formatos permitidos, ou não corresponde ao tipo declarado.
export class ErroDeFormato extends AppError {
  constructor(message = 'Formato de arquivo não permitido.') {
    super(415, 'FORMATO_INVALIDO', message);
  }
}
// 422: nome de exibição inválido.
export class ErroDeNome extends AppError {
  constructor(message = 'Nome de arquivo inválido.') {
    super(422, 'NOME_ARQUIVO_INVALIDO', message);
  }
}

export type CodigoDeArmazenamento = 'CHAVE_INVALIDA' | 'AUSENTE' | 'EM_USO' | 'LINK_SIMBOLICO' | 'NAO_REGULAR' | 'INTEGRIDADE' | 'RAIZ_INVALIDA' | 'ESTADO_INVALIDO';
// Falhas do armazenamento: defeito do serviço ou do ambiente, nunca exibidas ao cliente (viram 500 pelo tratamento central).
export class ErroDeArmazenamento extends Error {
  constructor(public readonly codigo: CodigoDeArmazenamento, message: string) {
    super(message);
    this.name = 'ErroDeArmazenamento';
  }
}
