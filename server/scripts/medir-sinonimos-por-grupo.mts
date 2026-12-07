// Efeito de CADA grupo de sinônimos no corpus sintético (etapa 5.35, item h). Executar no diretório server, com DATABASE_URL de um PostgreSQL descartável
// local (banco terminado em _test) já migrado e SEM versão de sinônimos publicada de outra origem:
//   npx tsx scripts/medir-sinonimos-por-grupo.mts [--saida <arquivo.txt>] [--json <arquivo.json>]
//
// Corpus: os 14 materiais do fixture do avaliador (tests/fixtures/recuperacao-pt.json). Lista SINTÉTICA de 6 grupos (nenhum conteúdo real), a mesma
// da demonstração de medir-unidades.mts. Para cada grupo, publica-se uma versão com SÓ aquele grupo e roda-se cada consulta em três configurações:
//   L  = literal (sinonimos:false): um lexema por unidade, como pesquisar(), SEM lista;
//   U0 = unidades com a lista do grupo, mas SEM acrescentar sinônimos (teto 0): só o TERMO COMPOSTO reagrupa palavras em uma unidade e muda o denominador;
//   E  = expandida (teto padrão), com a lista do grupo.
// Efeito do grupo = E contra L, decomposto em: por SINÔNIMO (E menos U0) e por UNIDADE COMPOSTA / denominador (U0 contra L). Ganhos e perdas por
// consulta. Uma consulta só entra no efeito do grupo quando o grupo é acionado nela (unidades de sinônimo > 0) ou o número de unidades muda.
// Ao fim, a lista COMPLETA (os 6 grupos) contra a soma dos efeitos individuais, para ver interação entre grupos.
import { readFileSync, writeFileSync } from 'node:fs';

const arg = (nome: string) => { const i = process.argv.indexOf(nome); return i < 0 ? undefined : process.argv[i + 1]; };
const url = new URL(process.env.DATABASE_URL ?? 'postgresql://invalido');
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Banco de ensaio obrigatório');
process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'medicao-local-sem-valor-de-seguranca-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

const { Prisma } = await import('@prisma/client');
const { db } = await import('../src/shared/database.ts');
const { pesquisarPorUnidades } = await import('../src/modules/assistente/pesquisa-unidades.ts');
const { carregarVersao, publicarVersao, validarArquivoSinonimos } = await import('../src/modules/assistente/sinonimos.ts');

const uuid = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const ESCOLA = uuid(961), PROFESSOR = uuid(962), VINCULO = uuid(963), ADMIN = uuid(964);
const EMAIL_ADMIN = 'medicao-sinonimos-admin@example.test';
const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;
const versoes: number[] = [];

async function limpar() {
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    const meus = [PROFESSOR, ADMIN];
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_termos WHERE versao_id IN (SELECT id FROM public.assistente_sinonimo_versoes WHERE criada_por = ${ADMIN}::uuid)`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_versoes WHERE criada_por = ${ADMIN}::uuid`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ${ESCOLA}::uuid`;
  });
}
async function publicar(grupos: string[][]): Promise<number> {
  const r = await validarArquivoSinonimos({ grupos: grupos.map((termos) => ({ termos })) });
  if (!r.ok) throw Error('lista sintética inválida: ' + JSON.stringify(r.problemas.slice(0, 3)));
  const c = await carregarVersao(r.arquivo, EMAIL_ADMIN);
  versoes.push(c.numero);
  await publicarVersao(c.numero);
  return c.numero;
}

type Linha = { id: string; cobertura?: number };
type Res = { internos: Linha[]; unidades: number; estado: string; sinonimos?: { unidadesDeSinonimo: number; acrescentados: number } | null };
const roda = async (c: string, o: Record<string, unknown>) =>
  (await pesquisarPorUnidades(c, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo, { incluirCobertura: true, ...o })) as unknown as Res;

const saida: string[] = [];
const dizer = (l = '') => { saida.push(l); console.log(l); };
const json: Record<string, unknown> = {};
try {
  await limpar();
  const [p0] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
  if (p0!.n) throw Error('Há versão de sinônimos publicada de outra origem; use um banco descartável sem ela.');
  const f = JSON.parse(readFileSync(new URL('../tests/fixtures/recuperacao-pt.json', import.meta.url), 'utf8')) as { corpus: [string, string, string][]; calibracao: [string, string][]; avaliacao: [string, string][] };
  const idDe = new Map(f.corpus.map(([id], i) => [id, uuid(1100 + i)]));
  const tituloDe = new Map(f.corpus.map(([id, t]) => [idDe.get(id)!, `${id} ${t}`]));
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${ESCOLA}::uuid, 'Escola de medição de sinônimos')`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PROFESSOR}::uuid, 'Professor de medição', 'medicao-sinonimos-professor@example.test', 'inutilizavel', 'professor', now())`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${ADMIN}::uuid, 'Admin de medição', ${EMAIL_ADMIN}, 'inutilizavel', 'admin', now())`;
    await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULO}::uuid, ${ESCOLA}::uuid, ${PROFESSOR}::uuid, 'professor', now() - interval '1 day', 'medição')`;
    for (const [id, titulo, descricao] of f.corpus)
      await tx.$executeRaw`
        INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
        VALUES (${idDe.get(id)!}::uuid,${ESCOLA}::uuid,gen_random_uuid(),${VINCULO}::uuid,gen_random_uuid(),1,'Medição','Escola de medição','1','termos',false,${titulo},${descricao},'Matemática','6º ano','{}','{}')`;
  });

  const grupos = [['fração', 'porção'], ['lista de verificação', 'checklist'], ['contorno', 'perímetro'], ['poema', 'poesia'], ['revisar', 'revisão'], ['sequência', 'ordem']];
  // Consultas: as 45 do harness (sem a vazia) mais consultas que citam cada termo de cada grupo (singular, plural, forma composta e ambos os lados).
  const dosGrupos = ['fração', 'frações equivalentes', 'porção de um inteiro', 'porções equivalentes', 'comparar porções com desenhos', 'lista de verificação', 'listas de verificações de estudo', 'lista de verificação de estudo', 'checklist de estudo', 'organizar tarefas com checklist', 'contorno de figuras', 'perímetro de figuras', 'medir o perímetro', 'poema', 'poesia', 'poesia concreta', 'poemas e rimas', 'revisar o conteúdo', 'revisão espaçada', 'revisões do conteúdo', 'sequência narrativa', 'ordem de acontecimentos', 'ordem de frações', 'sequência de um conto', 'ordem dos acontecimentos de uma história', 'frações e perímetro', 'poesia e narrativa', 'porção e ordem', 'lista de tarefas', 'de lista de verificação'];
  const consultas = [...new Set([...f.calibracao.map((c) => c[0]), ...f.avaliacao.map((c) => c[0]), ...dosGrupos].filter((c) => c.trim() !== ''))];
  const rotulo = (x: Linha) => tituloDe.get(x.id) ?? '?';
  const lista = (l: Linha[]) => (l.length ? l.map(rotulo).join(' | ') : '-');
  const tem = (l: Linha[], x: Linha) => l.some((y) => y.id === x.id);
  const menos = (a: Linha[], b: Linha[]) => a.filter((x) => !tem(b, x));
  const ordem = (r: Res) => r.internos.map((x) => x.id).join(',');

  dizer('# Efeito de cada grupo de sinônimos (lista SINTÉTICA de 6 grupos, corpus de 14 materiais do fixture)');
  dizer(`Consultas: ${consultas.length} (as 45 do harness sem a vazia, mais ${dosGrupos.length} que citam os termos dos grupos). Grupos: ${JSON.stringify(grupos)}`);
  dizer('Configurações: L = literal sem lista; U0 = lista do grupo sem acrescentar sinônimos (efeito do termo composto / denominador); E = lista do grupo expandida.');
  dizer('Ganho = publicação que E devolve e L não; perda = publicação que L devolve e E não. "por sinônimo" = E menos U0; "por unidade composta" = U0 contra L.');
  dizer('');

  const L = new Map<string, Res>();
  for (const c of consultas) L.set(c, await roda(c, { sinonimos: false }));
  const totais: Record<string, { acionadas: number; ganhos: number; perdas: number; porSinonimo: number; compostoGanha: number; compostoPerde: number; reordenou: number; mudouUnidades: number }> = {};
  const efeitoIndividual = new Map<string, Set<string>>(); // consulta -> ganhos (ids) de todos os grupos somados
  const perdaIndividual = new Map<string, Set<string>>();

  for (const [gi, g] of grupos.entries()) {
    const versao = await publicar([g]);
    const t = (totais[g.join(' / ')] = { acionadas: 0, ganhos: 0, perdas: 0, porSinonimo: 0, compostoGanha: 0, compostoPerde: 0, reordenou: 0, mudouUnidades: 0 });
    dizer(`## Grupo ${gi + 1}: ${JSON.stringify(g)} (versão ${versao})`);
    let nada = 0;
    for (const c of consultas) {
      const l = L.get(c)!;
      const u0 = await roda(c, { expansaoMax: 0 });
      const e = await roda(c, {});
      const acionou = (e.sinonimos?.unidadesDeSinonimo ?? 0) > 0;
      const ganhos = menos(e.internos, l.internos), perdas = menos(l.internos, e.internos);
      const porSin = menos(e.internos, u0.internos), cGanha = menos(u0.internos, l.internos), cPerde = menos(l.internos, u0.internos);
      const reordenou = !ganhos.length && !perdas.length && ordem(l) !== ordem(e);
      const mudou = e.unidades !== l.unidades || u0.unidades !== l.unidades;
      if (!acionou && !mudou && !ganhos.length && !perdas.length && !reordenou) { nada++; continue; }
      if (acionou) t.acionadas++;
      if (mudou) t.mudouUnidades++;
      t.ganhos += ganhos.length; t.perdas += perdas.length; t.porSinonimo += porSin.length; t.compostoGanha += cGanha.length; t.compostoPerde += cPerde.length;
      if (reordenou) t.reordenou++;
      for (const x of ganhos) (efeitoIndividual.get(c) ?? efeitoIndividual.set(c, new Set()).get(c)!).add(x.id);
      for (const x of perdas) (perdaIndividual.get(c) ?? perdaIndividual.set(c, new Set()).get(c)!).add(x.id);
      dizer(`Consulta: "${c}"  (unidades L ${l.unidades}, U0 ${u0.unidades}, E ${e.unidades}; unidades de sinônimo ${e.sinonimos?.unidadesDeSinonimo ?? 0}; acrescentados ${e.sinonimos?.acrescentados ?? 0}; estados L ${l.estado}, E ${e.estado})`);
      dizer(`  ganhos (E contra L): ${lista(ganhos)}${ganhos.length ? `   [por sinônimo: ${lista(porSin)}; por unidade composta: ${lista(cGanha)}]` : ''}`);
      dizer(`  perdas (E contra L): ${lista(perdas)}${perdas.length ? `   [por unidade composta (U0 contra L): ${lista(cPerde)}]` : ''}`);
      if (reordenou) dizer(`  mesma lista, ORDEM diferente: L ${l.internos.map(rotulo).join(' > ')}  |  E ${e.internos.map(rotulo).join(' > ')}`);
      if (!acionou && mudou) dizer('  (grupo NÃO acionado, mas o número de unidades mudou: efeito só da unidade composta)');
    }
    dizer(`Consultas sem nenhum efeito deste grupo: ${nada} de ${consultas.length}`);
    dizer(`Totais do grupo: acionado em ${t.acionadas} consultas; ganhos ${t.ganhos} (por sinônimo ${t.porSinonimo}, por unidade composta ${t.compostoGanha}); perdas ${t.perdas} (por unidade composta ${t.compostoPerde}); só reordenou ${t.reordenou}; mudou o nº de unidades em ${t.mudouUnidades}.`);
    dizer('');
  }

  // Lista COMPLETA contra a soma dos efeitos individuais.
  const versaoCompleta = await publicar(grupos);
  dizer(`## Lista COMPLETA (6 grupos, versão ${versaoCompleta}) contra os efeitos individuais somados`);
  let divergencias = 0, ganhosCompleta = 0, perdasCompleta = 0;
  for (const c of consultas) {
    const l = L.get(c)!;
    const e = await roda(c, {});
    const ganhos = new Set(menos(e.internos, l.internos).map((x) => x.id)), perdas = new Set(menos(l.internos, e.internos).map((x) => x.id));
    ganhosCompleta += ganhos.size; perdasCompleta += perdas.size;
    const gi = efeitoIndividual.get(c) ?? new Set<string>(), pi = perdaIndividual.get(c) ?? new Set<string>();
    const igual = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
    if (!igual(ganhos, gi) || !igual(perdas, pi)) {
      divergencias++;
      dizer(`Consulta: "${c}": ganhos completa ${[...ganhos].map((x) => tituloDe.get(x)).join(' | ') || '-'} contra união dos individuais ${[...gi].map((x) => tituloDe.get(x)).join(' | ') || '-'}; perdas completa ${[...perdas].map((x) => tituloDe.get(x)).join(' | ') || '-'} contra individuais ${[...pi].map((x) => tituloDe.get(x)).join(' | ') || '-'}`);
    }
  }
  dizer(`Lista completa: ganhos ${ganhosCompleta}, perdas ${perdasCompleta}; consultas em que o efeito da lista completa difere da união dos efeitos individuais (interação entre grupos): ${divergencias}.`);
  dizer('');
  dizer('## Totais por grupo (consultas: ' + consultas.length + ')');
  for (const [g, t] of Object.entries(totais)) dizer(`${g}: acionado ${t.acionadas}; ganhos ${t.ganhos} (sinônimo ${t.porSinonimo}, composta ${t.compostoGanha}); perdas ${t.perdas} (composta ${t.compostoPerde}); reordenou ${t.reordenou}; mudou unidades ${t.mudouUnidades}`);
  json.totais = totais; json.completa = { ganhos: ganhosCompleta, perdas: perdasCompleta, divergenciasContraIndividuais: divergencias }; json.consultas = consultas.length;
  if (arg('--saida')) writeFileSync(arg('--saida')!, saida.join('\n') + '\n');
  if (arg('--json')) writeFileSync(arg('--json')!, JSON.stringify(json, null, 1));
} finally {
  await limpar();
  await db.$disconnect();
}
