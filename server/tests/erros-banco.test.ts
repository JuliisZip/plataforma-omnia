import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { AppError, errorHandler, erroVersaoDesatualizada } from '../src/shared/errors.js';
import { restricaoDe, sqlstateDe, traduzirErroBanco } from '../src/shared/erros-banco.js';
import { logger } from '../src/shared/logger.js';

// Erro com a forma que o adaptador do Prisma entrega (confirmada na etapa 4A).
const doPrisma = (originalCode: string, extra: Record<string, unknown> = {}, codigo = 'P2010') =>
  Object.assign(new Error('falha'), { code: codigo, meta: { driverAdapterError: { cause: { originalCode, ...extra } } } });

function responder(erro: unknown) {
  const cabecalhos: Record<string, string> = {};
  let status = 0;
  let corpo: unknown;
  const res = {
    setHeader: (k: string, v: string) => void (cabecalhos[k] = v),
    status(s: number) {
      status = s;
      return this;
    },
    json(c: unknown) {
      corpo = c;
      return this;
    },
  };
  errorHandler(erro, {} as Request, res as unknown as Response, () => undefined);
  return { status, corpo: corpo as Record<string, unknown>, cabecalhos };
}

describe('extração do SQLSTATE e da restrição', () => {
  it('lê meta.driverAdapterError.cause.originalCode, depois cause.originalCode e por último code', () => {
    expect(sqlstateDe(doPrisma('OM001'))).toBe('OM001');
    expect(sqlstateDe({ code: 'P2010', cause: { originalCode: '23505' } })).toBe('23505');
    expect(sqlstateDe({ code: '40P01' })).toBe('40P01'); // pg direto
    expect(sqlstateDe({ code: 'P2010' })).toBe('P2010'); // sem SQLSTATE: devolve o código do Prisma
    // a ordem é respeitada quando mais de um campo existe
    expect(sqlstateDe({ code: 'P2010', cause: { originalCode: 'B' }, meta: { driverAdapterError: { cause: { originalCode: 'A' } } } })).toBe('A');
  });
  it('tolera valores inesperados', () => {
    for (const v of [undefined, null, 'texto', 42, {}, { meta: {} }, { code: 5 }, { meta: { driverAdapterError: { cause: { originalCode: '' } } } }])
      expect(sqlstateDe(v)).toBeUndefined();
  });
  it('lê o nome da restrição em cause.constraint.index e, no pg direto, em constraint', () => {
    expect(restricaoDe(doPrisma('23505', { constraint: { index: 'versao_anexos_slot_ativo' } }))).toBe('versao_anexos_slot_ativo');
    expect(restricaoDe({ code: '23505', constraint: 'versao_anexos_objeto_ativo' })).toBe('versao_anexos_objeto_ativo');
    expect(restricaoDe(doPrisma('23514'))).toBeUndefined();
  });
});

describe('tratamento central: tabela de códigos de erro da proposta', () => {
  const casos: [string, number, string][] = [
    ['OM001', 409, 'ANEXO_HISTORICO'],
    ['OM002', 409, 'VERSAO_DESATUALIZADA'],
    ['OM003', 409, 'ANEXO_IMUTAVEL'],
    ['OM004', 409, 'OBJETO_INDISPONIVEL'],
    ['OM005', 409, 'HERANCA_INVALIDA'],
    ['OM006', 409, 'OBJETO_HISTORICO'],
    ['OM007', 409, 'OBJETO_IMUTAVEL'],
    ['OM008', 409, 'TRANSICAO_INVALIDA'],
    ['OM009', 409, 'ANEXO_PENDENTE'],
    ['OM010', 422, 'TEXTO_ALTERNATIVO_OBRIGATORIO'],
    ['OM011', 409, 'HISTORICO_PROTEGIDO'],
  ];
  it.each(casos)('%s → %i %s, sem detalhes técnicos na resposta', (sqlstate, status, code) => {
    const r = responder(doPrisma(sqlstate));
    expect([r.status, r.corpo.code]).toEqual([status, code]);
    expect(Object.keys(r.corpo).sort()).toEqual(['code', 'message', 'success']);
    expect(r.corpo.success).toBe(false);
    expect(JSON.stringify(r.corpo)).not.toMatch(/OM0|P20|versao_anexos|anexo_objetos|biblioteca_|constraint|SQLSTATE/i);
  });

  it('as três restrições de unicidade novas viram LIMITE_ANEXOS, ANEXO_DUPLICADO e OPERACAO_REUTILIZADA (409)', () => {
    for (const [index, code] of [
      ['versao_anexos_slot_ativo', 'LIMITE_ANEXOS'],
      ['versao_anexos_objeto_ativo', 'ANEXO_DUPLICADO'],
      ['versao_anexos_operacao_key', 'OPERACAO_REUTILIZADA'],
    ] as const) {
      // por SQL direto (P2010) e pela API de modelos (P2002): os dois caminhos chegam à mesma tradução
      for (const codigoPrisma of ['P2010', 'P2002']) {
        const r = responder(doPrisma('23505', { constraint: { index }, kind: 'UniqueConstraintViolation' }, codigoPrisma));
        expect([r.status, r.corpo.code]).toEqual([409, code]);
        expect(JSON.stringify(r.corpo)).not.toContain(index);
      }
    }
  });

  it('OM012, OM013 e 0A000 viram 500 genérico e registram alerta sem expor detalhes', () => {
    for (const sqlstate of ['OM012', 'OM013', '0A000']) {
      const espiao = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
      const r = responder(doPrisma(sqlstate));
      expect([r.status, r.corpo]).toEqual([500, { success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' }]);
      expect(espiao).toHaveBeenCalledTimes(1);
      expect(espiao.mock.calls[0]![0]).toMatchObject({ alerta: true, sqlstate });
      espiao.mockRestore();
    }
  });

  it('OM005 é 409 HERANCA_INVALIDA e também registra alerta (só o SQLSTATE) sem expor detalhes', () => {
    const espiao = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const r = responder(doPrisma('OM005'));
    expect([r.status, r.corpo.code]).toEqual([409, 'HERANCA_INVALIDA']);
    expect(espiao).toHaveBeenCalledTimes(1);
    expect(espiao.mock.calls[0]![0]).toEqual({ alerta: true, sqlstate: 'OM005' });
    expect(JSON.stringify(r.corpo)).not.toMatch(/OM0|SQLSTATE/);
    espiao.mockRestore();
  });

  it('40P01 vira 503 CONFLITO_TEMPORARIO com Retry-After', () => {
    const r = responder(doPrisma('40P01', { kind: 'TransactionWriteConflict' }));
    expect([r.status, r.corpo.code]).toEqual([503, 'CONFLITO_TEMPORARIO']);
    expect(Number(r.cabecalhos['Retry-After'])).toBeGreaterThan(0);
  });

  it('VERSAO_DESATUALIZADA do serviço inclui versaoAtual; o erro do banco, sozinho, não conhece a versão', () => {
    const r = responder(erroVersaoDesatualizada('11111111-1111-4111-8111-111111111111'));
    expect([r.status, r.corpo]).toMatchObject([409, { code: 'VERSAO_DESATUALIZADA', versaoAtual: '11111111-1111-4111-8111-111111111111', success: false }]);
    expect(responder(doPrisma('OM002')).corpo).not.toHaveProperty('versaoAtual');
  });

  it('campos extras de AppError não sobrescrevem success, code nem message', () => {
    const r = responder(new AppError(409, 'X', 'm', { success: true, code: 'Y', message: 'z', versaoAtual: 'v' }));
    expect(r.corpo).toEqual({ success: false, code: 'X', message: 'm', versaoAtual: 'v' });
  });
});

describe('comportamento anterior preservado', () => {
  it('AppError sem extras tem exatamente o formato anterior', () => {
    const r = responder(new AppError(404, 'NOT_FOUND', 'Não encontrado.'));
    expect([r.status, r.corpo]).toEqual([404, { success: false, code: 'NOT_FOUND', message: 'Não encontrado.' }]);
  });
  it('P2002 genérico continua 409 CONFLICT, inclusive 23505 de restrições antigas ou desconhecidas', () => {
    const e = new Prisma.PrismaClientKnownRequestError('duplicado', { code: 'P2002', clientVersion: 'teste' });
    expect([responder(e).status, responder(e).corpo]).toEqual([409, { success: false, code: 'CONFLICT', message: 'Registro já existente.' }]);
    const antigo = Object.assign(new Prisma.PrismaClientKnownRequestError('duplicado', { code: 'P2002', clientVersion: 'teste' }), {
      meta: { driverAdapterError: { cause: { originalCode: '23505', constraint: { index: 'usuarios_email_key' } } } },
    });
    expect(responder(antigo).corpo).toEqual({ success: false, code: 'CONFLICT', message: 'Registro já existente.' });
    expect(traduzirErroBanco(antigo)).toBeNull();
  });
  it('erro desconhecido e códigos que não são da fase 4 seguem como 500 genérico, sem alerta de anexos', () => {
    const espiao = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const r = responder(doPrisma('23503'));
    expect([r.status, r.corpo]).toEqual([500, { success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' }]);
    expect(espiao.mock.calls.every((c) => !(c[0] as { alerta?: boolean })?.alerta)).toBe(true);
    espiao.mockRestore();
  });
  it('corpo inválido continua 400 INVALID_BODY', () => {
    expect(responder({ type: 'entity.parse.failed' })).toMatchObject({ status: 400, corpo: { code: 'INVALID_BODY' } });
  });
});
