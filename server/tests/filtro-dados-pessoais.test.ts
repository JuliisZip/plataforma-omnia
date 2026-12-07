import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analisarDadosPessoais, avisoNomeProvavel } from '../src/modules/assistente/filtro-dados-pessoais.js';
import {
  cpfValido, PADRAO_CPF_IRREGULAR, PADRAO_CPF_PONTUADO, PADRAO_EMAIL, PADRAO_MAIS55_CORRIDO, PADRAO_TELEFONE, PADRAO_UUID, temTelefone,
  type CategoriaDadoPessoal,
} from '../src/modules/assistente/padroes-dados-pessoais.js';
import { normalizarParaDeteccao } from '../src/modules/assistente/normalizacao-deteccao.js';

interface CasoRecusa {
  categoria: CategoriaDadoPessoal;
  origem: 'professor' | 'aluno' | 'neutra';
  texto: string;
  trecho: string;
}
const fx = JSON.parse(readFileSync(new URL('./fixtures/dados-pessoais-sinteticos.json', import.meta.url), 'utf8')) as {
  recusa: CasoRecusa[];
  legitimas: string[];
  legitimasAmbiguasAntigas: { texto: string; motivo: string }[];
  legitimasNovas: string[];
  legitimasAmbiguas: { texto: string; motivo: string }[];
  naoDetectadosConhecidos: { texto: string; motivo: string }[];
  lacunas: { grupo: 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'; categoria: CategoriaDadoPessoal; texto: string; nota: string }[];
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
  it('nenhuma das consultas legítimas é recusada (conjunto original, os 4 antigos falsos positivos e as novas)', () => {
    expect(fx.legitimas.length).toBeGreaterThanOrEqual(40);
    expect(fx.legitimasNovas.length).toBeGreaterThanOrEqual(15);
    expect(fx.legitimasAmbiguasAntigas).toHaveLength(4);
    const todas = [...fx.legitimas, ...fx.legitimasAmbiguasAntigas.map((c) => c.texto), ...fx.legitimasNovas];
    const recusadas = todas.filter((t) => analisarDadosPessoais(t).recusa !== null);
    expect(recusadas).toEqual([]);
  });

  it('os 4 falsos positivos conhecidos da versão anterior passam a ser aceitos (exceção de intervalo de anos)', () => {
    for (const c of fx.legitimasAmbiguasAntigas) expect(analisarDadosPessoais(c.texto).recusa, c.texto).toBeNull();
    expect(fx.legitimasAmbiguas).toEqual([]);
  });

  it('risco residual declarado: telefone fixo com forma de intervalo de anos, e DDD fora de [1-9][1-9], NÃO são detectados', () => {
    for (const c of fx.naoDetectadosConhecidos) expect(analisarDadosPessoais(c.texto).recusa, c.texto).toBeNull();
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
    expect(analisarDadosPessoais('atividades para o Joa\u0303o').avisoNomeProvavel).toBe(true);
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

describe('filtro de dados pessoais: endurecimento (lacunas a\u2013e)', () => {
  const nomes = { a: 'normalização Unicode', b: 'DDD [1-9][1-9]', c: 'nono dígito separado', d: '+55 com dígitos corridos', e: 'CPF com separadores irregulares', f: 'DDD entre parênteses e número corrido', g: '+55 com DDD separado e número corrido ou com espaços' } as const;
  for (const grupo of ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const) {
    const casos = fx.lacunas.filter((c) => c.grupo === grupo);
    it(`(${grupo}) ${nomes[grupo]}: todos os ${casos.length} casos são recusados com a categoria certa`, () => {
      expect(casos.length).toBeGreaterThanOrEqual(4);
      const erros = casos.filter((c) => analisarDadosPessoais(c.texto).recusa?.categoria !== c.categoria).map((c) => `${c.nota}: ${JSON.stringify(c.texto)}`);
      expect(erros).toEqual([]);
    });
  }

  it('o grupo (a) cobre NBSP, largura total e largura zero', () => {
    const notas = fx.lacunas.filter((c) => c.grupo === 'a').map((c) => c.nota).join('|');
    expect(notas).toMatch(/U\+00A0/);
    expect(notas).toMatch(/largura total/);
    expect(notas).toMatch(/largura zero|U\+200C|U\+2060|U\+FEFF/);
  });

  it('a recusa não devolve o texto nem o trecho (continua só a categoria)', () => {
    for (const c of fx.lacunas) {
      const r = analisarDadosPessoais(c.texto);
      expect(JSON.stringify(r)).not.toContain(c.texto);
      expect(Object.keys(r).sort()).toEqual(['avisoNomeProvavel', 'recusa']);
    }
  });

  it('o texto de entrada não é alterado pelo filtro (a normalização vale só para a detecção)', () => {
    const entrada = 'ligar (11)\u00A09\u200B1234\u20115678 \uFF11';
    const copia = String(entrada);
    analisarDadosPessoais(entrada);
    expect(entrada).toBe(copia);
  });

  it('contra-exemplos de telefone aceitos: anos, intervalos, números soltos e +55 com quantidade errada de dígitos', () => {
    for (const t of [
      '2026-2027', 'plano 2026-2027', '12 2023-2024', 'lista 11 2023 2024', '12-2023-2024', '55 12 2023-2024', '12 1000-2099', '12 2020-2020',
      '+55 123456789', '+55 123456789012', '+5511 9123', '55 11 2023-2024', '1234-5678', '91234-5678', '11912345678',
    ])
      expect(analisarDadosPessoais(t).recusa?.categoria === 'telefone', t).toBe(false);
  });

  it('exceção de intervalo de anos: só vale sem parênteses, sem +55 e com os dois grupos entre 1000 e 2099 em ordem', () => {
    for (const t of ['(12) 2023-2024', '+55 12 2023-2024', '+55 (12) 2023-2024', '12 2023-2022', '12 2100-2200', '12 0999-1500', '12 1999-2100', '11 9 2023 2024'])
      expect(analisarDadosPessoais(t).recusa?.categoria, t).toBe('telefone');
    for (const t of ['12 2023-2024', '12 2023 2024', '12-2023-2024', '31 1000-1000', '31 2099-2099', '99 1500-1600'])
      expect(analisarDadosPessoais(t).recusa, t).toBeNull();
  });

  it('CPF com separadores irregulares só é recusado se os dígitos verificadores forem válidos', () => {
    for (const t of ['CPF 529 982 247 26', 'CPF 529.982.247 26', 'CPF 123 456 789 00', 'CPF 111 111 111 11', 'CPF 000 000 000 00'])
      expect(analisarDadosPessoais(t).recusa?.categoria === 'cpf', t).toBe(false);
    for (const t of ['CPF 123 456 789 09', 'CPF 390.533 447-05', 'CPF 000 000 001 91'])
      expect(analisarDadosPessoais(t).recusa?.categoria, t).toBe('cpf');
  });

  it('o CPF no formato 000.000.000-00 continua recusado diretamente, mesmo com dígitos errados', () => {
    for (const t of ['123.456.789-00', '000.000.000-00', '111.111.111-11']) expect(analisarDadosPessoais(t).recusa?.categoria, t).toBe('cpf');
  });

  it('CPF dentro de um número maior não é lido como CPF (os dígitos colados a outros dígitos ficam de fora)', () => {
    for (const t of ['5299822472599', '052998224725', '15299822472500']) expect(analisarDadosPessoais(t).recusa?.categoria === 'cpf', t).toBe(false);
  });

  it('DDD [1-9][1-9]: DDDs com zero não contam, com e sem parênteses', () => {
    for (const t of ['ligar (00) 91234-5678', 'ligar (10) 91234-5678', 'ligar 01 91234-5678', 'ligar 90 91234-5678'])
      expect(analisarDadosPessoais(t).recusa, t).toBeNull();
  });
});

describe('filtro de dados pessoais: reforço 5.31 (parênteses com número corrido; +55 com DDD separado)', () => {
  it('(a) DDD entre parênteses e número corrido de 8 ou 9 dígitos, com ou sem espaço depois do parêntese', () => {
    for (const t of ['(11) 912345678', '(11)912345678', '(11) 12345678', '(11)12345678', '(21)   987654321', 'tel:(11)912345678', 'ligue para (85)33334444 agora'])
      expect(analisarDadosPessoais(t).recusa?.categoria, t).toBe('telefone');
  });

  it('(b) +55 com DDD separado e número corrido ou com espaços', () => {
    for (const t of ['+55 11 912345678', '+55 11 12345678', '+55 11 9 1234 5678', '+55 (11) 912345678', '+5511 912345678', '+55-11-912345678'])
      expect(analisarDadosPessoais(t).recusa?.categoria, t).toBe('telefone');
  });

  it('contra-exemplos: quantidade errada de dígitos, DDD inválido, parêntese sem dois dígitos, anos e números soltos passam', () => {
    for (const t of [
      '(11) 1234567', '(12) 1234567 itens', '(11) 1234567890', '(11) 123456789012', '(3) 12345678', '(123) 12345678', '(A) 912345678',
      '+55 123456789', '+55 12 1234567', '+55 11 9123456789', '(2023) 2024', 'ano (2023) 2024 letivo', '(XV) 1500 1600',
      '11912345678', '912345678', '12345678', 'protocolo 2026 12345678', '(10) 912345678', '(00) 12345678', '(01) 912345678',
    ])
      expect(analisarDadosPessoais(t).recusa?.categoria === 'telefone', t).toBe(false);
  });

  it('a exceção de intervalo de anos não vale com parênteses nem +55, mesmo no formato novo', () => {
    for (const t of ['(12) 2023-2024', '(12)2023 2024', '+55 12 2023-2024', '+55 12 20232024']) expect(analisarDadosPessoais(t).recusa?.categoria, t).toBe('telefone');
    for (const t of ['12 2023-2024', '12 2023 2024']) expect(analisarDadosPessoais(t).recusa, t).toBeNull();
  });
});

describe('normalizarParaDeteccao', () => {
  it('NFKC: dígitos, parênteses, arroba e ponto de largura total viram os comuns', () => {
    expect(normalizarParaDeteccao('\uFF08\uFF11\uFF11\uFF09\uFF19 \uFF20\uFF0E')).toBe('(11)9 @.');
  });
  it('remove largura zero (U+200B\u2013U+200D, U+2060, U+FEFF) e o hífen suave (U+00AD)', () => {
    expect(normalizarParaDeteccao('1\u200B2\u200C3\u200D4\u20605\uFEFF6\u00AD7')).toBe('1234567');
  });
  it('espaços Unicode (U+00A0, U+2007, U+202F, U+3000, U+2003) viram espaço comum', () => {
    expect(normalizarParaDeteccao('a\u00A0b\u2007c\u202Fd\u3000e\u2003f')).toBe('a b c d e f');
  });
  it('hífens e travessões (U+2010\u2013U+2015, U+2212) viram "-"', () => {
    expect(normalizarParaDeteccao('1\u20102\u20113\u20124\u20135\u20146\u20157\u22128')).toBe('1-2-3-4-5-6-7-8');
  });
  it('texto comum não muda, e a função é idempotente', () => {
    const t = 'frações equivalentes, 6º ano - 2026-2027';
    expect(normalizarParaDeteccao(t)).toBe(t.normalize('NFKC'));
    const x = normalizarParaDeteccao('(11)\u00A09\u200B1234\u20115678');
    expect(normalizarParaDeteccao(x)).toBe(x);
  });
});

describe('filtro de dados pessoais: desempenho com entradas adversariais de 200 caracteres', () => {
  const entradas: Record<string, string> = {
    'a. repetido': 'a.'.repeat(100),
    '1 repetido': '1 '.repeat(100),
    '1- repetido': '1-'.repeat(100),
    'espaços e hífens alternados': ' -'.repeat(100),
    'dígitos e espaços alternados': '1 2 '.repeat(50),
    'só dígitos': '1'.repeat(200),
    '(11) repetido': '(11) '.repeat(40),
    'arroba no fim': 'a.'.repeat(99) + '@a',
    'arroba no meio': 'a.'.repeat(50) + '@' + 'a.'.repeat(49),
    '+55 repetido': '+55 '.repeat(50),
    '99 9 repetido': '99 9 '.repeat(40),
    'dígitos com largura zero': '1\u200B'.repeat(100),
    'a-b repetido': '1a-'.repeat(66) + '1a',
  };
  const padroes: [string, (t: string) => unknown][] = [
    ['e-mail', (t) => PADRAO_EMAIL.test(t)],
    ['UUID', (t) => PADRAO_UUID.test(t)],
    ['CPF pontuado', (t) => PADRAO_CPF_PONTUADO.test(t)],
    ['CPF irregular', (t) => [...t.matchAll(PADRAO_CPF_IRREGULAR)].length],
    ['+55 corrido', (t) => PADRAO_MAIS55_CORRIDO.test(t)],
    ['telefone', (t) => temTelefone(t)],
    ['normalização', (t) => normalizarParaDeteccao(t)],
    ['filtro completo', (t) => analisarDadosPessoais(t)],
  ];

  it('cada padrão, em cada entrada de 200 caracteres, termina em poucos milissegundos', () => {
    let maximo = 0;
    let onde = '';
    for (const [nomePadrao, f] of padroes)
      for (const [nomeEntrada, entrada] of Object.entries(entradas)) {
        expect(entrada.length).toBeLessThanOrEqual(205);
        const t0 = performance.now();
        for (let i = 0; i < 20; i++) f(entrada);
        const ms = (performance.now() - t0) / 20;
        if (ms > maximo) { maximo = ms; onde = `${nomePadrao} / ${nomeEntrada}`; }
        expect(ms, `${nomePadrao} / ${nomeEntrada}`).toBeLessThan(25);
      }
    // O tempo máximo medido é anotado para o relatório (não é um critério por si só).
    console.info(`MAXIMO_ADVERSARIAL_MS=${maximo.toFixed(3)} em ${onde}`);
  });
});

describe('aviso de nome próprio: comparação pela forma dobrada (E7a)', () => {
  // Réplica mínima da dobra do banco só para o teste: minúsculas e sem acento.
  const dobrar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const ignoradas = new Set(['matematica', 'lingua', 'portuguesa']);
  it('sem a função de dobra, "Matematica" (sem acento) não bate com a ignorada "matematica" só em minúsculas acentuadas; com ela, bate', () => {
    const acentuadas = new Set(['matemática']);
    expect(avisoNomeProvavel('atividade de Matematica', acentuadas)).toBe(true);
    expect(avisoNomeProvavel('atividade de Matematica', ignoradas, dobrar)).toBe(false);
    expect(avisoNomeProvavel('atividade de Matemática', ignoradas, dobrar)).toBe(false);
    expect(avisoNomeProvavel('poemas de Língua Portuguesa', ignoradas, dobrar)).toBe(false);
  });
  it('um nome continua avisando, e analisarDadosPessoais repassa a função de dobra', () => {
    expect(avisoNomeProvavel('atividade para o Pedro', ignoradas, dobrar)).toBe(true);
    expect(analisarDadosPessoais('atividade de Matematica', { palavrasIgnoradas: ignoradas, dobrar }).avisoNomeProvavel).toBe(false);
    expect(analisarDadosPessoais('atividade de Matemática', { palavrasIgnoradas: ignoradas }).avisoNomeProvavel).toBe(true); // sem a dobra, a forma acentuada não bate
  });
});
