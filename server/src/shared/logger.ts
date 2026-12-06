import pino from 'pino';
// Logs estruturados em JSON. A lista remove estes campos no nível raiz e em um nível abaixo (por exemplo, req.busca);
// os handlers também evitam registrar bodies e cabeçalhos com credenciais.
// busca, consulta e texto: o assistente de pesquisa nunca grava o texto digitado pelo usuário, nem em log (salvaguarda).
export const CAMPOS_REDIGIDOS = [
  'senha',
  'token',
  'refreshToken',
  'authorization',
  'busca',
  'consulta',
  'texto',
  '*.busca',
  '*.consulta',
  '*.texto',
];
export const OPCOES_LOGGER = { redact: CAMPOS_REDIGIDOS };
export const logger = pino(OPCOES_LOGGER);
