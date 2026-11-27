import pino from 'pino';
// Logs estruturados em JSON. A lista remove estes campos no nível raiz;
// os handlers também evitam registrar bodies e cabeçalhos com credenciais.
export const logger = pino({ redact: ['senha', 'token', 'refreshToken', 'authorization'] });
