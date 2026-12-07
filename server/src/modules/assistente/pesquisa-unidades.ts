import { Prisma } from '@prisma/client';
import { db } from '../../shared/database.js';
import { configuracaoAssistente } from '../../shared/assistente-config.js';
import catalogo from '../biblioteca/catalogo-externo.json' with { type: 'json' };
import { coberturaMinima, soGenericas } from '../biblioteca/pesquisa.js';
import { genericas } from '../biblioteca/palavras-genericas.js';
import { ACENTOS, CARACTERES_DA_DOBRA, dobrarLexemas, SEM_ACENTOS, tsqueryDoTexto } from './chave-radical.js';
import { carregarTermosDaVersao } from './sinonimos.js';
import { agruparAchados, montarUnidades, type LinhaDeAchado } from './unidades-cobertura.js';

// Busca por UNIDADES DE COBERTURA (fase 5, fatia 1, plano seção 4.2). pesquisar() (biblioteca/pesquisa.ts) NÃO foi alterada: esta é uma
// segunda função, com o mesmo contrato de entrada e de saída, que acrescenta a expansão por sinônimos da versão publicada.
//
//  - A unidade de cobertura é o TERMO DIGITADO. Cada palavra que não pertence a um termo de sinônimo é uma unidade, como em pesquisar()
//    (um lexema por unidade, calculado pela mesma consulta()-equivalente). Um termo de sinônimo reconhecido (uma palavra ou uma frase de
//    até 4 palavras) é UMA unidade com várias alternativas: o próprio termo e os outros do grupo. Sinônimo não infla a cobertura nem
//    aumenta o denominador.
//  - Cobertura de uma publicação = unidades com ao menos uma alternativa presente no vetor / total de unidades; o limiar continua 0,5.
//  - A tsquery de cada alternativa segue o MESMO caminho do vetor guardado (public.biblioteca_tsvector_pt): o texto passa por
//    biblioteca_preparar_pt, depois phraseto_tsquery('pg_catalog.portuguese') e, por fim, a dobra dos acentos dos lexemas com translate
//    sobre o texto da tsquery (as mesmas 24 letras), voltando a tsquery. NÃO se usa phraseto_tsquery direto sobre o termo já dobrado:
//    o stemmer só reconhece -ção, -ções e -ão com o acento.
//  - Sem versão publicada (ou sem nenhum termo reconhecido) o resultado é o de pesquisar(): medido nas 90 execuções do harness.
//  - Um nível, tetos (termos por grupo na carga; termos acrescentados por consulta aqui): ver unidades-cobertura.ts.
//
// As três instruções por consulta são: soGenericas() (a mesma de pesquisar()), a resolução dos termos reconhecidos (uma instrução, que
// calcula a chave de radical das janelas de 1 a 4 palavras e a compara com a dos termos da versão publicada (cache por id)) e a busca em si.

export { CARACTERES_DA_DOBRA };

const vetor = Prisma.sql`p.vetor_busca`;

// CTEs: `alt` (todas as alternativas, cada uma com o tipo e o número da sua unidade) e `q` (total de unidades e a tsquery OU de todas).
// `texto` são as palavras livres (lexemas por unidade, como em consulta()); `unidades`/`termos` são as alternativas dos termos de sinônimo.
export function consultaPorUnidades(texto: string, unidades: number[], termos: string[]): Prisma.Sql {
  return Prisma.sql`
  WITH termos AS (
    SELECT tsvector_to_array(public.biblioteca_tsvector_pt(${texto})) AS palavras
  ), sin AS (
    SELECT u.unidade, x.tq
      FROM unnest(${unidades}::int[], ${termos}::text[]) AS u(unidade, termo)
      CROSS JOIN LATERAL (
        SELECT translate(phraseto_tsquery('pg_catalog.portuguese', public.biblioteca_preparar_pt(u.termo))::text,
                         ${ACENTOS}::text, ${SEM_ACENTOS}::text)::tsquery AS tq) x
     WHERE numnode(x.tq) > 0
  ), alt AS (
    SELECT 'l'::text AS tipo, l.ord::int AS unidade, quote_literal(l.p)::tsquery AS tq
      FROM termos, unnest(termos.palavras) WITH ORDINALITY AS l(p, ord)
    UNION ALL
    SELECT 's'::text, sin.unidade, sin.tq FROM sin
  ), q AS (
    SELECT (SELECT count(*) FROM (SELECT DISTINCT tipo, unidade FROM alt) d)::float8 AS total,
           (SELECT string_agg('(' || tq::text || ')', ' | ') FROM alt)::tsquery AS ts
  )`;
}

// Fração das unidades com ao menos uma alternativa presente no vetor `v`.
export const coberturaPorUnidades = (v: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`(SELECT count(*)::float8 FROM (SELECT DISTINCT a.tipo, a.unidade FROM alt a WHERE ${v} @@ a.tq) s) / nullif(q.total, 0)`;

interface LinhaDeJanela {
  versao_id: string;
  numero: number;
  inicio: number | null;
  tamanho: number | null;
  chave: string | null;
}

// Reconhecimento dos termos digitados, em UMA instrução por busca mais, só na primeira vez de cada versão, uma de carga dos termos:
//  1) o banco devolve a versão publicada (se houver) e a CHAVE DE RADICAL de cada janela de 1 a 4 palavras digitadas (chave-radical.ts);
//  2) os termos da versão, com as mesmas chaves calculadas uma vez por versão, vêm do cache por id (sinonimos.ts: carregarTermosDaVersao);
//  3) as janelas cuja chave é a de um termo reconhecem o grupo dele, e todos os termos do grupo entram (um trecho pode reconhecer termos
//     de mais de um grupo: os termos de todos entram, ver agruparAchados).
// Medido (E6b): calcular a chave dos termos a cada busca custa de 20 a 75 ms com 320 termos e cerca de 870 ms com 20.000 (o máximo do
// arquivo); com o cache a busca só calcula as chaves das poucas janelas digitadas.
async function resolverSinonimos(palavras: string[]): Promise<{ versaoId: string; numero: number; linhas: LinhaDeAchado[] } | null> {
  const janelas = await db.$queryRaw<LinhaDeJanela[]>`
    WITH v AS (SELECT id, numero FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'),
    p AS (SELECT w, i::int AS i FROM unnest(${palavras}::text[]) WITH ORDINALITY AS u(w, i)),
    janelas AS (
      SELECT a.i AS inicio, n.l AS tamanho, string_agg(b.w, ' ' ORDER BY b.i) AS texto
        FROM p a CROSS JOIN generate_series(1, 4) AS n(l)
        JOIN p b ON b.i >= a.i AND b.i < a.i + n.l
       GROUP BY a.i, n.l HAVING count(*) = n.l
    ), chaves AS (
      SELECT j.inicio, j.tamanho, ${dobrarLexemas(Prisma.sql`x.tq`)} AS chave
        FROM janelas j CROSS JOIN LATERAL (SELECT ${tsqueryDoTexto(Prisma.sql`j.texto`)} AS tq) x
       WHERE numnode(x.tq) > 0
    )
    SELECT v.id AS versao_id, v.numero, c.inicio, c.tamanho, c.chave FROM v LEFT JOIN chaves c ON true ORDER BY c.inicio, c.tamanho DESC`;
  const primeira = janelas[0];
  if (!primeira) return null;
  const versao = await carregarTermosDaVersao(primeira.versao_id, primeira.numero);
  const linhas: LinhaDeAchado[] = [];
  for (const j of janelas) {
    if (j.chave === null || j.inicio === null || j.tamanho === null) continue;
    for (const gatilho of versao.porChave.get(j.chave) ?? [])
      for (const termo of versao.termosDoGrupo.get(gatilho.grupo) ?? [])
        linhas.push({ inicio: j.inicio, tamanho: j.tamanho, grupo: gatilho.grupo, gatilho: gatilho.termo, termo });
  }
  return { versaoId: versao.versaoId, numero: versao.numero, linhas };
}

export interface ResumoDosSinonimos {
  versaoId: string;
  numero: number;
  unidadesDeSinonimo: number;
  acrescentados: number;
  truncado: boolean;
}

// O que a busca entendeu da consulta, para a resposta do assistente (termos não encontrados) e nada mais.
export interface DetalhesDaBusca {
  palavras: string[]; // as palavras digitadas, em minúsculas
  unidadesDeSinonimo: { inicio: number; tamanho: number; alternativas: string[] }[]; // inicio a partir de 1
}

export interface OpcoesDaPesquisaPorUnidades {
  // Teto de termos acrescentados por consulta. Padrão: ASSISTENTE_EXPANSAO_MAX_TERMOS.
  expansaoMax?: number;
  // false ignora a versão publicada (equivale a uma lista vazia). Padrão: true.
  sinonimos?: boolean;
  // true devolve só o resultado INTERNO (estado `interno` ou `vazio`), sem consultar o catálogo externo. Usado pelo contorno do filtro inferido.
  semExterno?: boolean;
  // true acrescenta a coluna `cobertura` (0 a 1) a cada publicação interna devolvida. Só para medição e testes; o padrão não a devolve.
  incluirCobertura?: boolean;
}

export async function pesquisarPorUnidades(
  texto: string, disciplina: string | undefined, nivel: string | undefined, pagina: number, favoritos: boolean,
  usuario: string, escola: string, campos: Prisma.Sql, ativo: Prisma.Sql, opcoes: OpcoesDaPesquisaPorUnidades = {},
) {
  const palavras = texto.normalize('NFC').toLocaleLowerCase('pt-BR').match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!palavras.length || (await soGenericas(palavras))) {
    return { estado: 'reformular', internos: [] as unknown[], externos: [] as unknown[], unidades: 0, sinonimos: null as ResumoDosSinonimos | null, detalhes: { palavras, unidadesDeSinonimo: [] } as DetalhesDaBusca };
  }
  const resolucao = opcoes.sinonimos === false ? null : await resolverSinonimos(palavras);
  const montadas = resolucao
    ? montarUnidades(palavras, agruparAchados(resolucao.linhas), opcoes.expansaoMax ?? configuracaoAssistente().expansaoMaxTermos)
    : null;
  const sinonimos: ResumoDosSinonimos | null =
    resolucao && montadas
      ? { versaoId: resolucao.versaoId, numero: resolucao.numero, unidadesDeSinonimo: montadas.sinonimos.length, acrescentados: montadas.acrescentados, truncado: montadas.truncado }
      : null;

  const detalhes: DetalhesDaBusca = {
    palavras,
    unidadesDeSinonimo: (montadas?.sinonimos ?? []).map((u) => ({ inicio: u.inicio, tamanho: u.tamanho, alternativas: u.alternativas })),
  };
  const unidades: number[] = [];
  const termos: string[] = [];
  montadas?.sinonimos.forEach((s, i) => s.alternativas.forEach((t) => { unidades.push(i + 1); termos.push(t); }));
  const q = consultaPorUnidades((montadas ? montadas.palavrasLivres : palavras).join(' '), unidades, termos);

  const filtro = Prisma.sql`FROM biblioteca_publicacoes p CROSS JOIN q LEFT JOIN biblioteca_favoritos f
    ON f.publicacao_id=p.id AND f.usuario_id=${usuario}::uuid
    WHERE ${ativo} AND ${vetor} @@ q.ts AND ${coberturaPorUnidades(vetor)} >= ${coberturaMinima}
    ${disciplina ? Prisma.sql`AND p.disciplina=${disciplina}` : Prisma.empty}
    ${nivel ? Prisma.sql`AND p.nivel=${nivel}` : Prisma.empty}
    ${favoritos ? Prisma.sql`AND f.usuario_id IS NOT NULL` : Prisma.empty}`;
  const extra = opcoes.incluirCobertura ? Prisma.sql`, ${coberturaPorUnidades(vetor)} AS cobertura` : Prisma.empty;
  const [resultado] = await db.$queryRaw<{ internos: unknown[]; adequado: boolean; informativo: boolean; unidades: number }[]>`
    ${q}, pagina AS (SELECT ${campos}, f.usuario_id IS NOT NULL AS favorito,
      EXISTS(SELECT FROM vinculos_institucionais v WHERE v.id=p.vinculo_publicador AND v.usuario_id=${usuario}::uuid AND v.instituicao_id::text=${escola}) AS pode_retirar,
      ts_rank_cd(${vetor},q.ts) AS relevancia ${extra} ${filtro}
      ORDER BY relevancia DESC,p.id LIMIT 20 OFFSET ${(pagina - 1) * 20})
    SELECT coalesce((SELECT jsonb_agg(to_jsonb(pagina) ORDER BY relevancia DESC,id) FROM pagina),'[]') AS internos,
      EXISTS(SELECT 1 ${filtro}) AS adequado, EXISTS(SELECT FROM q WHERE ts IS NOT NULL) AS informativo,
      (SELECT total::int FROM q) AS unidades`;
  if (!resultado?.informativo) return { estado: 'reformular', internos: [] as unknown[], externos: [] as unknown[], unidades: resultado?.unidades ?? 0, sinonimos, detalhes };
  if (resultado.adequado || favoritos || opcoes.semExterno)
    return { estado: resultado.adequado ? 'interno' : 'vazio', internos: resultado.internos, externos: [] as unknown[], unidades: resultado.unidades, sinonimos, detalhes };
  const fontes = catalogo.filter((f) => f.estado === 'disponivel');
  const externos = await db.$queryRaw<unknown[]>`${q}, fichas AS (
    SELECT item, public.biblioteca_vetor_pt_v2(item->>'titulo',ARRAY(SELECT jsonb_array_elements_text(item->'palavrasChave')),
    item->>'disciplina',item->>'nivel',item->>'descricao','{}') AS v FROM jsonb_array_elements(${JSON.stringify(fontes)}::jsonb) item
    WHERE (${disciplina || null}::text IS NULL OR public.biblioteca_dobrar_pt(item->>'disciplina')=public.biblioteca_dobrar_pt(${disciplina || null}::text))
    AND (${nivel || null}::text IS NULL OR public.biblioteca_dobrar_pt(item->>'nivel')=public.biblioteca_dobrar_pt(${nivel || null}::text)))
    SELECT item FROM fichas CROSS JOIN q WHERE v @@ q.ts AND ${coberturaPorUnidades(Prisma.sql`v`)} >= ${coberturaMinima}
    ORDER BY ts_rank_cd(v,q.ts) DESC,item->>'url' LIMIT 20 OFFSET ${(pagina - 1) * 20}`;
  return {
    estado: externos.length ? 'externo' : 'vazio',
    internos: [] as unknown[],
    externos: externos.map((e) => (e as { item: unknown }).item),
    unidades: resultado.unidades,
    sinonimos,
    detalhes,
  };
}

// Termos da consulta que NENHUMA publicação ativa contém (no máximo `limite`, na ordem em que foram digitados). Cada palavra livre é um
// item (os lexemas dela, como em pesquisar()); cada unidade de sinônimo é um item com todas as alternativas: só conta como não encontrada
// se nenhuma alternativa aparece em publicação ativa. Palavras sem lexema (de ligação) e as genéricas não entram. O rótulo é o que o
// próprio usuário digitou (palavras em minúsculas); nenhum termo de sinônimo é devolvido.
export async function termosNaoEncontrados(detalhes: DetalhesDaBusca, ativo: Prisma.Sql, limite = 12): Promise<string[]> {
  const tomadas = new Set<number>();
  for (const u of detalhes.unidadesDeSinonimo) for (let k = 0; k < u.tamanho; k++) tomadas.add(u.inicio + k);
  const itens: { posicao: number; rotulo: string; tipo: 'l' | 's'; valores: string[] }[] = [];
  detalhes.palavras.forEach((p, i) => { if (!tomadas.has(i + 1)) itens.push({ posicao: i + 1, rotulo: p, tipo: 'l', valores: [p] }); });
  for (const u of detalhes.unidadesDeSinonimo)
    itens.push({ posicao: u.inicio, rotulo: detalhes.palavras.slice(u.inicio - 1, u.inicio - 1 + u.tamanho).join(' '), tipo: 's', valores: u.alternativas });
  itens.sort((a, b) => a.posicao - b.posicao);
  const indice: number[] = [], tipo: string[] = [], valor: string[] = [];
  itens.forEach((it, i) => it.valores.forEach((v) => { indice.push(i); tipo.push(it.tipo); valor.push(v); }));
  if (!indice.length) return [];
  const linhas = await db.$queryRaw<{ i: number }[]>`
    WITH alt AS (
      SELECT u.i,
             CASE WHEN u.tipo = 'l' THEN (SELECT string_agg(quote_literal(l), ' | ') FROM unnest(tsvector_to_array(public.biblioteca_tsvector_pt(u.valor))) l)::tsquery
                  ELSE (${dobrarLexemas(tsqueryDoTexto(Prisma.sql`u.valor`))})::tsquery END AS tq
        FROM unnest(${indice}::int[], ${tipo}::text[], ${valor}::text[]) AS u(i, tipo, valor)
       WHERE NOT (u.tipo = 'l' AND public.biblioteca_dobrar_pt(u.valor) = ANY(ARRAY(SELECT public.biblioteca_dobrar_pt(g) FROM unnest(${genericas as string[]}::text[]) g)))
    ), alt2 AS (SELECT i, tq FROM alt WHERE tq IS NOT NULL AND numnode(tq) > 0)
    SELECT it.i FROM (SELECT DISTINCT i FROM alt2) it
     WHERE NOT EXISTS (SELECT 1 FROM alt2 a WHERE a.i = it.i
                         AND EXISTS (SELECT 1 FROM biblioteca_publicacoes p WHERE ${ativo} AND p.vetor_busca @@ a.tq))
     ORDER BY it.i`;
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const l of linhas) {
    const rotulo = itens[l.i]!.rotulo;
    if (!vistos.has(rotulo)) { vistos.add(rotulo); saida.push(rotulo); }
    if (saida.length >= limite) break;
  }
  return saida;
}

