// Unidades de cobertura da busca por sinônimos (fase 5, fatia 1, plano seção 4.2). Módulo PURO: recebe as palavras digitadas e os trechos
// delas que o banco reconheceu como termos de um grupo de sinônimos, e decide quais palavras viram unidades de sinônimo, quais termos são
// acrescentados e se o teto cortou algum. Não acessa banco e não normaliza texto: a comparação de termos já foi feita no SQL, com
// public.biblioteca_dobrar_pt.
//
// Regras:
//  - a unidade de cobertura é o TERMO DIGITADO: uma palavra, ou uma frase de até 4 palavras quando ela coincide com um termo composto de um
//    grupo. Um termo e todos os seus sinônimos valem UMA unidade: sinônimo não infla a cobertura nem aumenta o denominador;
//  - da esquerda para a direita, em cada posição vale o trecho MAIS LONGO reconhecido; as palavras de um trecho tomado não participam de
//    outro (um trecho que começa dentro de um já tomado é ignorado);
//  - as palavras que não viram unidade de sinônimo ficam "livres" e seguem o caminho de sempre (um lexema por unidade);
//  - a expansão é de UM nível: só os termos do grupo do trecho reconhecido entram, nunca os de outro grupo;
//  - teto de termos ACRESCENTADOS por consulta (ASSISTENTE_EXPANSAO_MAX_TERMOS): usam-se os primeiros, na ordem em que os trechos
//    aparecem na consulta e, dentro do grupo, na ordem alfabética dos termos; passando do teto, `truncado` é true.

export interface AchadoDeSinonimo {
  inicio: number; // posição (a partir de 1) da primeira palavra do trecho na consulta
  tamanho: number; // palavras do trecho (1 a 4)
  grupo: number;
  gatilho: string; // o termo do grupo que o trecho digitado reconheceu (já normalizado)
  termos: readonly string[]; // todos os termos do grupo, normalizados e em ordem alfabética (inclui o gatilho)
}

export interface UnidadeDeSinonimo {
  inicio: number;
  tamanho: number;
  grupo: number;
  // O gatilho primeiro, depois os termos acrescentados (cortados pelo teto, se for o caso). Cada um vira uma alternativa da unidade.
  alternativas: string[];
  acrescentados: number;
}

export interface UnidadesMontadas {
  palavrasLivres: string[];
  sinonimos: UnidadeDeSinonimo[];
  acrescentados: number;
  truncado: boolean;
}

export function montarUnidades(palavras: readonly string[], achados: readonly AchadoDeSinonimo[], maxAcrescimo: number): UnidadesMontadas {
  const porInicio = new Map<number, AchadoDeSinonimo>();
  for (const a of achados) {
    if (a.inicio < 1 || a.tamanho < 1 || a.inicio + a.tamanho - 1 > palavras.length) continue;
    const atual = porInicio.get(a.inicio);
    if (!atual || a.tamanho > atual.tamanho) porInicio.set(a.inicio, a);
  }
  const tomadas = new Set<number>();
  const sinonimos: UnidadeDeSinonimo[] = [];
  let restante = Math.max(0, maxAcrescimo);
  let acrescentados = 0;
  let truncado = false;
  for (let i = 1; i <= palavras.length; i++) {
    const a = porInicio.get(i);
    if (!a || tomadas.has(i)) continue;
    let livre = true;
    for (let k = 0; k < a.tamanho; k++) if (tomadas.has(i + k)) livre = false;
    if (!livre) continue;
    for (let k = 0; k < a.tamanho; k++) tomadas.add(i + k);
    const outros = a.termos.filter((t) => t !== a.gatilho);
    const levados = outros.slice(0, restante);
    if (levados.length < outros.length) truncado = true;
    restante -= levados.length;
    acrescentados += levados.length;
    sinonimos.push({ inicio: a.inicio, tamanho: a.tamanho, grupo: a.grupo, alternativas: [a.gatilho, ...levados], acrescentados: levados.length });
  }
  return { palavrasLivres: palavras.filter((_, k) => !tomadas.has(k + 1)), sinonimos, acrescentados, truncado };
}

// Linha achatada que o SQL devolve (um par trecho/termo do grupo) agrupada em achados.
export interface LinhaDeAchado {
  inicio: number | null;
  tamanho: number | null;
  grupo: number | null;
  gatilho: string | null;
  termo: string | null;
}

export function agruparAchados(linhas: readonly LinhaDeAchado[]): AchadoDeSinonimo[] {
  const mapa = new Map<string, AchadoDeSinonimo & { termos: string[] }>();
  for (const l of linhas) {
    if (l.inicio === null || l.tamanho === null || l.grupo === null || l.gatilho === null || l.termo === null) continue;
    const chave = `${l.inicio}:${l.tamanho}`;
    let a = mapa.get(chave);
    if (!a) mapa.set(chave, (a = { inicio: l.inicio, tamanho: l.tamanho, grupo: l.grupo, gatilho: l.gatilho, termos: [] }));
    if (!a.termos.includes(l.termo)) a.termos.push(l.termo);
  }
  return [...mapa.values()].map((a) => ({ ...a, termos: [...a.termos].sort() }));
}
