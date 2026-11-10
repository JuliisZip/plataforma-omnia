import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { logger } from './logger.js';

// Erros esperados do domínio carregam status e código públicos controlados.
export class AppError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
// Traduz validação, conflitos e falhas HTTP para um único formato de resposta.
// Falhas inesperadas retornam mensagem genérica, sem stack nem detalhes do banco.
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Entrada inválida.', details: error.flatten() });
  } else if (error instanceof AppError) {
    res.status(error.status).json({ success: false, code: error.code, message: error.message });
  // P2002 indica violação de unicidade, como cadastrar um e-mail já existente.
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    res.status(409).json({ success: false, code: 'CONFLICT', message: 'Registro já existente.' });
  } else if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    res.status(error.type === 'entity.too.large' ? 413 : 400).json({ success: false, code: 'INVALID_BODY', message: 'Corpo da requisição inválido.' });
  } else {
    logger.error({ errorType: error?.name }, 'Falha interna na requisição');
    res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
  }
};
