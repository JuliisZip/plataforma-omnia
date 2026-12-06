import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analisarDadosPessoais, avisoNomeProvavel } from '../src/modules/assistente/filtro-dados-pessoais.js';
import { cpfValido, PADRAO_TELEFONE, type CategoriaDadoPessoal } from '../src/modules/assistente/padroes-dados-pessoais.js';

interface CasoRecusa {
  categoria: CategoriaDadoPessoal;
  origem: 'professor' | 'aluno' | 'neutra';
  texto: string;
  trecho: string;
}
const fx = JSON.parse(readFileSync(new URL('./fixtures/dados-pessoais-sinteticos.json', import.meta.url), 'utf8')) as {
  recusa: CasoRecusa[];
  legitimas: string[];
  legitimasAmbiguas: { texto: string; motivo: string }[];
  aviso: { ignoradas: string[]; com: string[]; sem: string[] };
};
const CATEGORIAS: CategoriaDadoPessoal[] = ['email', 'uuid', 'cpf', 'telefone'];

describe('filtro de dados pessoais: conjunto sintético das quatro categorias (detecção de 100%)', () => {
  for (const categoria of CATEGORIAS) {
    const casos = fx.recusa.filter((c) => c.categoria === categoria);

    it(`${categoria}: o conjunto tem casos e todos são recusados com a categoria certa (${casos.length} casos)`, () => {
      expect(casos.length).toBeGreaterThanOrEqual(6);
      const erros = casos.filter((c) => analisarDadosPessoais(c.texto).recusa?.categoria !== categoria).map((c) => c.texto);
      expect(erros).toEqual([]);
    });
  }

  it('o conjunto inclui frases típicas de aluno (escola, turma, colega) em todas as categorias', () => {
    for (const categoria of CATEGORIAS) expect(fx.recusa.filter((c) => c.categoria === categoria && c.origem === 'aluno').length).toBeGreaterThanOrEqual(2);
    const aluno = fx.recusa.filter((c) => c.origem === 'aluno');
    expect(aluno.some((c) => /escola/i.test(c.texto))).toBe(true);
    expect(aluno.some((c) => /turma/i.test(c.texto))).toBe(true);
    expect(aluno.some((c) => /colega/i.test(c.texto))).toBe(true);
    const erros = aluno.filter((c) => analisarDadosPessoais(c.texto).recusa?.categoria !== c.categoria).map((c) => c.texto);
    expect(erros).toEqual([]);
  });

  it('a recusa cita só a categoria: o trecho nunca aparece no resultado', () => {
    for (const c of fx.recusa) {
      const r = analisarDadosPessoais(c.texto);
      expect(r.recusa, c.texto).not.toBeNull();
      expect(JSON.stringify(r), c.texto).not.toContain(c.trecho);
      expect(r.recusa!.orientacao).toMatch(/não digite dados pessoais/);
    }
  });

  it('a orientação é uma só frase por categoria, igual para qualquer texto da mesma categoria', () => {
    for (const categoria of CATEGORIAS) {
      const orientacoes = new Set(fx.recusa.filter((c) => c.categoria === categoria).map((c) => analisarDadosPessoais(c.texto).recusa!.orientacao));
      expect(orientacoes.size).toBe(1);
    }
  });
});

describe('filtro de dados pessoais: consultas legítimas com números (recusa indevida)', () => {
  it('nenhuma das consultas legítimas é recusada', () => {
    expect(fx.legitimas.length).toBeGreaterThanOrEqual(40);
    const recusadas = fx.legitimas.filter((t) => analisarDadosPessoais(t).recusa !== null);
    expect(recusadas).toEqual([]);
  });

  it('falsos positivos conhecidos: número de lista seguido de ano tem a forma de DDD mais telefone e é recusado', () => {
    // Medido e declarado: o padrão de telefone não distingue "12 2023-2024" de um telefone. A orientação mostra a categoria e o usuário reescreve.
    for (const c of fx.legitimasAmbiguas) expect(analisarDadosPessoais(c.texto).recusa?.categoria, c.texto).toBe('telefone');
  });

  it('telefone exige DDD e separadores: anos, intervalos e números soltos passam', () => {
    for (const t of ['plano 2026-2027', '1234-5678', '91234-5678', '11912345678', 'oficina 11 de março', '2026 2027 2028'])
      expect(analisarDadosPessoais(t).recusa, t).toBeNull();
  });
});

describe('filtro de dados pessoais: CPF', () => {
  it.each(['52998224725', '11144477735', '39053344705', '12345678909', '00000000191'])('%s tem dígitos verificadores válidos', (d) => {
    expect(cpfValido(d)).toBe(true);
  });
  it.each(['12345678901', '11111111111', '00000000000', '5299822472', '529982247250', '5299822472a', ''])('%j não é um CPF válido', (d) => {
    expect(cpfValido(d)).toBe(false);
  });
  it('11 dígitos só são recusados se forem um CPF válido; pontuado é recusado mesmo com dígitos errados', () => {
    expect(analisarDadosPessoais('52998224725').recusa?.categoria).toBe('cpf');
    expect(analisarDadosPessoais('12345678901').recusa).toBeNull();
    expect(analisarDadosPessoais('11111111111').recusa).toBeNull();
    expect(analisarDadosPessoais('123.456.789-00').recusa?.categoria).toBe('cpf');
  });
  it('um CPF dentro de um número maior não é lido como CPF', () => {
    expect(analisarDadosPessoais('código 5299822472599').recusa).toBeNull();
    expect(analisarDadosPessoais('código 052998224725').recusa).toBeNull();
  });
});

describe('filtro de dados pessoais: ordem das categorias e independência do aviso', () => {
  it('se mais de uma categoria aparece, vale a primeira: e-mail, UUID, CPF, telefone', () => {
    expect(analisarDadosPessoais('a@b.exemplo e (11) 91234-5678').recusa?.categoria).toBe('email');
    expect(analisarDadosPessoais('123e4567-e89b-12d3-a456-426614174000 e 529.982.247-25').recusa?.categoria).toBe('uuid');
    expect(analisarDadosPessoais('529.982.247-25 e (11) 91234-5678').recusa?.categoria).toBe('cpf');
  });

  it('o resultado tem só recusa e avisoNomeProvavel (nenhum texto devolvido)', () => {
    expect(Object.keys(analisarDadosPessoais('frações equivalentes')).sort()).toEqual(['avisoNomeProvavel', 'recusa']);
  });

  it('recusa e aviso são independentes: o aviso continua sendo calculado quando há recusa', () => {
    const r = analisarDadosPessoais('atividade do colega Pedro, e-mail pedro@escola.exemplo');
    expect(r.recusa?.categoria).toBe('email');
    expect(r.avisoNomeProvavel).toBe(true);
  });

  it('texto decomposto (NFD) é tratado como o composto', () => {
    expect(analisarDadosPessoais('atividades para o João').avisoNomeProvavel).toBe(true);
  });

  it('o padrão de telefone usa (?<!\\d), e não \\b, antes do parêntese (a publicação não detecta "(11) 91234-5678")', () => {
    expect(PADRAO_TELEFONE.test('ligar (11) 91234-5678')).toBe(true);
    expect(PADRAO_TELEFONE.test('tel:(11) 91234-5678')).toBe(true);
  });
});

describe('filtro de dados pessoais: aviso de nome próprio provável (nunca recusa nem altera o texto)', () => {
  const ignoradas = new Set(fx.aviso.ignoradas);

  it.each(fx.aviso.com)('avisa: %s', (t) => {
    expect(avisoNomeProvavel(t, ignoradas)).toBe(true);
    expect(analisarDadosPessoais(t, { palavrasIgnoradas: ignoradas }).recusa).toBeNull();
  });

  it.each(fx.aviso.sem)('não avisa: %s', (t) => {
    // "João precisa de atividade": o nome no início da frase não conta (limitação declarada). "Matemática" e "Língua Portuguesa" são disciplinas publicadas.
    expect(avisoNomeProvavel(t, ignoradas)).toBe(false);
  });

  it('palavras ignoradas valem só para a lista recebida', () => {
    expect(avisoNomeProvavel('atividade de Matemática')).toBe(true);
    expect(avisoNomeProvavel('atividade de Matemática', new Set(['matemática']))).toBe(false);
  });

  it('o aviso olha cada frase: a primeira palavra de cada frase não conta', () => {
    expect(avisoNomeProvavel('frações. Joana quer atividade')).toBe(false);
    expect(avisoNomeProvavel('frações. Atividade da Joana')).toBe(true);
  });

  it('siglas em maiúsculas e palavras de até duas letras não avisam', () => {
    expect(avisoNomeProvavel('atividade da BNCC e do MEC')).toBe(false);
    expect(avisoNomeProvavel('atividade de Dó')).toBe(false);
  });
});

describe('filtro de dados pessoais: desempenho e entradas extremas', () => {
  it('um texto longo sem arroba não trava (sem retrocesso catastrófico)', () => {
    const t0 = performance.now();
    analisarDadosPessoais('a'.repeat(5000));
    analisarDadosPessoais('1'.repeat(5000));
    analisarDadosPessoais('a.'.repeat(2500));
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  it('texto vazio e só espaços não recusam nem avisam', () => {
    expect(analisarDadosPessoais('')).toEqual({ recusa: null, avisoNomeProvavel: false });
    expect(analisarDadosPessoais('   ')).toEqual({ recusa: null, avisoNomeProvavel: false });
  });
});
