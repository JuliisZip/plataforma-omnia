import { describe, expect, it, vi } from 'vitest';
import { comRepeticaoEm40P01 } from '../src/shared/repeticao.js';
import { logger } from '../src/shared/logger.js';

const deadlock = () => Object.assign(new Error('x'), { code: 'P2010', meta: { driverAdapterError: { cause: { originalCode: '40P01', kind: 'TransactionWriteConflict' } } } });
const outro = (codigo: string) => Object.assign(new Error('x'), { code: 'P2010', meta: { driverAdapterError: { cause: { originalCode: codigo } } } });
const segura = { operacao: 'teste.operacao', segura: true };

describe('repetição única em 40P01 (falhas simuladas)', () => {
  it('sem erro: executa uma vez', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    expect(await comRepeticaoEm40P01(segura, fn)).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('40P01 na primeira tentativa: repete a operação inteira uma vez e devolve o resultado da segunda', async () => {
    const aviso = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const fn = vi.fn().mockRejectedValueOnce(deadlock()).mockResolvedValueOnce('depois');
    expect(await comRepeticaoEm40P01(segura, fn)).toBe('depois');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(aviso).toHaveBeenCalledTimes(1);
    // o evento não carrega dados pessoais nem o erro: só o nome da operação
    expect(aviso.mock.calls[0]![0]).toEqual({ evento: 'deadlock_repetido', operacao: 'teste.operacao' });
    aviso.mockRestore();
  });

  it('40P01 também na segunda tentativa: não repete de novo e devolve o erro original (que o tratamento central transforma em 503)', async () => {
    const aviso = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const erro = deadlock();
    const fn = vi.fn().mockRejectedValue(erro);
    await expect(comRepeticaoEm40P01(segura, fn)).rejects.toBe(erro);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(aviso.mock.calls.map((c) => (c[0] as { evento: string }).evento)).toEqual(['deadlock_repetido', 'deadlock_persistente']);
    aviso.mockRestore();
  });

  it('operação não declarada segura: nunca repete', async () => {
    const erro = deadlock();
    const fn = vi.fn().mockRejectedValue(erro);
    await expect(comRepeticaoEm40P01({ operacao: 'aplicacoes.criar', segura: false }, fn)).rejects.toBe(erro);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('outros erros não são repetidos, nem na primeira nem na segunda tentativa', async () => {
    const e1 = outro('OM009');
    const f1 = vi.fn().mockRejectedValue(e1);
    await expect(comRepeticaoEm40P01(segura, f1)).rejects.toBe(e1);
    expect(f1).toHaveBeenCalledTimes(1);
    const e2 = outro('OM009');
    const f2 = vi.fn().mockRejectedValueOnce(deadlock()).mockRejectedValueOnce(e2);
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    await expect(comRepeticaoEm40P01(segura, f2)).rejects.toBe(e2);
    expect(f2).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });
});
