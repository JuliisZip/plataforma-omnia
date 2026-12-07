// Mede a busca da biblioteca chamando a pesquisar() REAL, com os mesmos fixtures do avaliador (avaliar-recuperacao.mjs, que não é alterado).
// Executar no diretório server, com DATABASE_URL de um PostgreSQL descartável local (banco terminado em _test) já migrado:
//   npx tsx scripts/medir-busca.mts [--servidor <diretório server com src/>] [--saida <arquivo.json>] [--manter]
//                                   [--conjunto calibracao|avaliacao] [--limiar <0..1>] [--verificar-replica] [--metodo pesquisar|unidades]
// --metodo unidades mede pesquisarPorUnidades() (assistente, E6) no lugar de pesquisar(); com a lista de sinônimos vazia (nenhuma versão
//   publicada no banco de medição) o resultado tem de ser idêntico ao de pesquisar() nas 90 execuções (45 consultas, acentuadas e sem acento).
// --servidor permite medir outro código (por exemplo, um worktree da main) contra o mesmo banco.
// --conjunto restringe a medição às 15 consultas de calibração ou às 30 de avaliação do fixture (sem o parâmetro, mede os dois).
// --limiar mede com outro limiar de cobertura: pesquisa.ts guarda o limiar numa constante que o harness não altera, então a
//   medição usa uma réplica de pesquisar() (a versão que lê vetor_busca) com o limiar como parâmetro. --verificar-replica compara a
//   réplica, com o limiar 0,5, com a pesquisar() real em todas as consultas e termina com erro se algum resultado divergir.
// Insere os 14 materiais do fixture com UUIDs FIXOS, ordenados como o avaliador desempata (por id de texto), para a medição ser reprodutível.
// Usa session_replication_role=replica só neste banco _test e remove os registros ao final, salvo com --manter.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (nome: string) => {
  const i = process.argv.indexOf(nome);
  return i < 0 ? undefined : process.argv[i + 1];
};
const servidor = (arg('--servidor') ?? fileURLToPath(new URL('..', import.meta.url))).replace(/[\\/]+$/, '');
const saida = arg('--saida');
const manter = process.argv.includes('--manter');
const conjunto = arg('--conjunto');
if (conjunto && !['calibracao', 'avaliacao'].includes(conjunto)) throw Error('--conjunto: calibracao ou avaliacao');
const limiarArg = arg('--limiar');
const limiar = limiarArg === undefined ? undefined : Number(limiarArg);
if (limiar !== undefined && !(limiar > 0 && limiar <= 1)) throw Error('--limiar: número maior que 0 e até 1');
const verificarReplica = process.argv.includes('--verificar-replica');
const metodo = arg('--metodo') ?? 'pesquisar';
if (!['pesquisar', 'unidades'].includes(metodo)) throw Error('--metodo: pesquisar ou unidades');
if (metodo === 'unidades' && (limiar !== undefined || verificarReplica)) throw Error('--metodo unidades não combina com --limiar nem --verificar-replica');
if ((limiar !== undefined || verificarReplica) && arg('--servidor')) throw Error('--limiar e --verificar-replica valem só para o código do próprio repositório');
const url = new URL(process.env.DATABASE_URL ?? 'postgresql://invalido');
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Banco de ensaio obrigatório');
process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'medicao-local-sem-valor-de-seguranca-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

const { Prisma } = createRequire(pathToFileURL(servidor + '/package.json').href)('@prisma/client');
const { pesquisar, consulta, cobertura } = await import(pathToFileURL(servidor + '/src/modules/biblioteca/pesquisa.ts').href);
const { db } = await import(pathToFileURL(servidor + '/src/shared/database.ts').href);
const { pesquisarPorUnidades } = metodo === 'unidades' ? await import(pathToFileURL(servidor + '/src/modules/assistente/pesquisa-unidades.ts').href) : { pesquisarPorUnidades: undefined };
const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;

// Réplica de pesquisar() (versão que lê vetor_busca) com o limiar de cobertura como parâmetro. Só para medir limiares diferentes de 0,5:
// pesquisa.ts guarda o limiar numa constante que este script não altera. --verificar-replica prova que, com 0,5, o resultado é igual ao real.
const genericas = ['atividade', 'atividades', 'material', 'materiais', 'exercício', 'exercícios'];
async function pesquisarComLimiar(texto: string, limiarCob: number) {
  const palavras = texto.normalize('NFC').toLocaleLowerCase('pt-BR').match(/[\p{L}\p{N}]+/gu) ?? [];
  const [g] = await db.$queryRaw`SELECT NOT EXISTS (SELECT 1 FROM unnest(${palavras}::text[]) w
    WHERE public.biblioteca_dobrar_pt(w) <> ALL (ARRAY(SELECT public.biblioteca_dobrar_pt(x) FROM unnest(${genericas}::text[]) x))) AS generica`;
  if (!palavras.length || g.generica === true) return { estado: 'reformular', internos: [], externos: [] };
  const vetor = Prisma.sql`p.vetor_busca`;
  const q = consulta(palavras.join(' '));
  const filtro = Prisma.sql`FROM biblioteca_publicacoes p CROSS JOIN q LEFT JOIN biblioteca_favoritos f
    ON f.publicacao_id=p.id AND f.usuario_id=${PROFESSOR}::uuid
    WHERE ${ativo} AND ${vetor} @@ q.ts AND ${cobertura(vetor)} >= ${limiarCob}`;
  const [resultado] = await db.$queryRaw`
    ${q}, pagina AS (SELECT ${campos}, f.usuario_id IS NOT NULL AS favorito,
      ts_rank_cd(${vetor},q.ts) AS relevancia ${filtro}
      ORDER BY relevancia DESC,p.id LIMIT 20 OFFSET 0)
    SELECT coalesce((SELECT jsonb_agg(to_jsonb(pagina) ORDER BY relevancia DESC,id) FROM pagina),'[]') AS internos,
      EXISTS(SELECT 1 ${filtro}) AS adequado, EXISTS(SELECT FROM q WHERE ts IS NOT NULL) AS informativo`;
  if (!resultado?.informativo) return { estado: 'reformular', internos: [], externos: [] };
  if (resultado.adequado) return { estado: 'interno', internos: resultado.internos, externos: [] };
  const externos = await db.$queryRaw`${q}, fichas AS (
    SELECT item, public.biblioteca_vetor_pt_v2(item->>'titulo',ARRAY(SELECT jsonb_array_elements_text(item->'palavrasChave')),
    item->>'disciplina',item->>'nivel',item->>'descricao','{}') AS v FROM jsonb_array_elements(${JSON.stringify(catalogo)}::jsonb) item)
    SELECT item FROM fichas CROSS JOIN q WHERE v @@ q.ts AND ${cobertura(Prisma.sql`v`)} >= ${limiarCob}
    ORDER BY ts_rank_cd(v,q.ts) DESC,item->>'url' LIMIT 20 OFFSET 0`;
  return { estado: externos.length ? 'externo' : 'vazio', internos: [], externos: externos.map((e: { item: unknown }) => e.item) };
}
const fixtures = new URL('../tests/fixtures/recuperacao-pt.json', pathToFileURL(servidor + '/scripts/x.mts'));
const f = JSON.parse(readFileSync(fixtures, 'utf8')) as { corpus: [string, string, string][]; calibracao: [string, string][]; avaliacao: [string, string][]; relacionados: Record<string, string[]> };
const catalogo = (JSON.parse(readFileSync(new URL('../src/modules/biblioteca/catalogo-externo.json', pathToFileURL(servidor + '/scripts/x.mts')), 'utf8')) as { estado: string; url: string }[]).filter((x) => x.estado === 'disponivel');
const uuid = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const ESCOLA = uuid(1), PROFESSOR = uuid(2), VINCULO = uuid(3);
const ordenados = f.corpus.map(([id]) => id).sort((a, b) => a.localeCompare(b));
const idDe = new Map(ordenados.map((id, i) => [id, uuid(100 + i)]));
const porUuid = new Map(f.corpus.map(([id]) => [idDe.get(id)!, id]));
const porUrl = new Map(catalogo.map((x, i) => [x.url, 'X' + i]));
const demos = new Set(f.corpus.map(([id]) => id));

async function preparar() {
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await limpar(tx);
    await tx.$executeRawUnsafe(`INSERT INTO instituicoes (id, nome) VALUES ($1::uuid, 'Escola de medição')`, ESCOLA);
    await tx.$executeRawUnsafe(`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES ($1::uuid, 'Professor de medição', 'medicao-professor@example.test', 'inutilizavel', 'professor', now())`, PROFESSOR);
    await tx.$executeRawUnsafe(`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES ($1::uuid, $2::uuid, $3::uuid, 'professor', now() - interval '1 day', 'medição')`, VINCULO, ESCOLA, PROFESSOR);
    for (const [id, titulo, descricao] of f.corpus)
      await tx.$executeRawUnsafe(
        `INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
         VALUES ($1::uuid,$2::uuid,gen_random_uuid(),$3::uuid,gen_random_uuid(),1,'Medição','Escola de medição','1','termos',false,$4,$5,'','','{}','{}')`,
        idDe.get(id)!, ESCOLA, VINCULO, titulo, descricao,
      );
  });
}
async function limpar(tx: typeof db) {
  await tx.$executeRawUnsafe('DELETE FROM biblioteca_publicacoes WHERE escola_origem = $1::uuid', ESCOLA);
  await tx.$executeRawUnsafe('DELETE FROM vinculos_institucionais WHERE instituicao_id = $1::uuid', ESCOLA);
  await tx.$executeRawUnsafe('DELETE FROM usuarios WHERE id = $1::uuid', PROFESSOR);
  await tx.$executeRawUnsafe('DELETE FROM instituicoes WHERE id = $1::uuid', ESCOLA);
}

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
const esperadoExterno = (t: string) => (/raz[õã]|proporç|quantidades/i.test(t) ? 'X0' : 'X1');
type Linha = { variante: string; grupo: string; texto: string; alvo: string; estado: string; ms: number; internos: string[]; externos: string[]; rels: string[] };

await preparar();
if (verificarReplica) {
  let divergentes = 0, total = 0;
  for (const lista of ([['calibracao', f.calibracao], ['avaliacao', f.avaliacao]] as const).filter(([g]) => !conjunto || g === conjunto).map(([, l]) => l))
    for (const [original] of lista)
      for (const texto of [original, semAcento(original)]) {
        const a = await pesquisar(texto, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo);
        const b = await pesquisarComLimiar(texto, 0.5);
        const sig = (r: { estado: string; internos: { id: string }[]; externos: { url: string }[] }) => JSON.stringify([r.estado, r.internos.map((x) => x.id), r.externos.map((x) => x.url)]);
        total++;
        if (sig(a) !== sig(b)) { divergentes++; console.log('DIVERGE: ' + texto); }
      }
  console.log(JSON.stringify({ verificarReplica: true, consultas: total, divergentes }));
  if (!manter) await db.$transaction(async (tx: typeof db) => { await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica'); await limpar(tx); });
  await db.$disconnect();
  process.exit(divergentes ? 1 : 0);
}
const linhas: Linha[] = [];
try {
  for (const variante of ['acentuada', 'sem_acento'])
    for (const [grupo, lista] of ([['calibracao', f.calibracao], ['avaliacao', f.avaliacao]] as const).filter(([g]) => !conjunto || g === conjunto))
      for (const [original, alvo] of lista) {
        const texto = variante === 'acentuada' ? original : semAcento(original);
        const t0 = performance.now();
        const r = metodo === 'unidades' ? await pesquisarPorUnidades(texto, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo)
          : limiar === undefined ? await pesquisar(texto, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo) : await pesquisarComLimiar(texto, limiar);
        linhas.push({ variante, grupo, texto, alvo, estado: r.estado, ms: performance.now() - t0,
          internos: r.internos.map((x: { id: string }) => porUuid.get(x.id) ?? '?' + x.id),
          externos: r.externos.map((x: { url: string }) => porUrl.get(x.url) ?? '?' + x.url),
          rels: demos.has(alvo) ? [alvo, ...(f.relacionados[alvo] ?? [])] : [] });
      }
} finally {
  if (!manter) await db.$transaction(async (tx: typeof db) => { await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica'); await limpar(tx); });
}
if (saida) writeFileSync(saida, JSON.stringify(linhas, null, 1));

// Métricas do avaliador (precision@3, recall@3, nDCG@3, MRR@3, hit@3, externo indevido e adequado, cobertura) sobre a pesquisar() real.
function agregar(sel: Linha[], originais: Linha[]) {
  let p = 0, r = 0, dcg = 0, mrr = 0, hit = 0, n = 0, x = 0, indevido = 0, acerto = 0, cob = 0;
  sel.forEach((l, k) => {
    const internos = l.internos.slice(0, 3), refs = l.internos.length ? [] : l.externos.slice(0, 3);
    if (refs.length || internos.length) cob++;
    if (l.alvo === 'externo') { x++; if (refs.includes(esperadoExterno(originais[k]!.texto))) acerto++; }
    if (!l.rels.length) return;
    n++; if (refs.length) indevido++;
    const pos = internos.map((v, i) => (l.rels.includes(v) ? i + 1 : 0)).filter(Boolean);
    p += pos.length / 3; r += pos.length / l.rels.length; hit += Number(pos.length > 0); mrr += pos.length ? 1 / pos[0]! : 0;
    const d = (i: number) => 1 / Math.log2(i + 1);
    dcg += pos.reduce((a, i) => a + d(i), 0) / l.rels.slice(0, 3).reduce((a, _, i) => a + d(i + 1), 0);
  });
  const t = (v: number) => Number(v.toFixed(3));
  return { consultas: sel.length, P3: t(p / n), R3: t(r / n), nDCG3: t(dcg / n), MRR3: t(mrr / n), Hit3: t(hit / n), externoIndevido: t(indevido / n), externoAdequado: t(acerto / x), cobertura: t(cob / sel.length),
    // contagens absolutas: n = consultas com alvo interno; x = consultas com alvo externo
    n, hitsN: hit, externoIndevidoN: indevido, x, externoAdequadoN: acerto, coberturaN: cob };
}
for (const variante of ['acentuada', 'sem_acento'])
  for (const grupo of ['calibracao', 'avaliacao'].filter((g) => !conjunto || g === conjunto)) {
    const sel = linhas.filter((l) => l.variante === variante && l.grupo === grupo);
    const originais = linhas.filter((l) => l.variante === 'acentuada' && l.grupo === grupo);
    console.log(JSON.stringify({ metodo, variante, grupo, limiar: limiar ?? 'constante do codigo', ...agregar(sel, originais) }));
  }
await db.$disconnect();
