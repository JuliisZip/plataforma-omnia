import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lerConfiguracaoAnexos, PADROES_ANEXOS, validarRaizPrivada } from '../src/shared/anexos-config.js';

const repo = path.resolve('C:/projetos/omnia'); // repositório fictício para os testes de caminho
const raizSegura = path.join(os.tmpdir(), 'omnia-anexos-teste-config'); // fora do repositório real

describe('configuração dos anexos: padrões do piloto', () => {
  it('sem variáveis, usa os valores aprovados', () => {
    const c = lerConfiguracaoAnexos({});
    expect(c).toEqual({
      raizPrivada: undefined,
      bytesMaxPorArquivo: 10_000_000,
      itensMaxPorVersao: 5,
      cotaPorInstituicaoBytes: 1_000_000_000,
      prazoQuarentenaHoras: 24,
      prazoQuarentenaMs: 86_400_000,
      tentativasInspecao: 5,
      carenciaExpurgoDias: 30,
      carenciaExpurgoMs: 30 * 86_400_000,
      transferenciasSimultaneasPorUsuario: 2,
      imagemLadoMaxPx: 8192,
      imagemPixelsMax: 40_000_000,
    });
    expect(PADROES_ANEXOS.bytesMaxPorArquivo).toBe(10_000_000);
  });

  it('variável vazia (como no .env.example) equivale a ausente', () => {
    const c = lerConfiguracaoAnexos({ ANEXOS_RAIZ_PRIVADA: '', ANEXOS_BYTES_MAX_ARQUIVO: '', ANEXOS_TENTATIVAS_INSPECAO: '' });
    expect([c.raizPrivada, c.bytesMaxPorArquivo, c.tentativasInspecao]).toEqual([undefined, 10_000_000, 5]);
  });

  it('aceita valores dentro dos limites, como texto de ambiente', () => {
    const c = lerConfiguracaoAnexos({
      ANEXOS_BYTES_MAX_ARQUIVO: '5000000',
      ANEXOS_ITENS_MAX_VERSAO: '3',
      ANEXOS_COTA_INSTITUICAO_BYTES: '50000000',
      ANEXOS_PRAZO_QUARENTENA_HORAS: '48',
      ANEXOS_TENTATIVAS_INSPECAO: '10',
      ANEXOS_CARENCIA_EXPURGO_DIAS: '7',
      ANEXOS_TRANSFERENCIAS_SIMULTANEAS: '4',
      ANEXOS_IMAGEM_LADO_MAX_PX: '4000',
      ANEXOS_IMAGEM_PIXELS_MAX: '12000000',
    });
    expect([c.bytesMaxPorArquivo, c.itensMaxPorVersao, c.cotaPorInstituicaoBytes, c.prazoQuarentenaHoras, c.tentativasInspecao]).toEqual([5_000_000, 3, 50_000_000, 48, 10]);
    expect([c.carenciaExpurgoDias, c.transferenciasSimultaneasPorUsuario, c.imagemLadoMaxPx, c.imagemPixelsMax]).toEqual([7, 4, 4000, 12_000_000]);
  });
});

describe('configuração dos anexos: limites de validação', () => {
  const invalidos: [string, string][] = [
    ['ANEXOS_BYTES_MAX_ARQUIVO', '10000001'], // acima do CHECK do banco
    ['ANEXOS_BYTES_MAX_ARQUIVO', '0'],
    ['ANEXOS_ITENS_MAX_VERSAO', '6'], // acima do slot máximo
    ['ANEXOS_ITENS_MAX_VERSAO', '0'],
    ['ANEXOS_TENTATIVAS_INSPECAO', '11'], // acima da CHECK de tentativas
    ['ANEXOS_TENTATIVAS_INSPECAO', '0'],
    ['ANEXOS_PRAZO_QUARENTENA_HORAS', '0'],
    ['ANEXOS_PRAZO_QUARENTENA_HORAS', '169'],
    ['ANEXOS_CARENCIA_EXPURGO_DIAS', '0'],
    ['ANEXOS_TRANSFERENCIAS_SIMULTANEAS', '0'],
    ['ANEXOS_TRANSFERENCIAS_SIMULTANEAS', '11'],
    ['ANEXOS_IMAGEM_LADO_MAX_PX', '0'],
    ['ANEXOS_BYTES_MAX_ARQUIVO', '1.5'], // não inteiro
    ['ANEXOS_BYTES_MAX_ARQUIVO', 'dez'],
  ];
  it.each(invalidos)('%s=%s é recusado', (nome, valor) => {
    expect(() => lerConfiguracaoAnexos({ [nome]: valor })).toThrow();
  });

  it('a cota por instituição não pode ser menor que o limite por arquivo', () => {
    expect(() => lerConfiguracaoAnexos({ ANEXOS_BYTES_MAX_ARQUIVO: '10000000', ANEXOS_COTA_INSTITUICAO_BYTES: '10000000' })).not.toThrow();
    expect(() => lerConfiguracaoAnexos({ ANEXOS_BYTES_MAX_ARQUIVO: '10000000', ANEXOS_COTA_INSTITUICAO_BYTES: '9999999' })).toThrow();
  });
});

describe('raiz privada do armazenamento', () => {
  it('em produção é obrigatória; fora dela é opcional', () => {
    expect(() => lerConfiguracaoAnexos({ NODE_ENV: 'production' })).toThrow(/raiz privada/i);
    expect(() => lerConfiguracaoAnexos({ NODE_ENV: 'production', ANEXOS_RAIZ_PRIVADA: '' })).toThrow();
    expect(lerConfiguracaoAnexos({ NODE_ENV: 'production', ANEXOS_RAIZ_PRIVADA: raizSegura }).raizPrivada).toBe(path.resolve(raizSegura));
    expect(lerConfiguracaoAnexos({ NODE_ENV: 'development' }).raizPrivada).toBeUndefined();
    expect(lerConfiguracaoAnexos({ NODE_ENV: 'test' }).raizPrivada).toBeUndefined();
  });

  it('recusa caminho relativo, raiz do sistema, pasta dentro do repositório e ancestral do repositório', () => {
    expect(() => validarRaizPrivada('anexos/privado', repo)).toThrow(/absoluto/);
    expect(() => validarRaizPrivada(path.parse(repo).root, repo)).toThrow(/raiz do sistema/);
    expect(() => validarRaizPrivada(path.join(repo, 'server', 'anexos'), repo)).toThrow(/dentro do repositório/);
    expect(() => validarRaizPrivada(repo, repo)).toThrow(/dentro do repositório/);
    expect(() => validarRaizPrivada(path.join(repo, 'client', 'dist'), repo)).toThrow(/dentro do repositório/);
    expect(() => validarRaizPrivada(path.dirname(repo), repo)).toThrow(/conter o repositório/);
  });

  it('aceita uma pasta absoluta fora do repositório, inclusive de nome parecido', () => {
    expect(validarRaizPrivada(path.resolve('C:/dados/omnia-anexos'), repo)).toBe(path.resolve('C:/dados/omnia-anexos'));
    expect(validarRaizPrivada(repo + '-anexos', repo)).toBe(path.resolve(repo + '-anexos')); // irmã, não filha
  });

  it('usa o repositório real: uma pasta dentro de server/ é recusada pela leitura do ambiente', () => {
    expect(() => lerConfiguracaoAnexos({ ANEXOS_RAIZ_PRIVADA: path.resolve('.', 'anexos-privados') })).toThrow(/dentro do repositório/);
  });
});
