// Regras de disciplina e nível do assistente de pesquisa (fase 5, fatia 1, plano seção 4.1). Módulo PURO: não acessa banco, não grava
// nada e não registra em log. Os valores já publicados chegam por PARÂMETRO; a leitura no banco, com cache de 60 s, é da etapa E7.
//
// Normalização: o plano manda comparar com public.biblioteca_dobrar_pt (fonte única). Por isso este módulo NÃO reimplementa a dobra:
// recebe a função `dobrar` por parâmetro. Na E7 o serviço obtém as formas dobradas pelo próprio SQL (uma consulta para as palavras do
// texto e os valores publicados) e entrega uma função de consulta a esse resultado. Nos testes, uma réplica das 24 letras da função.
//
// O que faz:
//  - disciplina: se um valor publicado aparece como palavras inteiras na frase, vira filtro inferido;
//  - nível: o padrão numérico ("6º ano", "6 ano", "6o ano", "sexto ano") vira filtro se EXATAMENTE um nível publicado contiver o mesmo
//    número; com mais de um nível possível (ou nenhum), nenhum filtro é aplicado e o texto não é alterado;
//  - o trecho reconhecido é retirado do texto de busca, para não ser exigido duas vezes na cobertura;
//  - filtro explícito do corpo vence o inferido (não infere aquele campo e não mexe no texto por causa dele);
//  - semFiltrosInferidos desliga a inferência dos campos listados;
//  - se não sobrar tema, `semTema` é true (o estado da resposta é "reformular", com os filtros inferidos visíveis).
import { genericas } from '../biblioteca/palavras-genericas.js';

export type FiltroInferivel = 'disciplina' | 'nivel';

export interface ValoresPublicados {
  disciplinas: readonly string[];
  niveis: readonly string[];
}

export interface OpcoesRegrasDisciplinaNivel {
  // Mesma normalização de public.biblioteca_dobrar_pt (minúsculas e sem acentos). Obrigatória: nada é reimplementado aqui.
  dobrar: (texto: string) => string;
  // Filtros enviados no corpo da requisição (valem sempre; o campo correspondente não é inferido).
  explicitos?: { disciplina?: string | null; nivel?: string | null };
  // Campos cuja inferência o usuário desligou (botão "Remover filtro").
  semFiltrosInferidos?: readonly FiltroInferivel[];
  // Palavras (já dobradas) que não contam como tema. Padrão: PALAVRAS_DE_LIGACAO mais as palavras genéricas da busca (dobradas).
  palavrasSemTema?: ReadonlySet<string>;
}

export interface ResultadoRegrasDisciplinaNivel {
  // O valor devolvido é o valor PUBLICADO, como está no banco (não a forma digitada).
  filtrosInferidos: { disciplina: string | null; nivel: string | null };
  // Texto de busca sem os trechos reconhecidos. Igual ao original (só com espaços normalizados) quando nada foi inferido.
  texto: string;
  semTema: boolean;
}

// Palavras de ligação (já dobradas) que nunca contam como tema. A elas se somam, no padrão, as palavras genéricas da busca, lidas da
// fonte única (biblioteca/palavras-genericas.ts, a mesma lista que pesquisar() usa em soGenericas) e dobradas pela função `dobrar`:
// não há cópia da lista aqui.
export const PALAVRAS_DE_LIGACAO: ReadonlySet<string> = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'ao', 'aos',
  'para', 'pra', 'por', 'pelo', 'pela', 'com', 'sem', 'sobre', 'e', 'ou', 'que', 'se', 'preciso', 'quero', 'queria', 'busco',
]);

const TOKEN = /[\p{L}\p{M}\p{N}°]+/gu;
const NIVEL_NUMERICO = /^(\d{1,2})(?:º|°|o)?$/u;
const ORDINAIS: ReadonlyMap<string, string> = new Map([
  ['primeiro', '1'], ['segundo', '2'], ['terceiro', '3'], ['quarto', '4'], ['quinto', '5'],
  ['sexto', '6'], ['setimo', '7'], ['oitavo', '8'], ['nono', '9'],
]);

interface Token {
  inicio: number;
  fim: number;
  norma: string;
}
interface Trecho {
  valor: string;
  de: number; // índice do primeiro token
  ate: number; // índice do último token (inclusive)
}

function tokenizar(texto: string, dobrar: (t: string) => string): Token[] {
  return [...texto.matchAll(TOKEN)].map((m) => ({ inicio: m.index!, fim: m.index! + m[0].length, norma: dobrar(m[0]) }));
}

function contido(a: Trecho, b: Trecho): boolean {
  return a !== b && b.de <= a.de && a.ate <= b.ate && (b.ate - b.de > a.ate - a.de);
}

function acharDisciplina(tokens: Token[], publicadas: readonly string[], dobrar: (t: string) => string): { valor: string; trechos: Trecho[] } | null {
  const vistas = new Set<string>();
  const achados: Trecho[] = [];
  for (const valor of publicadas) {
    const palavras = tokenizar(valor.normalize('NFC'), dobrar).map((t) => t.norma);
    const chave = palavras.join(' ');
    if (!palavras.length || vistas.has(chave)) continue; // dois valores com a mesma forma dobrada contam como um (vale o primeiro)
    vistas.add(chave);
    for (let i = 0; i + palavras.length <= tokens.length; i++)
      if (palavras.every((p, k) => tokens[i + k]!.norma === p)) achados.push({ valor, de: i, ate: i + palavras.length - 1 });
  }
  const finais = achados.filter((a) => !achados.some((b) => contido(a, b)));
  const valores = new Set(finais.map((a) => a.valor));
  if (valores.size !== 1) return null; // nenhuma ou mais de uma disciplina diferente: não filtra
  return { valor: [...valores][0]!, trechos: finais };
}

function acharNivel(tokens: Token[], publicados: readonly string[], dobrar: (t: string) => string): { valor: string; trechos: Trecho[] } | null {
  const achados: { numero: string; de: number; ate: number }[] = [];
  for (let i = 0; i + 1 < tokens.length; i++) {
    if (tokens[i + 1]!.norma !== 'ano') continue;
    const n = tokens[i]!.norma;
    const numero = NIVEL_NUMERICO.exec(n)?.[1] ?? ORDINAIS.get(n);
    if (numero !== undefined) achados.push({ numero: String(Number(numero)), de: i, ate: i + 1 });
  }
  const numeros = new Set(achados.map((a) => a.numero));
  if (numeros.size !== 1) return null; // nenhum padrão, ou "6º ano e 7º ano": não filtra
  const numero = [...numeros][0]!;
  const candidatos = new Map<string, string>(); // forma dobrada -> valor publicado (vale o primeiro)
  for (const valor of publicados) {
    const dobrado = dobrar(valor.normalize('NFC'));
    const contem = [...dobrado.matchAll(/(?<!\d)\d{1,2}(?!\d)/g)].some((m) => String(Number(m[0])) === numero);
    if (contem && !candidatos.has(dobrado)) candidatos.set(dobrado, valor);
  }
  if (candidatos.size !== 1) return null; // nenhum nível publicado com esse número, ou mais de um: não filtra
  return { valor: [...candidatos.values()][0]!, trechos: achados.map((a) => ({ valor: numero, de: a.de, ate: a.ate })) };
}

// Quando um filtro inferido é retirado do texto ("frações do 6º ano de matemática" -> "frações do de"), sobram preposições e artigos soltos nas
// pontas. Retira só as palavras de LIGAÇÃO (as do conjunto acima, nunca as genéricas da busca) do começo e do fim, repetidamente; as do meio
// ficam, porque podem ligar duas palavras do tema ("ordem de frações"). Só é chamada quando algo foi retirado: um texto sem filtro inferido
// volta como veio (os espaços normalizados), mesmo que comece ou termine em palavra de ligação.
function limparPontas(texto: string, dobrar: (t: string) => string): string {
  let atual = texto;
  for (;;) {
    const tokens = tokenizar(atual, dobrar);
    if (!tokens.length) return '';
    const primeiro = tokens[0]!;
    const ultimo = tokens[tokens.length - 1]!;
    if (PALAVRAS_DE_LIGACAO.has(primeiro.norma)) atual = atual.slice(primeiro.fim);
    else if (PALAVRAS_DE_LIGACAO.has(ultimo.norma)) atual = atual.slice(0, ultimo.inicio);
    else return atual;
    atual = atual.replace(/^[\s,;:.\-\u2013]+|[\s,;:\-\u2013]+$/g, '').trim(); // \u2013: travessão, escrito como escape (guarda de caracteres invisíveis)
  }
}

export function inferirDisciplinaNivel(
  texto: string,
  publicados: ValoresPublicados,
  opcoes: OpcoesRegrasDisciplinaNivel,
): ResultadoRegrasDisciplinaNivel {
  const { dobrar } = opcoes;
  const original = texto.normalize('NFC');
  const tokens = tokenizar(original, dobrar);
  const desligados = new Set(opcoes.semFiltrosInferidos ?? []);
  const explicito = (v: string | null | undefined): boolean => typeof v === 'string' && v.trim() !== '';

  const disciplina =
    desligados.has('disciplina') || explicito(opcoes.explicitos?.disciplina) ? null : acharDisciplina(tokens, publicados.disciplinas, dobrar);
  const nivel = desligados.has('nivel') || explicito(opcoes.explicitos?.nivel) ? null : acharNivel(tokens, publicados.niveis, dobrar);

  const retirados = new Set<number>();
  for (const t of [...(disciplina?.trechos ?? []), ...(nivel?.trechos ?? [])]) for (let i = t.de; i <= t.ate; i++) retirados.add(i);

  let restante = original;
  if (retirados.size) {
    // Retira por trás para frente, para não deslocar as posições ainda não processadas.
    const faixas = [...retirados].sort((a, b) => b - a).map((i) => tokens[i]!);
    for (const t of faixas) restante = restante.slice(0, t.inicio) + ' ' + restante.slice(t.fim);
  }
  restante = restante
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*[,;:])+(?=\s*[,;:])/g, '')
    .replace(/^[\s,;:.\-\u2013]+|[\s,;:\-\u2013]+$/g, '')
    .trim();

  // semTema é decidido sobre o que sobrou ANTES de limpar as pontas (com palavrasSemTema trocado pelo chamador, "de" pode contar como tema).
  const ignoradas = opcoes.palavrasSemTema ?? new Set([...PALAVRAS_DE_LIGACAO, ...genericas.map((g) => dobrar(g))]);
  const semTema = tokenizar(restante, dobrar).every((t) => ignoradas.has(t.norma));
  if (retirados.size) restante = limparPontas(restante, dobrar);

  return { filtrosInferidos: { disciplina: disciplina?.valor ?? null, nivel: nivel?.valor ?? null }, texto: restante, semTema };
}
