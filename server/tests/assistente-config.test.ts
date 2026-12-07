import { Writable } from 'node:stream';
import pino from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import {
  configuracaoAssistente,
  ErroDeConfiguracaoDoAssistente,
  lerConfiguracaoAssistente,
  PADROES_ASSISTENTE,
  substituirConfiguracaoAssistenteParaTeste,
} from '../src/shared/assistente-config.js';
import { CAMPOS_REDIGIDOS, OPCOES_LOGGER } from '../src/shared/logger.js';

afterEach(() => substituirConfiguracaoAssistenteParaTeste(undefined));

describe('configuração do assistente: padrões provisórios', () => {
  it('sem variáveis, usa os valores aprovados para a primeira publicação', () => {
    expect(lerConfiguracaoAssistente({})).toEqual({
      ativo: false,
      limitePorMinuto: 20,
      limitePorDia: 300,
      consultaMaxCaracteres: 200,
      sinonimosMaxPorGrupo: 8,
      expansaoMaxTermos: 12,
    });
    expect(PADROES_ASSISTENTE.limitePorDia).toBe(300);
  });

  it('variável vazia (como no .env.example) equivale a ausente', () => {
    const c = lerConfiguracaoAssistente({
      ASSISTENTE_ATIVO: '',
      ASSISTENTE_LIMITE_POR_MINUTO: '',
      ASSISTENTE_LIMITE_POR_DIA: '',
      ASSISTENTE_CONSULTA_MAX_CARACTERES: '',
      ASSISTENTE_SINONIMOS_MAX_POR_GRUPO: '',
      ASSISTENTE_EXPANSAO_MAX_TERMOS: '',
    });
    expect(c).toEqual(lerConfiguracaoAssistente({}));
  });

  it('aceita valores dentro dos limites, como texto de ambiente', () => {
    const c = lerConfiguracaoAssistente({
      ASSISTENTE_ATIVO: 'true',
      ASSISTENTE_LIMITE_POR_MINUTO: '5',
      ASSISTENTE_LIMITE_POR_DIA: '50',
      ASSISTENTE_CONSULTA_MAX_CARACTERES: '120',
      ASSISTENTE_SINONIMOS_MAX_POR_GRUPO: '4',
      ASSISTENTE_EXPANSAO_MAX_TERMOS: '6',
    });
    expect(c).toEqual({ ativo: true, limitePorMinuto: 5, limitePorDia: 50, consultaMaxCaracteres: 120, sinonimosMaxPorGrupo: 4, expansaoMaxTermos: 6 });
  });

  it('ignora variáveis que não são do assistente', () => {
    expect(lerConfiguracaoAssistente({ NODE_ENV: 'test', ANEXOS_ITENS_MAX_VERSAO: '3', JWT_SECRET: 'qualquer' })).toEqual(lerConfiguracaoAssistente({}));
  });
});

describe('configuração do assistente: ASSISTENTE_ATIVO', () => {
  it.each([
    ['true', true],
    ['TRUE', true],
    [' 1 ', true],
    ['false', false],
    ['False', false],
    ['0', false],
  ])('aceita %j como %s', (texto, esperado) => {
    expect(lerConfiguracaoAssistente({ ASSISTENTE_ATIVO: texto }).ativo).toBe(esperado);
  });

  it.each(['sim', 'nao', 'yes', '2', 'ligado', 'on'])('recusa %j', (texto) => {
    expect(() => lerConfiguracaoAssistente({ ASSISTENTE_ATIVO: texto })).toThrow();
  });
});

describe('configuração do assistente: valores inválidos derrubam a leitura', () => {
  it.each([
    ['ASSISTENTE_LIMITE_POR_MINUTO', '0'],
    ['ASSISTENTE_LIMITE_POR_MINUTO', '601'],
    ['ASSISTENTE_LIMITE_POR_MINUTO', 'abc'],
    ['ASSISTENTE_LIMITE_POR_MINUTO', '1.5'],
    ['ASSISTENTE_LIMITE_POR_DIA', '0'],
    ['ASSISTENTE_LIMITE_POR_DIA', '100001'],
    ['ASSISTENTE_CONSULTA_MAX_CARACTERES', '9'],
    ['ASSISTENTE_CONSULTA_MAX_CARACTERES', '201'],
    ['ASSISTENTE_SINONIMOS_MAX_POR_GRUPO', '1'],
    ['ASSISTENTE_SINONIMOS_MAX_POR_GRUPO', '21'],
    ['ASSISTENTE_EXPANSAO_MAX_TERMOS', '0'],
    ['ASSISTENTE_EXPANSAO_MAX_TERMOS', '51'],
  ])('%s = %j é recusado', (nome, valor) => {
    expect(() => lerConfiguracaoAssistente({ [nome]: valor })).toThrow();
  });

  it('os limites das faixas são aceitos', () => {
    expect(lerConfiguracaoAssistente({ ASSISTENTE_LIMITE_POR_MINUTO: '1', ASSISTENTE_CONSULTA_MAX_CARACTERES: '10', ASSISTENTE_SINONIMOS_MAX_POR_GRUPO: '2', ASSISTENTE_EXPANSAO_MAX_TERMOS: '1' })).toMatchObject({
      limitePorMinuto: 1,
      consultaMaxCaracteres: 10,
      sinonimosMaxPorGrupo: 2,
      expansaoMaxTermos: 1,
    });
    expect(lerConfiguracaoAssistente({ ASSISTENTE_LIMITE_POR_MINUTO: '600', ASSISTENTE_LIMITE_POR_DIA: '100000', ASSISTENTE_CONSULTA_MAX_CARACTERES: '200', ASSISTENTE_SINONIMOS_MAX_POR_GRUPO: '20', ASSISTENTE_EXPANSAO_MAX_TERMOS: '50' })).toMatchObject({
      limitePorMinuto: 600,
      limitePorDia: 100000,
    });
  });

  it('o limite por minuto não pode ser maior que o limite por dia, e o erro aponta a variável', () => {
    expect(() => lerConfiguracaoAssistente({ ASSISTENTE_LIMITE_POR_MINUTO: '100', ASSISTENTE_LIMITE_POR_DIA: '50' })).toThrow(/ASSISTENTE_LIMITE_POR_MINUTO|limite por minuto/);
    expect(lerConfiguracaoAssistente({ ASSISTENTE_LIMITE_POR_MINUTO: '50', ASSISTENTE_LIMITE_POR_DIA: '50' }).limitePorMinuto).toBe(50);
  });

  it('com o padrão do dia (300), um minuto maior que 300 também é recusado', () => {
    expect(() => lerConfiguracaoAssistente({ ASSISTENTE_LIMITE_POR_MINUTO: '400' })).toThrow();
  });
});

describe('configuração do assistente: leitura única do processo', () => {
  it('substituirConfiguracaoAssistenteParaTeste troca e limpa a configuração em cache', () => {
    substituirConfiguracaoAssistenteParaTeste({ ativo: true, limitePorMinuto: 3 });
    expect(configuracaoAssistente()).toMatchObject({ ativo: true, limitePorMinuto: 3, limitePorDia: 300 });
    substituirConfiguracaoAssistenteParaTeste(undefined);
  });
});

describe('logger: o texto digitado pelo usuário nunca vai para o log', () => {
  function registrar(objeto: Record<string, unknown>): string {
    const partes: string[] = [];
    const destino = new Writable({
      write(pedaco, _codificacao, pronto) {
        partes.push(pedaco.toString());
        pronto();
      },
    });
    pino(OPCOES_LOGGER, destino).info(objeto, 'HTTP');
    return partes.join('');
  }

  it('busca, consulta e texto são removidos no nível raiz e um nível abaixo', () => {
    const saida = registrar({
      requestId: 'r-1',
      status: 200,
      busca: 'segredo-busca',
      consulta: 'segredo-consulta',
      texto: 'segredo-texto',
      req: { busca: 'segredo-aninhado-1', consulta: 'segredo-aninhado-2', texto: 'segredo-aninhado-3' },
    });
    expect(saida).not.toContain('segredo');
    expect(saida).toContain('"requestId":"r-1"');
    expect(saida).toContain('"status":200');
  });

  it('continua removendo as credenciais que já eram removidas', () => {
    const saida = registrar({ senha: 'x-senha', token: 'x-token', refreshToken: 'x-refresh', authorization: 'x-auth' });
    expect(saida).not.toMatch(/x-senha|x-token|x-refresh|x-auth/);
  });

  it('a lista contém as três chaves novas e as quatro antigas', () => {
    for (const campo of ['senha', 'token', 'refreshToken', 'authorization', 'busca', 'consulta', 'texto']) expect(CAMPOS_REDIGIDOS).toContain(campo);
  });
});

describe('configuracaoAssistente(): configuração inválida no uso', () => {
  afterEach(() => substituirConfiguracaoAssistenteParaTeste(undefined));

  it('lança um erro próprio (não um ZodError, que a API responderia como 400), sem o valor da variável', () => {
    const antes = process.env.ASSISTENTE_LIMITE_POR_MINUTO;
    process.env.ASSISTENTE_LIMITE_POR_MINUTO = 'valor-secreto-invalido';
    try {
      substituirConfiguracaoAssistenteParaTeste(undefined);
      let erro: unknown;
      try { configuracaoAssistente(); } catch (e) { erro = e; }
      expect(erro).toBeInstanceOf(ErroDeConfiguracaoDoAssistente);
      expect((erro as Error).name).toBe('ErroDeConfiguracaoDoAssistente');
      expect((erro as Error).message).not.toContain('valor-secreto-invalido');
      expect(JSON.stringify(erro)).not.toContain('valor-secreto-invalido');
    } finally {
      if (antes === undefined) delete process.env.ASSISTENTE_LIMITE_POR_MINUTO; else process.env.ASSISTENTE_LIMITE_POR_MINUTO = antes;
    }
  });

  it('com minuto acima do máximo (600) ou acima do dia a leitura também falha com o erro próprio', () => {
    for (const [minuto, dia] of [['601', '100000'], ['50', '10']]) {
      const antes = [process.env.ASSISTENTE_LIMITE_POR_MINUTO, process.env.ASSISTENTE_LIMITE_POR_DIA];
      process.env.ASSISTENTE_LIMITE_POR_MINUTO = minuto; process.env.ASSISTENTE_LIMITE_POR_DIA = dia;
      try {
        substituirConfiguracaoAssistenteParaTeste(undefined);
        expect(() => configuracaoAssistente()).toThrow(ErroDeConfiguracaoDoAssistente);
      } finally {
        for (const [k, v] of [['ASSISTENTE_LIMITE_POR_MINUTO', antes[0]], ['ASSISTENTE_LIMITE_POR_DIA', antes[1]]] as const) if (v === undefined) delete process.env[k]; else process.env[k] = v;
      }
    }
  });
});
