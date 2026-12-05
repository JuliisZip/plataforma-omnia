import { describe, expect, it, vi } from 'vitest';
import { logger } from '../src/shared/logger.js';
import { recuoExponencial } from '../src/worker/recuperar.js';
import { ATOR_DO_WORKER, codigoSeguroDe, registrarAviso, registrarDepuracao, registrarErro, registrarInfo } from '../src/worker/registro.js';

describe('recuo exponencial', () => {
  it('dobra a cada falha e para no teto', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => recuoExponencial(5_000, 300_000, n))).toEqual([5_000, 10_000, 20_000, 40_000, 80_000, 160_000, 300_000]);
    expect(recuoExponencial(5_000, 300_000, 1000)).toBe(300_000);
    expect(recuoExponencial(5_000, 300_000, -3)).toBe(5_000);
  });
});

describe('registro do worker', () => {
  it('registra ator, operação, IDs, resultado e instante; nada além disso', () => {
    const espiao = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    registrarInfo({ operacao: 'inspecao_objeto', resultado: 'liberado', objetoId: 'o-1', instituicaoId: 'i-1', tentativas: 2 });
    const [campos, mensagem] = espiao.mock.calls[0]! as unknown as [Record<string, unknown>, string];
    expect(Object.keys(campos).sort()).toEqual(['ator', 'codigo', 'instante', 'instituicaoId', 'objetoId', 'operacao', 'resultado', 'tentativas']);
    expect(campos).toMatchObject({ ator: ATOR_DO_WORKER, operacao: 'inspecao_objeto', resultado: 'liberado', objetoId: 'o-1', instituicaoId: 'i-1' });
    expect(Number.isNaN(Date.parse(String(campos.instante)))).toBe(false);
    expect(mensagem).toBe('worker de inspeção');
    espiao.mockRestore();
  });

  it('os quatro níveis usam o mesmo formato', () => {
    const niveis = (['info', 'warn', 'error', 'debug'] as const).map((n) => vi.spyOn(logger, n).mockImplementation(() => undefined));
    for (const f of [registrarInfo, registrarAviso, registrarErro, registrarDepuracao]) f({ operacao: 'x', resultado: 'y' });
    for (const e of niveis) {
      expect(e).toHaveBeenCalledTimes(1);
      expect((e.mock.calls[0] as unknown[])[0]).toMatchObject({ ator: ATOR_DO_WORKER });
      e.mockRestore();
    }
  });

  it('codigoSeguroDe usa só códigos: SQLSTATE, código do armazenamento ou do sistema; nunca a mensagem', () => {
    expect(codigoSeguroDe({ meta: { driverAdapterError: { cause: { originalCode: '40P01' } } }, message: 'caminho C:\\segredo' })).toBe('40P01');
    expect(codigoSeguroDe({ codigo: 'INTEGRIDADE', message: 'x' })).toBe('INTEGRIDADE');
    expect(codigoSeguroDe(Object.assign(new Error('ENOENT: C:\\raiz\\arquivo'), { code: 'ENOENT' }))).toBe('ENOENT');
    expect(codigoSeguroDe(new Error('qualquer coisa com caminho'))).toBe('ERRO_DESCONHECIDO');
    expect(codigoSeguroDe(undefined)).toBe('ERRO_DESCONHECIDO');
  });
});
