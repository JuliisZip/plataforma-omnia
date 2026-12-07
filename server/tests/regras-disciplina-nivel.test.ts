import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inferirDisciplinaNivel, PALAVRAS_DE_LIGACAO, type ValoresPublicados } from '../src/modules/assistente/regras-disciplina-nivel.js';

// Réplica das 24 letras de public.biblioteca_dobrar_pt (12ª migração): NFC, minúsculas e dobra por translate.
const MINUSCULAS = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const SEM_ACENTO = 'aaaaaeeeeiiiiooooouuuucn';
const dobrar = (t: string): string =>
  [...t.normalize('NFC').toLowerCase()].map((c) => { const i = MINUSCULAS.indexOf(c); return i >= 0 ? SEM_ACENTO[i]! : c; }).join('');

// Valores publicados FICTÍCIOS (não vêm de nenhum banco).
const PUBLICADOS: ValoresPublicados = {
  disciplinas: ['Matemática', 'Língua Portuguesa', 'Ciências', 'Ciências Humanas', 'História'],
  niveis: ['6º ano', '7º ano', '8º ano', '1º ano do Ensino Médio', '2º ano do Ensino Médio', 'Educação Infantil'],
};
const rodar = (t: string, o: Partial<Parameters<typeof inferirDisciplinaNivel>[2]> = {}, p: ValoresPublicados = PUBLICADOS) =>
  inferirDisciplinaNivel(t, p, { dobrar, ...o });

describe('regras de disciplina e nível: disciplina', () => {
  it('reconhece o valor publicado como palavra inteira, sem diferenciar acento e caixa, e devolve o valor publicado', () => {
    for (const t of ['frações de matemática', 'frações de MATEMATICA', 'Matemática frações', 'frações matemática.'])
      expect(rodar(t).filtrosInferidos.disciplina, t).toBe('Matemática');
  });

  it('valor de várias palavras: só vale com todas, em sequência', () => {
    expect(rodar('poemas de língua portuguesa').filtrosInferidos.disciplina).toBe('Língua Portuguesa');
    expect(rodar('língua e portuguesa').filtrosInferidos.disciplina).toBeNull();
    expect(rodar('portuguesa língua').filtrosInferidos.disciplina).toBeNull();
  });

  it('palavra inteira: "matemáticas" não casa com "matemática"; uma palavra que contém a disciplina também não', () => {
    expect(rodar('matemáticas aplicadas').filtrosInferidos.disciplina).toBeNull();
    expect(rodar('trigonometria').filtrosInferidos.disciplina).toBeNull();
    expect(rodar('prehistoria').filtrosInferidos.disciplina).toBeNull();
  });

  it('o trecho reconhecido sai do texto de busca', () => {
    const r = rodar('frações de matemática');
    expect(r.texto).toBe('frações');
    expect(r.semTema).toBe(false);
  });

  it('o valor mais longo vence o contido nele ("ciências humanas" > "ciências")', () => {
    const r = rodar('debate de ciências humanas');
    expect(r.filtrosInferidos.disciplina).toBe('Ciências Humanas');
    expect(r.texto).toBe('debate');
    expect(rodar('experimentos de ciências').filtrosInferidos.disciplina).toBe('Ciências');
  });

  it('duas disciplinas diferentes na mesma frase: ambíguo, nenhum filtro e texto intacto', () => {
    const r = rodar('matemática e história do Brasil');
    expect(r.filtrosInferidos.disciplina).toBeNull();
    expect(r.texto).toBe('matemática e história do Brasil');
  });

  it('a mesma disciplina repetida é retirada nas duas ocorrências', () => {
    const r = rodar('matemática jogos de matemática');
    expect(r.filtrosInferidos.disciplina).toBe('Matemática');
    expect(r.texto).toBe('jogos');
  });

  it('valores publicados que só diferem em acento ou caixa contam como um (vale o primeiro)', () => {
    const r = rodar('frações matematica', {}, { disciplinas: ['Matemática', 'matematica', 'MATEMÁTICA'], niveis: [] });
    expect(r.filtrosInferidos.disciplina).toBe('Matemática');
  });

  it('sem valores publicados, nada é inferido (não existe vocabulário fixo)', () => {
    const r = rodar('matemática 6º ano frações', {}, { disciplinas: [], niveis: [] });
    expect(r.filtrosInferidos).toEqual({ disciplina: null, nivel: null });
    expect(r.texto).toBe('matemática 6º ano frações');
  });

  it('um valor publicado vazio ou só com espaços é ignorado', () => {
    expect(rodar('frações', {}, { disciplinas: ['', '   '], niveis: [] }).filtrosInferidos.disciplina).toBeNull();
  });
});

describe('regras de disciplina e nível: nível', () => {
  it.each(['6º ano', '6° ano', '6 ano', '6o ano', '6º Ano', '6º ANO', 'sexto ano', 'Sexto Ano'])('"%s" vira o nível publicado "6º ano"', (n) => {
    const r = rodar(`frações para o ${n}`);
    expect(r.filtrosInferidos.nivel).toBe('6º ano');
    expect(r.texto).toBe('frações');
  });

  it('nível ambíguo não filtra: "1º ano" casa com um só nível, mas número que casa com dois, não', () => {
    const p: ValoresPublicados = { disciplinas: [], niveis: ['1º ano do Ensino Fundamental', '1º ano do Ensino Médio'] };
    const r = rodar('leitura para o 1º ano', {}, p);
    expect(r.filtrosInferidos.nivel).toBeNull();
    expect(r.texto).toBe('leitura para o 1º ano');
  });

  it('só um nível com o número: filtra ("1º ano" casa só com o Ensino Médio da lista de teste)', () => {
    const r = rodar('leitura para o 1º ano');
    expect(r.filtrosInferidos.nivel).toBe('1º ano do Ensino Médio');
    expect(r.texto).toBe('leitura');
  });

  it('número sem nível publicado correspondente não filtra e não altera o texto', () => {
    const r = rodar('frações para o 9º ano');
    expect(r.filtrosInferidos.nivel).toBeNull();
    expect(r.texto).toBe('frações para o 9º ano');
  });

  it('dois níveis diferentes na mesma frase: ambíguo, nenhum filtro', () => {
    const r = rodar('frações 6º ano e 7º ano');
    expect(r.filtrosInferidos.nivel).toBeNull();
    expect(r.texto).toBe('frações 6º ano e 7º ano');
  });

  it('"6 anos" (idade) e "ano 6" não são nível; o número só vale seguido de "ano"', () => {
    expect(rodar('crianças de 6 anos').filtrosInferidos.nivel).toBeNull();
    expect(rodar('ano 6').filtrosInferidos.nivel).toBeNull();
    expect(rodar('ano de 1822').filtrosInferidos.nivel).toBeNull();
    expect(rodar('6 mil ano').filtrosInferidos.nivel).toBeNull();
  });

  it('nível sem número no texto publicado ("Educação Infantil") nunca é inferido', () => {
    expect(rodar('educação infantil brincadeiras').filtrosInferidos.nivel).toBeNull();
  });

  it('o número é comparado como número ("06º ano" = 6; "16º ano" não casa com 6)', () => {
    expect(rodar('frações 06º ano').filtrosInferidos.nivel).toBe('6º ano');
    expect(rodar('frações 16º ano').filtrosInferidos.nivel).toBeNull();
  });

  it('nível publicado com intervalo contém os dois números ("1º ao 3º ano")', () => {
    const p: ValoresPublicados = { disciplinas: [], niveis: ['1º ao 3º ano'] };
    expect(rodar('leitura 3º ano', {}, p).filtrosInferidos.nivel).toBe('1º ao 3º ano');
    expect(rodar('leitura 2º ano', {}, p).filtrosInferidos.nivel).toBeNull();
  });

  it('palavra do prototype antes de "ano" não quebra a leitura de ordinais', () => {
    expect(rodar('constructor ano').filtrosInferidos.nivel).toBeNull();
    expect(rodar('toString ano').filtrosInferidos.nivel).toBeNull();
  });
});

describe('regras de disciplina e nível: precedência, desligamento e tema', () => {
  it('filtro explícito vence o inferido: o campo não é inferido e o texto não muda por causa dele', () => {
    const r = rodar('frações de matemática 6º ano', { explicitos: { disciplina: 'História' } });
    expect(r.filtrosInferidos.disciplina).toBeNull();
    expect(r.filtrosInferidos.nivel).toBe('6º ano');
    expect(r.texto).toBe('frações de matemática');
  });

  it('explícito de nível e de disciplina: nada é inferido', () => {
    const r = rodar('frações de matemática 6º ano', { explicitos: { disciplina: 'Matemática', nivel: '7º ano' } });
    expect(r.filtrosInferidos).toEqual({ disciplina: null, nivel: null });
    expect(r.texto).toBe('frações de matemática 6º ano');
  });

  it('explícito vazio ou só com espaços não conta como explícito', () => {
    expect(rodar('frações matemática', { explicitos: { disciplina: '  ' } }).filtrosInferidos.disciplina).toBe('Matemática');
    expect(rodar('frações matemática', { explicitos: { disciplina: null } }).filtrosInferidos.disciplina).toBe('Matemática');
  });

  it('semFiltrosInferidos desliga só os campos listados e o texto volta com as palavras', () => {
    const t = 'frações de matemática 6º ano';
    expect(rodar(t, { semFiltrosInferidos: ['nivel'] })).toMatchObject({ filtrosInferidos: { disciplina: 'Matemática', nivel: null }, texto: 'frações de 6º ano' });
    expect(rodar(t, { semFiltrosInferidos: ['disciplina'] })).toMatchObject({ filtrosInferidos: { disciplina: null, nivel: '6º ano' }, texto: 'frações de matemática' });
    expect(rodar(t, { semFiltrosInferidos: ['disciplina', 'nivel'] })).toMatchObject({ filtrosInferidos: { disciplina: null, nivel: null }, texto: t });
  });

  it('só disciplina e nível: não sobra tema (reformular), com os filtros inferidos visíveis', () => {
    const r = rodar('matemática 6º ano');
    expect(r.semTema).toBe(true);
    expect(r.texto).toBe('');
    expect(r.filtrosInferidos).toEqual({ disciplina: 'Matemática', nivel: '6º ano' });
  });

  it('palavras de ligação e genéricas não contam como tema', () => {
    expect(rodar('atividades de matemática para o 6º ano').semTema).toBe(true);
    expect(rodar('exercícios de matemática').semTema).toBe(true);
    expect(rodar('frações de matemática').semTema).toBe(false);
  });

  it('palavrasSemTema pode ser substituída pelo chamador', () => {
    expect(rodar('frações matemática', { palavrasSemTema: new Set(['fracoes']) }).semTema).toBe(true);
    expect(rodar('de matemática', { palavrasSemTema: new Set() }).semTema).toBe(false);
  });

  it('texto usado: preposições e artigos soltos nas pontas saem quando um filtro inferido é retirado (5.36)', () => {
    expect(rodar('frações do 6º ano de matemática').texto).toBe('frações');
    expect(rodar('matemática do 6º ano: frações equivalentes').texto).toBe('frações equivalentes');
    expect(rodar('quero frações para o 6º ano').texto).toBe('frações');
    expect(rodar('de frações para o 6º ano de matemática').texto).toBe('frações');
    expect(rodar('frações, do 6º ano, de matemática').texto).toBe('frações');
    expect(rodar('o 6º ano da matemática: as frações').texto).toBe('frações');
  });

  it('texto usado: as palavras de ligação do MEIO ficam (ligam palavras do tema) e as genéricas da busca não são tiradas das pontas (5.36)', () => {
    expect(rodar('ordem de frações do 6º ano').texto).toBe('ordem de frações');
    expect(rodar('atividades de frações do 6º ano').texto).toBe('atividades de frações');
    // Limitação registrada no plano: só as PONTAS são limpas; a palavra de ligação que ficou no meio, ao lado do trecho retirado, permanece.
    expect(rodar('frações do 6º ano sobre medidas').texto).toBe('frações do sobre medidas');
  });

  it('texto usado: sem filtro inferido o texto não é limpo, mesmo começando ou terminando em palavra de ligação (5.36)', () => {
    expect(rodar('de frações para').texto).toBe('de frações para');
    expect(rodar('frações de matemática', { explicitos: { disciplina: 'Matemática' } }).texto).toBe('frações de matemática');
    expect(rodar('frações de matemática', { semFiltrosInferidos: ['disciplina'] }).texto).toBe('frações de matemática');
    expect(rodar('frações para o 9º ano').texto).toBe('frações para o 9º ano'); // nível sem valor publicado: nada inferido
  });

  it('texto usado: se só sobram palavras de ligação, o texto fica vazio e continua sendo "sem tema" (5.36)', () => {
    const r = rodar('de e para o 6º ano de matemática');
    expect(r.texto).toBe('');
    expect(r.semTema).toBe(true);
    expect(r.filtrosInferidos).toEqual({ disciplina: 'Matemática', nivel: '6º ano' });
  });

  it('texto sem nada a inferir volta com os espaços normalizados e a mesma frase', () => {
    const r = rodar('  frações   equivalentes ');
    expect(r).toEqual({ filtrosInferidos: { disciplina: null, nivel: null }, texto: 'frações equivalentes', semTema: false });
  });

  it('pontuação solta que sobra da retirada é limpa nas pontas e no meio', () => {
    expect(rodar('frações, matemática, 6º ano').texto).toBe('frações');
    expect(rodar('matemática, frações').texto).toBe('frações');
  });

  it('texto decomposto (NFD) é tratado como o composto, inclusive o valor de disciplina', () => {
    expect(rodar('frações de matema\u0301tica').filtrosInferidos.disciplina).toBe('Matemática');
  });

  it('as palavras de ligação estão dobradas (sem acento, minúsculas) e as genéricas vêm da fonte única de pesquisa.ts', async () => {
    for (const p of PALAVRAS_DE_LIGACAO) expect(p).toBe(dobrar(p));
    // as genéricas não são copiadas: a lista de palavras-genericas.ts é a mesma que pesquisa.ts reexporta
    const fonte = readFileSync(new URL('../src/modules/biblioteca/pesquisa.ts', import.meta.url), 'utf8');
    expect(fonte).toContain("import { genericas } from './palavras-genericas.js'");
    expect(fonte).toContain('export { genericas }');
    expect(fonte).not.toMatch(/const genericas\s*=/);
    const regras = readFileSync(new URL('../src/modules/assistente/regras-disciplina-nivel.ts', import.meta.url), 'utf8');
    expect(regras).not.toMatch(/'exercicios'|'materiais'/);
  });

  it('entrada vazia não quebra e não tem tema', () => {
    expect(rodar('')).toEqual({ filtrosInferidos: { disciplina: null, nivel: null }, texto: '', semTema: true });
  });
});
