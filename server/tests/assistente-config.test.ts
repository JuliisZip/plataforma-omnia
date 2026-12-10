import { Writable } from 'node:stream';
import pino from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from '../src/shared/validation.js';
import {
  assistenteAtivo,
  assistenteExternoAtivo,
  configuracaoAssistente,
  ErroDeConfiguracaoDoAssistente,
  lerConfiguracaoAssistente,
  nomesDeVariaveisInvalidas,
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
      externoAtivo: false,
      externoTimeoutMs: 4000,
      externoTetoDiario: 80,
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
    expect(c).toEqual({
      ativo: true, limitePorMinuto: 5, limitePorDia: 50, consultaMaxCaracteres: 120, sinonimosMaxPorGrupo: 4, expansaoMaxTermos: 6,
      externoAtivo: false, externoTimeoutMs: 4000, externoTetoDiario: 80,
    });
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

describe('configuracaoAssistente(): o erro leva só os NOMES das variáveis inválidas', () => {
  afterEach(() => substituirConfiguracaoAssistenteParaTeste(undefined));
  const comAmbiente = (vars: Record<string, string>, fn: () => void) => {
    const antes = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
    Object.assign(process.env, vars);
    try {
      substituirConfiguracaoAssistenteParaTeste(undefined);
      fn();
    } finally {
      for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  };
  const capturar = (): ErroDeConfiguracaoDoAssistente => {
    try { configuracaoAssistente(); } catch (e) { return e as ErroDeConfiguracaoDoAssistente; }
    throw new Error('a configuração deveria ter falhado');
  };

  it('três variáveis inválidas: o erro lista as três pelo nome e não contém nenhum dos valores (mensagem, JSON, stack, causa)', () => {
    comAmbiente(
      { ASSISTENTE_ATIVO: 'talvez-valor-um', ASSISTENTE_LIMITE_POR_MINUTO: 'valor-secreto-dois', ASSISTENTE_EXPANSAO_MAX_TERMOS: '9999999-valor-tres' },
      () => {
        const erro = capturar();
        expect([...erro.variaveis].sort()).toEqual(['ASSISTENTE_ATIVO', 'ASSISTENTE_EXPANSAO_MAX_TERMOS', 'ASSISTENTE_LIMITE_POR_MINUTO']);
        const tudo = [erro.message, JSON.stringify(erro), String(erro.stack), JSON.stringify(Object.getOwnPropertyNames(erro))].join(' | ');
        for (const valor of ['talvez-valor-um', 'valor-secreto-dois', '9999999-valor-tres', 'valor-tres']) expect(tudo).not.toContain(valor);
        expect((erro as { cause?: unknown }).cause).toBeUndefined();
      },
    );
  });

  it('minuto acima do dia: aponta ASSISTENTE_LIMITE_POR_MINUTO (o caminho da regra cruzada), sem os números', () => {
    comAmbiente({ ASSISTENTE_LIMITE_POR_MINUTO: '55', ASSISTENTE_LIMITE_POR_DIA: '11' }, () => {
      const erro = capturar();
      expect(erro.variaveis).toEqual(['ASSISTENTE_LIMITE_POR_MINUTO']);
      expect(JSON.stringify(erro)).not.toMatch(/55|11/);
    });
  });

  it('só caminhos no formato ASSISTENTE_* entram na lista; erro de outro tipo ou de outro formato de nome não lista nada', () => {
    const doZod = z.object({ OUTRA_COISA: z.string(), ASSISTENTE_X: z.string() }).safeParse({ OUTRA_COISA: 1, ASSISTENTE_X: 2 }).error;
    expect(nomesDeVariaveisInvalidas(doZod)).toEqual(['ASSISTENTE_X']);
    expect(nomesDeVariaveisInvalidas(new Error('qualquer'))).toEqual([]);
    expect(nomesDeVariaveisInvalidas(null)).toEqual([]);
  });
});

describe('assistenteAtivo(): lê só a flag', () => {
  afterEach(() => substituirConfiguracaoAssistenteParaTeste(undefined));
  const ativo = (amb: Record<string, string>) => assistenteAtivo(amb as NodeJS.ProcessEnv);

  it('com a flag desligada ou ausente, nenhuma outra variável inválida atrapalha (devolve false)', () => {
    substituirConfiguracaoAssistenteParaTeste(undefined);
    expect(ativo({})).toBe(false);
    expect(ativo({ ASSISTENTE_ATIVO: 'false', ASSISTENTE_LIMITE_POR_MINUTO: 'x', ASSISTENTE_LIMITE_POR_DIA: '0', ASSISTENTE_EXPANSAO_MAX_TERMOS: 'y' })).toBe(false);
    expect(ativo({ ASSISTENTE_ATIVO: '', ASSISTENTE_LIMITE_POR_MINUTO: 'x' })).toBe(false);
    expect(ativo({ ASSISTENTE_ATIVO: '0', ASSISTENTE_LIMITE_POR_MINUTO: '700' })).toBe(false);
  });

  it('com a flag ligada devolve true (a configuração completa só é validada por configuracaoAssistente())', () => {
    substituirConfiguracaoAssistenteParaTeste(undefined);
    expect(ativo({ ASSISTENTE_ATIVO: 'true' })).toBe(true);
    expect(ativo({ ASSISTENTE_ATIVO: ' TRUE ', ASSISTENTE_LIMITE_POR_MINUTO: 'x' })).toBe(true);
  });

  it('flag inválida: o erro próprio lista só ASSISTENTE_ATIVO e não traz o valor', () => {
    substituirConfiguracaoAssistenteParaTeste(undefined);
    let erro: unknown;
    try { ativo({ ASSISTENTE_ATIVO: 'talvez-valor-flag', ASSISTENTE_LIMITE_POR_MINUTO: 'x' }); } catch (e) { erro = e; }
    expect(erro).toBeInstanceOf(ErroDeConfiguracaoDoAssistente);
    expect((erro as ErroDeConfiguracaoDoAssistente).variaveis).toEqual(['ASSISTENTE_ATIVO']);
    expect(JSON.stringify(erro) + String((erro as Error).message)).not.toContain('talvez-valor-flag');
  });

  it('com a configuração em cache (testes), devolve a flag do cache sem olhar o ambiente', () => {
    substituirConfiguracaoAssistenteParaTeste({ ativo: true });
    expect(ativo({ ASSISTENTE_ATIVO: 'false' })).toBe(true);
    substituirConfiguracaoAssistenteParaTeste({ ativo: false });
    expect(ativo({ ASSISTENTE_ATIVO: 'true' })).toBe(false);
  });
});

describe('configuração da fatia 2 (busca externa na OpenAlex)', () => {
  it('padrão: desligada, timeout de 4 s e teto diário de 80 sem chave', () => {
    const c = lerConfiguracaoAssistente({});
    expect(c).toMatchObject({ externoAtivo: false, externoTimeoutMs: 4000, externoTetoDiario: 80 });
  });
  it('com OPENALEX_API_KEY presente (o valor nunca entra na configuração), o teto padrão sobe para 600', () => {
    const c = lerConfiguracaoAssistente({ OPENALEX_API_KEY: 'chave-ficticia' });
    expect(c.externoTetoDiario).toBe(600);
    expect(JSON.stringify(c)).not.toContain('chave-ficticia');
    expect(lerConfiguracaoAssistente({ OPENALEX_API_KEY: '   ' }).externoTetoDiario).toBe(80);
  });
  it('aceita valores explícitos e as faixas', () => {
    expect(lerConfiguracaoAssistente({ ASSISTENTE_EXTERNO_ATIVO: 'true', ASSISTENTE_EXTERNO_TETO_DIARIO: '25', ASSISTENTE_EXTERNO_TIMEOUT_MS: '2500' })).toMatchObject({
      externoAtivo: true, externoTetoDiario: 25, externoTimeoutMs: 2500,
    });
    for (const [nome, valor] of [['ASSISTENTE_EXTERNO_TETO_DIARIO', '0'], ['ASSISTENTE_EXTERNO_TETO_DIARIO', '5001'], ['ASSISTENTE_EXTERNO_TIMEOUT_MS', '100'], ['ASSISTENTE_EXTERNO_TIMEOUT_MS', '20000'], ['ASSISTENTE_EXTERNO_ATIVO', 'sim']] as const)
      expect(() => lerConfiguracaoAssistente({ [nome]: valor }), nome + valor).toThrow();
  });
  it('assistenteExternoAtivo() lê só a flag: outra variável inválida não atrapalha; flag inválida aponta só o nome', () => {
    expect(assistenteExternoAtivo({ ASSISTENTE_EXTERNO_TETO_DIARIO: 'lixo' })).toBe(false);
    expect(assistenteExternoAtivo({ ASSISTENTE_EXTERNO_ATIVO: 'true' })).toBe(true);
    let erro: unknown;
    try { assistenteExternoAtivo({ ASSISTENTE_EXTERNO_ATIVO: 'sim' }); } catch (e) { erro = e; }
    expect(erro).toBeInstanceOf(ErroDeConfiguracaoDoAssistente);
    expect((erro as ErroDeConfiguracaoDoAssistente).variaveis).toEqual(['ASSISTENTE_EXTERNO_ATIVO']);
    expect(JSON.stringify(erro)).not.toContain('sim');
  });
  it('com a configuração em cache (testes), devolve a flag do cache', () => {
    substituirConfiguracaoAssistenteParaTeste({ externoAtivo: true });
    expect(assistenteExternoAtivo({})).toBe(true);
    expect(configuracaoAssistente().externoAtivo).toBe(true);
  });
});
