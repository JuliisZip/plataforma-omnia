import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { z } from './validation.js';
import { logger } from './logger.js';
import { ErroDeConfiguracaoDoAssistente } from './assistente-config.js';
import { ErroDeConfiguracaoDeAnexos } from './anexos-config.js';
import { sqlstateDe, traduzirErroBanco, type TraducaoErroBanco } from './erros-banco.js';

// Erros esperados do domínio carregam status e código públicos controlados.
export class AppError extends Error {
  // `extras` leva campos públicos adicionais da resposta (por exemplo, versaoAtual); não sobrescreve success, code nem message.
  constructor(public status: number, public code: string, message: string, public extras?: Record<string, unknown>) { super(message); }
}
// 409 VERSAO_DESATUALIZADA com o ID da versão atual, para o cliente repetir o envio na versão certa (decisão A1).
export const erroVersaoDesatualizada = (versaoAtual: string) =>
  new AppError(409, 'VERSAO_DESATUALIZADA', 'A versão mudou. Atualize a página e tente de novo.', { versaoAtual });
// Traduz validação, conflitos e falhas HTTP para um único formato de resposta.
// Falhas inesperadas retornam mensagem genérica, sem stack nem detalhes do banco.
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  let traducao: TraducaoErroBanco | null;
  if (error instanceof z.ZodError) {
    res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Entrada inválida.', details: z.flattenError(error) });
  } else if (error instanceof AppError) {
    res.status(error.status).json({ ...error.extras, success: false, code: error.code, message: error.message });
  // Regras do banco da fase 4 (OM001 a OM013, 0A000, 40P01 e as três restrições de unicidade novas). Só o que está na tabela
  // da proposta é traduzido aqui; qualquer outro erro, inclusive os P2002 já tratados, segue o caminho anterior.
  } else if ((traducao = traduzirErroBanco(error))) {
    if (traducao.alerta) logger.error({ alerta: true, sqlstate: sqlstateDe(error) }, 'Alerta: ' + traducao.alerta);
    if (traducao.retryAfterSegundos) res.setHeader('Retry-After', String(traducao.retryAfterSegundos));
    res.status(traducao.status).json({ success: false, code: traducao.code, message: traducao.message });
  // P2002 indica violação de unicidade, como cadastrar um e-mail já existente.
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    res.status(409).json({ success: false, code: 'CONFLICT', message: 'Registro já existente.' });
  } else if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    res.status(error.type === 'entity.too.large' ? 413 : 400).json({ success: false, code: 'INVALID_BODY', message: 'Corpo da requisição inválido.' });
  // Configuração do assistente inválida: falha interna (500 genérico para o cliente). O log traz só os NOMES das variáveis a corrigir.
  } else if (error instanceof ErroDeConfiguracaoDoAssistente) {
    logger.error({ variaveis: error.variaveis }, 'Configuração do assistente de pesquisa inválida (variáveis ASSISTENTE_*)');
    res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
  // Configuração de anexos inválida: o mesmo tratamento (500 genérico). O nome da variável vai para o log, nunca para a resposta.
  } else if (error instanceof ErroDeConfiguracaoDeAnexos) {
    logger.error({ variaveis: error.variaveis }, 'Configuração de anexos inválida (variáveis ANEXOS_*)');
    res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
  } else {
    logger.error('Falha interna na requisição');
    res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
  }
};
