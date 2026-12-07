import { Prisma } from '@prisma/client';
import { db } from '../../shared/database.js';
import { configuracaoAssistente } from '../../shared/assistente-config.js';
import catalogo from '../biblioteca/catalogo-externo.json' with { type: 'json' };
import { coberturaMinima, soGenericas } from '../biblioteca/pesquisa.js';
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
// normaliza as janelas de 1 a 4 palavras com biblioteca_dobrar_pt e as procura na versão publicada) e a busca em si.

const ACENTOS = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const SEM_ACENTOS = 'aaaaaeeeeiiiiooooouuuucn';
export const CARACTERES_DA_DOBRA = { de: ACENTOS, para: SEM_ACENTOS } as const;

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

interface LinhaDeResolucao extends LinhaDeAchado {
  versao_id: string;
  numero: number;
}

// Uma instrução: a versão publicada (se houver) e, para cada janela de 1 a 4 palavras digitadas cuja forma dobrada é um termo dela, todos
// os termos do mesmo grupo. A normalização é a do banco (biblioteca_dobrar_pt); as tabelas são lidas pelos índices (versao_id, termo) e
// (versao_id, grupo).
async function resolverSinonimos(palavras: string[]): Promise<{ versaoId: string; numero: number; linhas: LinhaDeAchado[] } | null> {
  const linhas = await db.$queryRaw<
    { versao_id: string; numero: number; inicio: number | null; tamanho: number | null; grupo: number | null; gatilho: string | null; termo: string | null }[]
  >`
    WITH v AS (SELECT id, numero FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'),
    p AS (SELECT w, i::int AS i FROM unnest(${palavras}::text[]) WITH ORDINALITY AS u(w, i)),
    janelas AS (
      SELECT a.i AS inicio, n.l AS tamanho, public.biblioteca_dobrar_pt(string_agg(b.w, ' ' ORDER BY b.i)) AS chave
        FROM p a CROSS JOIN generate_series(1, 4) AS n(l)
        JOIN p b ON b.i >= a.i AND b.i < a.i + n.l
       GROUP BY a.i, n.l HAVING count(*) = n.l
    ), achados AS (
      SELECT j.inicio, j.tamanho, t.grupo, t.termo AS gatilho
        FROM janelas j JOIN v ON true
        JOIN public.assistente_sinonimo_termos t ON t.versao_id = v.id AND t.termo = j.chave
    )
    SELECT v.id AS versao_id, v.numero, a.inicio, a.tamanho, a.grupo, a.gatilho, g.termo
      FROM v LEFT JOIN achados a ON true
      LEFT JOIN public.assistente_sinonimo_termos g ON g.versao_id = v.id AND g.grupo = a.grupo
     ORDER BY a.inicio, a.tamanho DESC, g.termo`;
  const primeira = linhas[0] as LinhaDeResolucao | undefined;
  if (!primeira) return null;
  return { versaoId: primeira.versao_id, numero: primeira.numero, linhas };
}

export interface ResumoDosSinonimos {
  versaoId: string;
  numero: number;
  unidadesDeSinonimo: number;
  acrescentados: number;
  truncado: boolean;
}

export interface OpcoesDaPesquisaPorUnidades {
  // Teto de termos acrescentados por consulta. Padrão: ASSISTENTE_EXPANSAO_MAX_TERMOS.
  expansaoMax?: number;
  // false ignora a versão publicada (equivale a uma lista vazia). Padrão: true.
  sinonimos?: boolean;
  // true acrescenta a coluna `cobertura` (0 a 1) a cada publicação interna devolvida. Só para medição e testes; o padrão não a devolve.
  incluirCobertura?: boolean;
}

export async function pesquisarPorUnidades(
  texto: string, disciplina: string | undefined, nivel: string | undefined, pagina: number, favoritos: boolean,
  usuario: string, escola: string, campos: Prisma.Sql, ativo: Prisma.Sql, opcoes: OpcoesDaPesquisaPorUnidades = {},
) {
  const palavras = texto.normalize('NFC').toLocaleLowerCase('pt-BR').match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!palavras.length || (await soGenericas(palavras))) {
    return { estado: 'reformular', internos: [] as unknown[], externos: [] as unknown[], unidades: 0, sinonimos: null as ResumoDosSinonimos | null };
  }
  const resolucao = opcoes.sinonimos === false ? null : await resolverSinonimos(palavras);
  const montadas = resolucao
    ? montarUnidades(palavras, agruparAchados(resolucao.linhas), opcoes.expansaoMax ?? configuracaoAssistente().expansaoMaxTermos)
    : null;
  const sinonimos: ResumoDosSinonimos | null =
    resolucao && montadas
      ? { versaoId: resolucao.versaoId, numero: resolucao.numero, unidadesDeSinonimo: montadas.sinonimos.length, acrescentados: montadas.acrescentados, truncado: montadas.truncado }
      : null;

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
  if (!resultado?.informativo) return { estado: 'reformular', internos: [] as unknown[], externos: [] as unknown[], unidades: resultado?.unidades ?? 0, sinonimos };
  if (resultado.adequado || favoritos)
    return { estado: resultado.adequado ? 'interno' : 'vazio', internos: resultado.internos, externos: [] as unknown[], unidades: resultado.unidades, sinonimos };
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
  };
}
