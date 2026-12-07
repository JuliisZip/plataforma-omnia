import { Prisma } from '@prisma/client';
import { db } from '../../shared/database.js';
import catalogo from './catalogo-externo.json' with { type: 'json' };
import { genericas } from './palavras-genericas.js';

// Vetor das publicações: coluna gerada e armazenada (12ª migração), indexada por biblioteca_busca_pt2_gin. O catálogo externo, que não está em tabela, continua usando a função.
const vetor = Prisma.sql`p.vetor_busca`;
export const coberturaMinima = 0.5;
export const consulta = (texto: string) => Prisma.sql`
  WITH termos AS (
    SELECT tsvector_to_array(public.biblioteca_tsvector_pt(${texto})) AS palavras
  ), q AS (
    SELECT palavras, (SELECT string_agg(quote_literal(p), ' | ')::tsquery FROM unnest(palavras) p) AS ts FROM termos
  )`;
export function cobertura(v: Prisma.Sql) {
  return Prisma.sql`(SELECT count(*)::float8 FROM unnest(q.palavras) t WHERE ${v} @@ quote_literal(t)::tsquery) / nullif(cardinality(q.palavras),0)`;
}
// A lista mora em palavras-genericas.ts (sem dependências, para o módulo de disciplina e nível do assistente poder usá-la sem abrir conexão) e é reexportada aqui.
export { genericas };
export async function soGenericas(palavras: string[]) {
  const [r] = await db.$queryRaw<{generica:boolean}[]>`SELECT NOT EXISTS (SELECT 1 FROM unnest(${palavras}::text[]) w
    WHERE public.biblioteca_dobrar_pt(w) <> ALL (ARRAY(SELECT public.biblioteca_dobrar_pt(g) FROM unnest(${genericas}::text[]) g))) AS generica`;
  return r?.generica === true;
}
export async function pesquisar(texto:string, disciplina:string|undefined, nivel:string|undefined,
  pagina:number, favoritos:boolean, usuario:string, escola:string, campos:Prisma.Sql, ativo:Prisma.Sql) {
  const palavras = texto.normalize('NFC').toLocaleLowerCase('pt-BR').match(/[\p{L}\p{N}]+/gu) ?? [];
  // Consulta só com palavras genéricas: a comparação usa biblioteca_dobrar_pt nos dois lados (exercicio = exercício = EXERCÍCIOS).
  if (!palavras.length || await soGenericas(palavras)) {
    return {estado:'reformular', internos:[], externos:[]};
  }
  const q = consulta(palavras.join(' '));
  const filtro = Prisma.sql`FROM biblioteca_publicacoes p CROSS JOIN q LEFT JOIN biblioteca_favoritos f
    ON f.publicacao_id=p.id AND f.usuario_id=${usuario}::uuid
    WHERE ${ativo} AND ${vetor} @@ q.ts AND ${cobertura(vetor)} >= ${coberturaMinima}
    ${disciplina ? Prisma.sql`AND p.disciplina=${disciplina}` : Prisma.empty}
    ${nivel ? Prisma.sql`AND p.nivel=${nivel}` : Prisma.empty}
    ${favoritos ? Prisma.sql`AND f.usuario_id IS NOT NULL` : Prisma.empty}`;
  const [resultado] = await db.$queryRaw<{internos:unknown[]; adequado:boolean; informativo:boolean}[]>`
    ${q}, pagina AS (SELECT ${campos}, f.usuario_id IS NOT NULL AS favorito,
      EXISTS(SELECT FROM vinculos_institucionais v WHERE v.id=p.vinculo_publicador AND v.usuario_id=${usuario}::uuid AND v.instituicao_id::text=${escola}) AS pode_retirar,
      ts_rank_cd(${vetor},q.ts) AS relevancia ${filtro}
      ORDER BY relevancia DESC,p.id LIMIT 20 OFFSET ${(pagina-1)*20})
    SELECT coalesce((SELECT jsonb_agg(to_jsonb(pagina) ORDER BY relevancia DESC,id) FROM pagina),'[]') AS internos,
      EXISTS(SELECT 1 ${filtro}) AS adequado, EXISTS(SELECT FROM q WHERE ts IS NOT NULL) AS informativo`;
  if (!resultado?.informativo) return {estado:'reformular',internos:[],externos:[]};
  if (resultado.adequado || favoritos) return {estado:resultado.adequado?'interno':'vazio',internos:resultado.internos,externos:[]};
  const fontes = catalogo.filter(f => f.estado === 'disponivel');
  const externos = await db.$queryRaw<unknown[]>`${q}, fichas AS (
    SELECT item, public.biblioteca_vetor_pt_v2(item->>'titulo',ARRAY(SELECT jsonb_array_elements_text(item->'palavrasChave')),
    item->>'disciplina',item->>'nivel',item->>'descricao','{}') AS v FROM jsonb_array_elements(${JSON.stringify(fontes)}::jsonb) item
    WHERE (${disciplina||null}::text IS NULL OR public.biblioteca_dobrar_pt(item->>'disciplina')=public.biblioteca_dobrar_pt(${disciplina||null}::text))
    AND (${nivel||null}::text IS NULL OR public.biblioteca_dobrar_pt(item->>'nivel')=public.biblioteca_dobrar_pt(${nivel||null}::text)))
    SELECT item FROM fichas CROSS JOIN q WHERE v @@ q.ts AND ${cobertura(Prisma.sql`v`)} >= ${coberturaMinima}
    ORDER BY ts_rank_cd(v,q.ts) DESC,item->>'url' LIMIT 20 OFFSET ${(pagina-1)*20}`;
  return {estado:externos.length?'externo':'vazio',internos:[],externos:externos.map(e=>(e as {item:unknown}).item)};
}
