import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { agruparAchados, montarUnidades, type AchadoDeSinonimo } from '../src/modules/assistente/unidades-cobertura.js';

const achado = (inicio: number, tamanho: number, gatilho: string, termos: string[], grupo = 1): AchadoDeSinonimo => ({ inicio, tamanho, grupo, gatilho, termos: [...termos].sort() });

describe('montarUnidades: unidades de cobertura e tetos', () => {
  it('sem trechos reconhecidos, todas as palavras ficam livres e nada é acrescentado', () => {
    const r = montarUnidades(['fracoes', 'equivalentes'], [], 12);
    expect(r).toEqual({ palavrasLivres: ['fracoes', 'equivalentes'], sinonimos: [], acrescentados: 0, truncado: false });
  });

  it('um termo e seus sinônimos são UMA unidade: o gatilho primeiro, depois os outros do grupo; as demais palavras ficam livres', () => {
    const r = montarUnidades(['fracao', 'equivalente'], [achado(1, 1, 'fracao', ['fracao', 'metade', 'pedaco'])], 12);
    expect(r.sinonimos).toHaveLength(1);
    expect(r.sinonimos[0]).toMatchObject({ inicio: 1, tamanho: 1, alternativas: ['fracao', 'metade', 'pedaco'], acrescentados: 2 });
    expect(r.palavrasLivres).toEqual(['equivalente']);
    expect(r).toMatchObject({ acrescentados: 2, truncado: false });
  });

  it('termo composto: a frase inteira (até 4 palavras) é uma unidade e consome as palavras', () => {
    const r = montarUnidades(['dividir', 'em', 'partes', 'iguais', 'agora'], [achado(1, 4, 'dividir em partes iguais', ['dividir em partes iguais', 'fracao'])], 12);
    expect(r.sinonimos).toHaveLength(1);
    expect(r.sinonimos[0]!.alternativas).toEqual(['dividir em partes iguais', 'fracao']);
    expect(r.palavrasLivres).toEqual(['agora']);
  });

  it('em cada posição vale o trecho MAIS LONGO; o mais curto dentro dele é ignorado', () => {
    const palavras = ['parte', 'do', 'todo'];
    const r = montarUnidades(palavras, [achado(1, 1, 'parte', ['parte', 'pedaco'], 1), achado(1, 3, 'parte do todo', ['parte do todo', 'fracao'], 2), achado(3, 1, 'todo', ['todo', 'inteiro'], 3)], 12);
    expect(r.sinonimos.map((s) => s.alternativas[0])).toEqual(['parte do todo']);
    expect(r.palavrasLivres).toEqual([]);
  });

  it('trechos que começam dentro de um já tomado são ignorados; os seguintes valem', () => {
    const r = montarUnidades(['a', 'b', 'c', 'd'], [achado(1, 2, 'a b', ['a b', 'x1']), achado(2, 2, 'b c', ['b c', 'x2'], 2), achado(3, 1, 'c', ['c', 'x3'], 3)], 12);
    expect(r.sinonimos.map((s) => s.alternativas[0])).toEqual(['a b', 'c']);
    expect(r.palavrasLivres).toEqual(['d']);
  });

  it('unidades de sinônimo seguem a ordem em que aparecem na consulta, não a ordem dos achados recebidos', () => {
    const r = montarUnidades(['x', 'y', 'z'], [achado(3, 1, 'z', ['z', 'z2'], 2), achado(1, 1, 'x', ['x', 'x2'], 1)], 12);
    expect(r.sinonimos.map((s) => s.alternativas[0])).toEqual(['x', 'z']);
  });

  it('teto de termos acrescentados por consulta: usa os primeiros na ordem de aparição e marca truncado', () => {
    const g = (p: string) => [p, ...Array.from({ length: 7 }, (_, i) => `${p}${i + 1}`)];
    const palavras = ['aa', 'bb', 'cc'];
    const r = montarUnidades(palavras, [achado(1, 1, 'aa', g('aa'), 1), achado(2, 1, 'bb', g('bb'), 2), achado(3, 1, 'cc', g('cc'), 3)], 12);
    expect(r.sinonimos.map((s) => s.acrescentados)).toEqual([7, 5, 0]);
    expect(r.acrescentados).toBe(12);
    expect(r.truncado).toBe(true);
    // o terceiro termo continua sendo uma unidade (só com o gatilho): a cobertura não muda de denominador por causa do teto
    expect(r.sinonimos[2]!.alternativas).toEqual(['cc']);
    // dentro do grupo, a ordem é a alfabética dos termos (os cortados são os últimos)
    expect(r.sinonimos[1]!.alternativas).toEqual(['bb', 'bb1', 'bb2', 'bb3', 'bb4', 'bb5']);
  });

  it('exatamente no teto não trunca; um acima trunca; teto 0 não acrescenta nada', () => {
    const grupo = ['k', ...Array.from({ length: 12 }, (_, i) => `k${String(i).padStart(2, '0')}`)];
    expect(montarUnidades(['k'], [achado(1, 1, 'k', grupo)], 12)).toMatchObject({ acrescentados: 12, truncado: false });
    expect(montarUnidades(['k'], [achado(1, 1, 'k', [...grupo, 'k99'])], 12)).toMatchObject({ acrescentados: 12, truncado: true });
    const zero = montarUnidades(['k'], [achado(1, 1, 'k', grupo)], 0);
    expect(zero).toMatchObject({ acrescentados: 0, truncado: true });
    expect(zero.sinonimos[0]!.alternativas).toEqual(['k']);
  });

  it('um grupo só com o gatilho (nada a acrescentar) não trunca', () => {
    expect(montarUnidades(['solo'], [achado(1, 1, 'solo', ['solo'])], 12)).toMatchObject({ acrescentados: 0, truncado: false });
  });

  it('trechos fora dos limites da consulta são ignorados (defesa contra dados inconsistentes)', () => {
    const r = montarUnidades(['a', 'b'], [achado(2, 2, 'b c', ['b c', 'z']), achado(0, 1, 'a', ['a', 'y'])], 12);
    expect(r.sinonimos).toEqual([]);
    expect(r.palavrasLivres).toEqual(['a', 'b']);
  });

  it('o mesmo termo digitado duas vezes vira duas unidades (cada ocorrência é um termo digitado)', () => {
    const r = montarUnidades(['mar', 'e', 'mar'], [achado(1, 1, 'mar', ['mar', 'oceano']), achado(3, 1, 'mar', ['mar', 'oceano'])], 12);
    expect(r.sinonimos).toHaveLength(2);
    expect(r.palavrasLivres).toEqual(['e']);
  });
});

describe('agruparAchados', () => {
  it('um trecho que reconhece termos de DOIS grupos junta os termos dos dois (união), com um só gatilho', () => {
    const r = agruparAchados([
      { inicio: 1, tamanho: 1, grupo: 1, gatilho: 'fracao', termo: 'fracao' },
      { inicio: 1, tamanho: 1, grupo: 1, gatilho: 'fracao', termo: 'metade' },
      { inicio: 1, tamanho: 1, grupo: 2, gatilho: 'fracoes', termo: 'fracoes' },
      { inicio: 1, tamanho: 1, grupo: 2, gatilho: 'fracoes', termo: 'pedaco' },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ inicio: 1, tamanho: 1, gatilho: 'fracao', termos: ['fracao', 'fracoes', 'metade', 'pedaco'] });
    expect(montarUnidades(['fracao'], r, 12)).toMatchObject({ acrescentados: 3, truncado: false });
  });

  it('agrupa as linhas (trecho x termo do grupo), ordena os termos e ignora as linhas sem achado', () => {
    const r = agruparAchados([
      { inicio: 1, tamanho: 1, grupo: 5, gatilho: 'fracao', termo: 'pedaco' },
      { inicio: 1, tamanho: 1, grupo: 5, gatilho: 'fracao', termo: 'fracao' },
      { inicio: 1, tamanho: 1, grupo: 5, gatilho: 'fracao', termo: 'metade' },
      { inicio: 1, tamanho: 1, grupo: 5, gatilho: 'fracao', termo: 'metade' },
      { inicio: 2, tamanho: 2, grupo: 7, gatilho: 'parte do todo', termo: 'parte do todo' },
      { inicio: null, tamanho: null, grupo: null, gatilho: null, termo: null },
    ]);
    expect(r).toEqual([
      { inicio: 1, tamanho: 1, grupo: 5, gatilho: 'fracao', termos: ['fracao', 'metade', 'pedaco'] },
      { inicio: 2, tamanho: 2, grupo: 7, gatilho: 'parte do todo', termos: ['parte do todo'] },
    ]);
    expect(agruparAchados([])).toEqual([]);
  });
});

describe('pesquisa por unidades: guardas sobre o código-fonte', () => {
  const fonte = readFileSync(new URL('../src/modules/assistente/pesquisa-unidades.ts', import.meta.url), 'utf8');
  const migracao = readFileSync(new URL('../prisma/migrations/202612060001_normalizacao_busca/migration.sql', import.meta.url), 'utf8');

  it('a dobra dos lexemas usa exatamente as 24 letras de biblioteca_tsvector_pt (conferido na 12ª migração)', async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/omnia_test';
    process.env.JWT_SECRET ??= 'test-only-secret-at-least-32-characters';
    process.env.CORS_ORIGIN ??= 'http://localhost:5173';
    const { CARACTERES_DA_DOBRA } = await import('../src/modules/assistente/pesquisa-unidades.js');
    const corpo = migracao.slice(migracao.indexOf('CREATE FUNCTION public.biblioteca_tsvector_pt'));
    expect(corpo).toContain(`'${CARACTERES_DA_DOBRA.de}', '${CARACTERES_DA_DOBRA.para}'`);
    expect([...CARACTERES_DA_DOBRA.de]).toHaveLength(24);
    expect([...CARACTERES_DA_DOBRA.para]).toHaveLength(24);
  });

  it('a tsquery de cada alternativa segue o caminho do vetor: preparar_pt, stemmer portuguese, dobra dos lexemas; nada de dobrar antes do stemmer', () => {
    expect(fonte).toMatch(/phraseto_tsquery\('pg_catalog\.portuguese', public\.biblioteca_preparar_pt\(u\.termo\)\)/);
    expect(fonte).toMatch(/translate\(phraseto_tsquery[\s\S]{0,200}::text,\s*\$\{ACENTOS\}::text, \$\{SEM_ACENTOS\}::text\)::tsquery/);
    expect(fonte).not.toMatch(/phraseto_tsquery\([^)]*biblioteca_dobrar_pt/);
    expect(fonte).not.toMatch(/plainto_tsquery|(?<![a-z])to_tsquery\(/);
  });

  it('não normaliza em JavaScript: janela e termos são comparados pela chave de radical calculada no SQL (E6b), a MESMA das alternativas', () => {
    const chave = readFileSync(new URL('../src/modules/assistente/chave-radical.ts', import.meta.url), 'utf8');
    const sinonimos = readFileSync(new URL('../src/modules/assistente/sinonimos.ts', import.meta.url), 'utf8');
    expect(fonte).not.toMatch(/\.normalize\(['"]NFD['"]\)/);
    // a chave: preparar_pt -> stemmer portuguese -> dobra dos lexemas (24 letras); nada de biblioteca_dobrar_pt antes do stemmer
    expect(chave).toMatch(/phraseto_tsquery\('pg_catalog\.portuguese', public\.biblioteca_preparar_pt\(\$\{texto\}\)\)/);
    expect(chave).toMatch(/translate\(\(\$\{tsquery\}\)::text, \$\{ACENTOS\}::text, \$\{SEM_ACENTOS\}::text\)/);
    expect(chave).not.toMatch(/biblioteca_dobrar_pt\(/);
    // as janelas digitadas e os termos da versão usam os mesmos dois ajudantes
    expect(fonte).toContain('dobrarLexemas(Prisma.sql`x.tq`)');
    expect(fonte).toContain('tsqueryDoTexto(Prisma.sql`j.texto`)');
    expect(sinonimos).toContain('dobrarLexemas(Prisma.sql`x.tq`)');
    expect(sinonimos).toContain('tsqueryDoTexto(Prisma.sql`t.termo`)');
    // as janelas são comparadas aos termos pela chave, no cache por id da versão
    expect(fonte).toContain('versao.porChave.get(j.chave)');
    // a chave antiga (biblioteca_dobrar_pt sobre a janela) não pode voltar
    expect(fonte).not.toMatch(/biblioteca_dobrar_pt\(string_agg/);
    expect(fonte).not.toMatch(/t\.termo = j\.chave/);
  });

  it('o limiar é o de pesquisa.ts e a lista de genéricas é a de pesquisar() (soGenericas reexportada, sem cópia)', () => {
    expect(fonte).toContain("import { coberturaMinima, soGenericas } from '../biblioteca/pesquisa.js'");
    expect(fonte).not.toMatch(/const genericas|0\.5\b/);
  });
});
