// Mede a busca da biblioteca chamando a pesquisar() REAL, com os mesmos fixtures do avaliador (avaliar-recuperacao.mjs, que não é alterado).
// Executar no diretório server, com DATABASE_URL de um PostgreSQL descartável local (banco terminado em _test) já migrado:
//   npx tsx scripts/medir-busca.mts [--servidor <diretório server com src/>] [--saida <arquivo.json>] [--manter]
// --servidor permite medir outro código (por exemplo, um worktree da main) contra o mesmo banco.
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
const url = new URL(process.env.DATABASE_URL ?? 'postgresql://invalido');
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Banco de ensaio obrigatório');
process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'medicao-local-sem-valor-de-seguranca-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

const { Prisma } = createRequire(pathToFileURL(servidor + '/package.json').href)('@prisma/client');
const { pesquisar } = await import(pathToFileURL(servidor + '/src/modules/biblioteca/pesquisa.ts').href);
const { db } = await import(pathToFileURL(servidor + '/src/shared/database.ts').href);
const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;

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
const linhas: Linha[] = [];
try {
  for (const variante of ['acentuada', 'sem_acento'])
    for (const [grupo, lista] of [['calibracao', f.calibracao], ['avaliacao', f.avaliacao]] as const)
      for (const [original, alvo] of lista) {
        const texto = variante === 'acentuada' ? original : semAcento(original);
        const t0 = performance.now();
        const r = await pesquisar(texto, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo);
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
  return { consultas: sel.length, P3: t(p / n), R3: t(r / n), nDCG3: t(dcg / n), MRR3: t(mrr / n), Hit3: t(hit / n), externoIndevido: t(indevido / n), externoAdequado: t(acerto / x), cobertura: t(cob / sel.length) };
}
for (const variante of ['acentuada', 'sem_acento'])
  for (const grupo of ['calibracao', 'avaliacao']) {
    const sel = linhas.filter((l) => l.variante === variante && l.grupo === grupo);
    const originais = linhas.filter((l) => l.variante === 'acentuada' && l.grupo === grupo);
    console.log(JSON.stringify({ variante, grupo, ...agregar(sel, originais) }));
  }
await db.$disconnect();
