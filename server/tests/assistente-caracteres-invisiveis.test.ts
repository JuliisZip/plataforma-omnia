import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Guarda contra caracteres invisíveis ou de aparência enganosa GRAVADOS CRUS no código do assistente e nos testes do filtro: espaço
// sem quebra, hífen suave, largura zero, BOM, espaços estreitos, hífens e travessões Unicode, sinal de menos e dígitos de largura
// total. Quando um texto de teste precisa deles, escreve-se o escape (\uXXXX), que é legível e revisável. Este arquivo também não
// contém nenhum deles crus: a expressão abaixo é montada só com escapes.
const CRUS = /[\u00A0\u00AD\u200B-\u200D\u2060\uFEFF\u202F\u2007\u2010-\u2015\u2212\uFF10-\uFF19]/u;

const servidor = new URL('../', import.meta.url);
const listar = (pasta: string, aceita: (nome: string) => boolean): string[] =>
  readdirSync(new URL(pasta, servidor)).filter(aceita).map((n) => pasta + n);

// Todo o módulo do assistente, os scripts do operador do assistente e os testes do assistente e do filtro de dados pessoais.
const ARQUIVOS = [
  ...listar('src/modules/assistente/', (n) => n.endsWith('.ts')),
  ...listar('scripts/', (n) => n.startsWith('assistente-')),
  ...listar('tests/', (n) => /^(assistente|filtro-dados-pessoais|regras-disciplina-nivel)/.test(n) && /\.(ts|json)$/.test(n)),
  'tests/fixtures/dados-pessoais-sinteticos.json',
  'src/shared/assistente-config.ts',
];

describe('caracteres invisíveis crus', () => {
  it('há arquivos para verificar (a guarda não pode passar vazia)', () => {
    expect(ARQUIVOS.length).toBeGreaterThanOrEqual(10);
    expect(ARQUIVOS).toContain('src/modules/assistente/filtro-dados-pessoais.ts');
    expect(ARQUIVOS).toContain('tests/filtro-dados-pessoais.test.ts');
  });

  it.each(ARQUIVOS)('%s não contém caractere invisível cru', (arquivo) => {
    const texto = readFileSync(new URL(arquivo, servidor), 'utf8');
    const achados: string[] = [];
    texto.split(/\r?\n/).forEach((linha, i) => {
      for (const c of linha) if (CRUS.test(c)) achados.push(`linha ${i + 1}: U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);
    });
    expect(achados).toEqual([]);
  });

  it('a própria expressão detecta cada caractere da lista (a guarda funciona)', () => {
    for (const c of ['\u00A0', '\u00AD', '\u200B', '\u200C', '\u200D', '\u2060', '\uFEFF', '\u202F', '\u2007', '\u2010', '\u2013', '\u2015', '\u2212', '\uFF11'])
      expect(CRUS.test(`a${c}b`), `U+${c.codePointAt(0)!.toString(16)}`).toBe(true);
    expect(CRUS.test('texto comum, com acentuação: frações - 2026-2027')).toBe(false);
  });
});
