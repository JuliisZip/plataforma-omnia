import { Prisma } from '@prisma/client';
import { db } from '../../shared/database.js';
import { genericas } from '../biblioteca/palavras-genericas.js';
import type { ValoresPublicados } from './regras-disciplina-nivel.js';

// Valores de disciplina e nível JÁ PUBLICADOS (das publicações ativas), com cache de 60 s por processo, e a ponte de normalização com o
// banco. Nada aqui reimplementa a dobra de acentos: toda forma dobrada vem de public.biblioteca_dobrar_pt, pedida em lote.
//
// Os módulos puros (regras-disciplina-nivel.ts e o aviso de nome do filtro) pedem a normalização por uma função SÍNCRONA. comNormalizacao()
// resolve isso em duas passadas: a primeira só ANOTA quais textos precisam de forma dobrada, o banco normaliza os que faltam numa única
// instrução, e a segunda passada roda com as formas reais. As funções são puras e pedem os mesmos textos nas duas passadas.

// Palavras de nível (já dobradas) que não contam como nome próprio no aviso: "o 6º Ano", "Ensino Médio", "Educação Infantil", "Sexto Ano".
export const PALAVRAS_DE_NIVEL: readonly string[] = [
  'ano', 'anos', 'serie', 'series', 'nivel', 'niveis', 'ensino', 'fundamental', 'medio', 'infantil', 'educacao', 'eja',
  'primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'setimo', 'oitavo', 'nono',
];

const TOKEN = /[\p{L}\p{M}\p{N}°]+/gu;
const MAX_VALORES = 500;
const VALIDADE_MS = 60_000;

export interface ValoresDoAssistente extends ValoresPublicados {
  // Palavras (dobradas) das disciplinas e dos níveis publicados, mais as palavras de nível: não contam como nome próprio.
  ignoradas: ReadonlySet<string>;
  // Formas dobradas já conhecidas (valores publicados, seus tokens e as palavras genéricas), para não repetir a ida ao banco.
  normalizadas: ReadonlyMap<string, string>;
}

let guardado: { valores: ValoresDoAssistente; expiraEm: number } | null = null;
export const limparValoresPublicadosParaTeste = (): void => { guardado = null; };

export async function normalizarNoBanco(textos: Iterable<string>): Promise<Map<string, string>> {
  const unicos = [...new Set(textos)];
  const mapa = new Map<string, string>();
  if (!unicos.length) return mapa;
  const linhas = await db.$queryRaw<{ s: string; n: string }[]>`
    SELECT u.s, public.biblioteca_dobrar_pt(u.s) AS n FROM unnest(${unicos}::text[]) AS u(s)`;
  for (const l of linhas) mapa.set(l.s, l.n);
  return mapa;
}

// Roda `fn` com a normalização do banco. `extras` são textos que `fn` pode pedir sem que a primeira passada os alcance (por exemplo,
// quando a função sai cedo ao encontrar o primeiro resultado): são normalizados junto, no mesmo lote.
export async function comNormalizacao<T>(
  fn: (dobrar: (texto: string) => string) => T,
  base: ReadonlyMap<string, string>,
  extras: readonly string[] = [],
): Promise<T> {
  const pedidas = new Set<string>(extras);
  fn((s) => { pedidas.add(s); return s; });
  const mapa = new Map(base);
  const faltam = [...pedidas].filter((s) => !mapa.has(s));
  if (faltam.length) for (const [k, v] of await normalizarNoBanco(faltam)) mapa.set(k, v);
  return fn((s) => mapa.get(s) ?? s);
}

export async function valoresPublicados(ativo: Prisma.Sql, agora: number = Date.now()): Promise<ValoresDoAssistente> {
  if (guardado && guardado.expiraEm > agora) return guardado.valores;
  const linhas = await db.$queryRaw<{ tipo: string; v: string }[]>`
    SELECT 'd' AS tipo, a.v FROM (SELECT DISTINCT p.disciplina AS v FROM biblioteca_publicacoes p WHERE ${ativo} AND p.disciplina <> '' ORDER BY 1 LIMIT ${MAX_VALORES}) a
    UNION ALL
    SELECT 'n', b.v FROM (SELECT DISTINCT p.nivel AS v FROM biblioteca_publicacoes p WHERE ${ativo} AND p.nivel <> '' ORDER BY 1 LIMIT ${MAX_VALORES}) b`;
  const disciplinas = linhas.filter((l) => l.tipo === 'd').map((l) => l.v.normalize('NFC'));
  const niveis = linhas.filter((l) => l.tipo === 'n').map((l) => l.v.normalize('NFC'));
  const palavrasDosValores = [...disciplinas, ...niveis].flatMap((v) => v.match(TOKEN) ?? []);
  const pedidas = [...disciplinas, ...niveis, ...palavrasDosValores, ...genericas, ...PALAVRAS_DE_NIVEL];
  const normalizadas = await normalizarNoBanco(pedidas);
  const ignoradas = new Set<string>(PALAVRAS_DE_NIVEL);
  for (const p of palavrasDosValores) ignoradas.add(normalizadas.get(p) ?? p);
  const valores: ValoresDoAssistente = { disciplinas, niveis, ignoradas, normalizadas };
  guardado = { valores, expiraEm: agora + VALIDADE_MS };
  return valores;
}
