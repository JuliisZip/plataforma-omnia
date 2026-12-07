// Medição da rota completa do assistente (plano 9.3), no nível do serviço pesquisarComAssistente() (a rota HTTP só o chama).
// Executar no diretório server, com DATABASE_URL de um PostgreSQL descartável local (banco terminado em _test) já migrado e SEM versão de
// sinônimos publicada (a lista fica VAZIA):
//   npx tsx scripts/medir-assistente.mts [--saida <arquivo.txt>] [--json <arquivo.json>]
//
// CRITÉRIOS FIXADOS ANTES DE MEDIR (plano 9.3, decididos antes de qualquer execução):
//   (a) externo indevido = 0: nenhuma consulta com alvo INTERNO pode ter os três primeiros resultados vindos do catálogo externo;
//   (b) nenhuma consulta com alvo interno pode perder TODOS os resultados relevantes por causa do filtro inferido (com o contorno ligado;
//       sem o contorno mede-se só para documentar quantas consultas ele evitou);
//   (c) qualquer outra diferença é LISTADA consulta a consulta, com os três primeiros nos dois métodos, sem tolerância automática.
// Compara, consulta a consulta, a busca atual (pesquisar(), o resultado certificado) com o serviço do assistente, com a inferência de
// disciplina e nível LIGADA. As 45 consultas são as do harness (15 de calibração e 30 de avaliação). Os 14 materiais do fixture recebem
// disciplina e nível SINTÉTICOS (o fixture não os tem; sem eles a inferência não teria o que reconhecer): M* Matemática, P* Língua
// Portuguesa, E* Estudos; níveis variados. Um segundo conjunto, de ESTRESSE (declarado à parte), acrescenta a cada consulta com alvo
// interno o nome de uma disciplina ERRADA, para forçar o filtro inferido a esvaziar o resultado, com e sem o contorno.
import { readFileSync, writeFileSync } from 'node:fs';

const arg = (nome: string) => { const i = process.argv.indexOf(nome); return i < 0 ? undefined : process.argv[i + 1]; };
const url = new URL(process.env.DATABASE_URL ?? 'postgresql://invalido');
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Banco de ensaio obrigatório');
process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'medicao-local-sem-valor-de-seguranca-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

const { Prisma } = await import('@prisma/client');
const { db } = await import('../src/shared/database.ts');
const { pesquisar } = await import('../src/modules/biblioteca/pesquisa.ts');
const { pesquisarComAssistente } = await import('../src/modules/assistente/assistente.service.ts');
const { substituirConfiguracaoAssistenteParaTeste } = await import('../src/shared/assistente-config.ts');
const { limparValoresPublicadosParaTeste } = await import('../src/modules/assistente/valores-publicados.ts');

const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;
const uuid = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const ESCOLA = uuid(801), PROFESSOR = uuid(802), VINCULO = uuid(803);

type Fixture = { corpus: [string, string, string][]; calibracao: [string, string][]; avaliacao: [string, string][]; relacionados: Record<string, string[]> };
const f = JSON.parse(readFileSync(new URL('../tests/fixtures/recuperacao-pt.json', import.meta.url), 'utf8')) as Fixture;
const catalogo = (JSON.parse(readFileSync(new URL('../src/modules/biblioteca/catalogo-externo.json', import.meta.url), 'utf8')) as { estado: string; url: string }[]).filter((x) => x.estado === 'disponivel');
const ordenados = f.corpus.map(([id]) => id).sort((a, b) => a.localeCompare(b));
const idDe = new Map(ordenados.map((id, i) => [id, uuid(100 + i)]));
const porUuid = new Map(f.corpus.map(([id]) => [idDe.get(id)!, id]));
const porUrl = new Map(catalogo.map((x, i) => [x.url, 'X' + i]));
const demos = new Set(f.corpus.map(([id]) => id));
// Disciplina e nível SINTÉTICOS dos 14 materiais (o fixture não os traz).
const disciplinaDe = (id: string) => (id.startsWith('M') ? 'Matemática' : id.startsWith('P') ? 'Língua Portuguesa' : 'Estudos');
const nivelDe = (id: string) => ({ M1: '6º ano', M2: '6º ano', M3: '6º ano', M4: '5º ano', M5: '5º ano', P1: '7º ano', P2: '7º ano', P3: '7º ano', P4: '6º ano', P5: '6º ano' } as Record<string, string>)[id] ?? '8º ano';
const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
const esperadoExterno = (t: string) => (/raz[õã]|proporç|quantidades/i.test(t) ? 'X0' : 'X1');

async function limpar() {
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ${PROFESSOR}::uuid`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ${PROFESSOR}::uuid`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ${PROFESSOR}::uuid`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ${ESCOLA}::uuid`;
  });
}
async function preparar() {
  await limpar();
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${ESCOLA}::uuid, 'Escola de medição da rota')`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PROFESSOR}::uuid, 'Professor de medição', 'medicao-rota-professor@example.test', 'inutilizavel', 'professor', now())`;
    await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULO}::uuid, ${ESCOLA}::uuid, ${PROFESSOR}::uuid, 'professor', now() - interval '1 day', 'medição')`;
    for (const [id, titulo, descricao] of f.corpus)
      await tx.$executeRaw`
        INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
        VALUES (${idDe.get(id)!}::uuid,${ESCOLA}::uuid,gen_random_uuid(),${VINCULO}::uuid,gen_random_uuid(),1,'Medição','Escola de medição','1','termos',false,${titulo},${descricao},${disciplinaDe(id)},${nivelDe(id)},'{}','{}')`;
  });
}

type Resultado = { estado: string; internos: string[]; externos: string[] };
const rotular = (r: { estado: string; internos: unknown[]; externos: unknown[] }): Resultado => ({
  estado: r.estado,
  internos: (r.internos as { id: string }[]).map((x) => porUuid.get(x.id) ?? '?' + x.id),
  externos: (r.externos as { url: string }[]).map((x) => porUrl.get(x.url) ?? '?' + x.url),
});
const assinatura = (r: Resultado) => JSON.stringify([r.estado, r.internos, r.externos]);
const top3 = (r: Resultado) => (r.internos.length ? r.internos.slice(0, 3).join(',') : r.externos.length ? 'ext:' + r.externos.slice(0, 3).join(',') : '-');
// Consulta vazia (existe uma no fixture) é recusada pela VALIDAÇÃO da rota (400): registra-se um resultado sintético "400-validacao".
const resposta400 = { resposta: { estado: '400-validacao', internos: [] as unknown[], externos: [] as unknown[], assistente: { textoUsado: '', filtrosInferidos: { disciplina: null as string | null, nivel: null as string | null }, filtrosRelaxados: false } } };
const servico = async (texto: string, opc: { contornarFiltroInferido?: boolean } = {}) => {
  try {
    return await pesquisarComAssistente({ usuarioId: PROFESSOR, papel: 'professor', escola: ESCOLA, busca: texto }, { campos, ativo }, opc);
  } catch (e) {
    if (e instanceof Error && e.name === 'ZodError') return resposta400;
    throw e;
  }
};
const base = async (texto: string) => rotular(await pesquisar(texto, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo));

// Métricas do harness (precision@3, recall@3, nDCG@3, MRR@3, hit@3, externo indevido e adequado, cobertura).
type Linha = { texto: string; alvo: string; rels: string[]; r: Resultado };
function agregar(linhas: Linha[]) {
  let p = 0, rc = 0, dcg = 0, mrr = 0, hit = 0, n = 0, x = 0, indevido = 0, acerto = 0, cob = 0;
  for (const l of linhas) {
    const internos = l.r.internos.slice(0, 3), refs = l.r.internos.length ? [] : l.r.externos.slice(0, 3);
    if (refs.length || internos.length) cob++;
    if (l.alvo === 'externo') { x++; if (refs.includes(esperadoExterno(l.texto))) acerto++; }
    if (!l.rels.length) continue;
    n++; if (refs.length) indevido++;
    const pos = internos.map((v, i) => (l.rels.includes(v) ? i + 1 : 0)).filter(Boolean);
    p += pos.length / 3; rc += pos.length / l.rels.length; hit += Number(pos.length > 0); mrr += pos.length ? 1 / pos[0]! : 0;
    const d = (i: number) => 1 / Math.log2(i + 1);
    dcg += pos.reduce((a, i) => a + d(i), 0) / l.rels.slice(0, 3).reduce((a, _, i) => a + d(i + 1), 0);
  }
  const t = (v: number) => Number(v.toFixed(3));
  return { consultas: linhas.length, P3: t(p / n), R3: t(rc / n), nDCG3: t(dcg / n), MRR3: t(mrr / n), Hit3: t(hit / n), externoIndevido: t(indevido / n), externoIndevidoN: indevido, externoAdequado: t(acerto / x), cobertura: t(cob / linhas.length), alvosInternos: n, hitsN: hit };
}

const saida: string[] = [];
const dizer = (l = '') => { saida.push(l); console.log(l); };
try {
  await preparar();
  const [p0] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
  if (p0!.n) throw Error('Há versão de sinônimos publicada; esta medição exige a lista VAZIA.');
  substituirConfiguracaoAssistenteParaTeste({ ativo: true, limitePorMinuto: 1_000_000, limitePorDia: 1_000_000 });
  limparValoresPublicadosParaTeste();

  const consultas = [...f.calibracao.map(([t, a]) => ['calibracao', t, a] as const), ...f.avaliacao.map(([t, a]) => ['avaliacao', t, a] as const)];
  const relsDe = (alvo: string) => (demos.has(alvo) ? [alvo, ...(f.relacionados[alvo] ?? [])] : []);
  dizer('# Medição da rota completa do assistente contra a busca certificada (pesquisar())');
  dizer(`Consultas: ${consultas.length} (15 de calibração + 30 de avaliação). Lista de sinônimos: VAZIA. Inferência de disciplina e nível: LIGADA, contorno LIGADO.`);
  dizer('Materiais com disciplina e nível SINTÉTICOS: ' + f.corpus.map(([id]) => `${id}=${disciplinaDe(id)}/${nivelDe(id)}`).join('; '));
  dizer('');
  const L: Linha[] = [], R: Linha[] = [], RSem: Linha[] = [];
  const diferencas: string[] = [];
  let comInferido = 0;
  dizer('## Consulta a consulta (grupo | alvo | consulta | estado base/rota | três primeiros base | três primeiros rota | filtros inferidos | relaxados)');
  for (const [grupo, texto, alvo] of consultas) {
    const b = await base(texto);
    const s = await servico(texto);
    const sSem = await servico(texto, { contornarFiltroInferido: false });
    const r = rotular(s.resposta);
    const rSem = rotular(sSem.resposta);
    const a = s.resposta.assistente;
    if (a.filtrosInferidos.disciplina || a.filtrosInferidos.nivel) comInferido++;
    const rels = relsDe(alvo);
    L.push({ texto, alvo, rels, r: b }); R.push({ texto, alvo, rels, r }); RSem.push({ texto, alvo, rels, r: rSem });
    const igual = assinatura(b) === assinatura(r) && a.textoUsado === texto.trim().replace(/\s+/g, ' ');
    dizer(`${grupo} | ${alvo} | "${texto}" | ${b.estado}/${r.estado} | ${top3(b)} | ${top3(r)} | ${a.filtrosInferidos.disciplina ?? '-'}/${a.filtrosInferidos.nivel ?? '-'} | ${a.filtrosRelaxados} | ${igual ? 'IGUAL' : 'DIFERE'}`);
    if (!igual) diferencas.push(`${grupo} | ${alvo} | "${texto}"\n    base [${b.estado}]: ${top3(b)}  (internos ${b.internos.length}, externos ${b.externos.length})\n    rota [${r.estado}]: ${top3(r)}  (internos ${r.internos.length}, externos ${r.externos.length}); textoUsado="${a.textoUsado}"; inferidos ${JSON.stringify(a.filtrosInferidos)}; relaxados ${a.filtrosRelaxados}`);
  }
  dizer('');
  dizer(`Consultas em que o assistente INFERIU algum filtro: ${comInferido} de ${consultas.length}`);
  dizer(`Consultas IGUAIS às da busca certificada (estado, ordem dos internos e dos externos, e texto usado): ${consultas.length - diferencas.length} de ${consultas.length}`);
  dizer('');
  dizer('## Métricas (busca certificada | rota com contorno | rota sem contorno)');
  dizer('base:  ' + JSON.stringify(agregar(L)));
  dizer('rota:  ' + JSON.stringify(agregar(R)));
  dizer('semC:  ' + JSON.stringify(agregar(RSem)));
  dizer('');
  const indevidoRota = agregar(R).externoIndevidoN;
  const perdeu = (alvos: Linha[]) => alvos.filter((l, i) => l.rels.length && L[i]!.r.internos.some((x) => l.rels.includes(x)) && !l.r.internos.some((x) => l.rels.includes(x))).map((l) => l.texto);
  const perdeuRota = perdeu(R), perdeuSem = perdeu(RSem);
  dizer('## Critérios fixados antes de medir');
  dizer(`(a) externo indevido = 0: rota ${indevidoRota} → ${indevidoRota === 0 ? 'ATENDIDO' : 'NÃO ATENDIDO'}`);
  dizer(`(b) consultas com alvo interno que PERDERAM todos os relevantes (a busca certificada tinha ao menos um): com contorno ${perdeuRota.length} → ${perdeuRota.length === 0 ? 'ATENDIDO' : 'NÃO ATENDIDO'}; sem contorno ${perdeuSem.length}${perdeuSem.length ? ': ' + perdeuSem.map((t) => `"${t}"`).join('; ') : ''}`);
  dizer(`(c) diferenças listadas (sem tolerância automática): ${diferencas.length}`);
  for (const d of diferencas) dizer('  - ' + d);

  // Estresse: disciplina errada acrescentada às consultas com alvo interno.
  dizer('');
  dizer('## ESTRESSE (conjunto à parte): a cada consulta com alvo interno acrescenta-se o nome de uma disciplina ERRADA (e, de controle, a CERTA)');
  const internas = consultas.filter(([, , alvo]) => demos.has(alvo));
  const errada = (alvo: string) => (alvo.startsWith('M') ? 'língua portuguesa' : 'matemática');
  const certa = (alvo: string) => (alvo.startsWith('M') ? 'matemática' : alvo.startsWith('P') ? 'língua portuguesa' : 'estudos');
  const tabela: Record<string, number> = { baseOriginal: 0, erradaSemContorno: 0, erradaComContorno: 0, certaSemContorno: 0, certaComContorno: 0 };
  const salvas: string[] = [];
  const naoSalvas: string[] = [];
  for (const [, texto, alvo] of internas) {
    const rels = relsDe(alvo);
    const acerta = (r: Resultado) => r.internos.slice(0, 3).some((x) => rels.includes(x));
    if (acerta(await base(texto))) tabela.baseOriginal!++;
    const comErrada = `${texto} ${errada(alvo)}`, comCerta = `${texto} ${certa(alvo)}`;
    const a = rotular((await servico(comErrada, { contornarFiltroInferido: false })).resposta), b = rotular((await servico(comErrada)).resposta);
    const c = rotular((await servico(comCerta, { contornarFiltroInferido: false })).resposta), d = rotular((await servico(comCerta)).resposta);
    if (acerta(a)) tabela.erradaSemContorno!++;
    if (acerta(b)) tabela.erradaComContorno!++;
    if (acerta(c)) tabela.certaSemContorno!++;
    if (acerta(d)) tabela.certaComContorno!++;
    if (!acerta(a) && acerta(b)) salvas.push(texto);
    if (!acerta(b)) naoSalvas.push(`"${comErrada}" (alvo ${alvo}): sem contorno ${top3(a)} [${a.estado}]; com contorno ${top3(b)} [${b.estado}]; a busca certificada da consulta original dá ${top3(await base(texto))}`);
  }
  dizer(`Consultas com alvo interno: ${internas.length}. Hit@3 (algum relevante entre os 3 primeiros):`);
  dizer(`  busca certificada, consulta original: ${tabela.baseOriginal}`);
  dizer(`  + disciplina CERTA acrescentada:  sem contorno ${tabela.certaSemContorno}; com contorno ${tabela.certaComContorno}`);
  dizer(`  + disciplina ERRADA acrescentada: sem contorno ${tabela.erradaSemContorno}; com contorno ${tabela.erradaComContorno}`);
  dizer(`  consultas que o contorno recuperou (sem contorno perdiam, com contorno acertam): ${salvas.length}`);
  dizer(`  consultas em que o contorno NÃO recuperou (o filtro errado devolveu resultados de outra disciplina, não zero): ${naoSalvas.length}`);
  for (const n of naoSalvas) dizer('    - ' + n);

  // SINTÉTICO (etapa 5.35, item g): consultas que CITAM disciplina e nível, para exercitar a inferência de fato. As 45 consultas originais não os
  // citam (por isso a inferência quase nunca disparava). Para cada consulta com alvo interno, quatro variantes, declaradas antes de medir:
  //   certa     "<tema> do <nível do alvo> de <disciplina do alvo>"          (ex.: "frações equivalentes do 6º ano de matemática")
  //   extenso   "<disciplina> <ordinal por extenso> ano: <tema>"           (ex.: "matemática sexto ano: frações equivalentes")
  //   nivelErr  "<tema> do <OUTRO nível publicado> de <disciplina do alvo>" (filtro inferido esvazia: exercita o contorno)
  //   discErr   "<tema> do <nível do alvo> de <OUTRA disciplina>"           (idem)
  // Por consulta: filtros inferidos, relaxados, estado, três primeiros e se o alvo (algum relevante) se manteve entre os três primeiros internos.
  dizer('');
  dizer('## SINTÉTICO (conjunto à parte): consultas que citam disciplina e nível');
  const nomeDisc = (alvo: string) => (alvo.startsWith('M') ? 'matemática' : alvo.startsWith('P') ? 'língua portuguesa' : 'estudos');
  const discErr = (alvo: string) => (alvo.startsWith('M') ? 'língua portuguesa' : 'matemática');
  const nivelNum = (alvo: string) => nivelDe(alvo).replace(/\D/g, '');
  const nivelErrNum = (alvo: string) => (alvo.startsWith('M') ? '7' : alvo.startsWith('P') ? '8' : '5');
  const extenso: Record<string, string> = { '5': 'quinto', '6': 'sexto', '7': 'sétimo', '8': 'oitavo' };
  const variantes: [string, (t: string, a: string) => string][] = [
    ['certa', (t, a) => `${t} do ${nivelNum(a)}º ano de ${nomeDisc(a)}`],
    ['extenso', (t, a) => `${nomeDisc(a)} ${extenso[nivelNum(a)]} ano: ${t}`],
    ['nivelErr', (t, a) => `${t} do ${nivelErrNum(a)}º ano de ${nomeDisc(a)}`],
    ['discErr', (t, a) => `${t} do ${nivelNum(a)}º ano de ${discErr(a)}`],
  ];
  const esperadoInferido = (v: string, a: string) => {
    const d = v === 'discErr' ? discErr(a) : nomeDisc(a), n = v === 'nivelErr' ? nivelErrNum(a) : nivelNum(a);
    return { d: d === 'matemática' ? 'Matemática' : d === 'estudos' ? 'Estudos' : 'Língua Portuguesa', n: `${n}º ano` };
  };
  const resumoSint: Record<string, { n: number; inferiuTudo: number; relaxou: number; hitCom: number; hitSem: number; hitBase: number; externoIndevidoCom: number; externoIndevidoSem: number; perdeuQueBaseAcertava: string[] }> = {};
  for (const [v] of variantes) resumoSint[v] = { n: 0, inferiuTudo: 0, relaxou: 0, hitCom: 0, hitSem: 0, hitBase: 0, externoIndevidoCom: 0, externoIndevidoSem: 0, perdeuQueBaseAcertava: [] };
  dizer('Formato: variante | alvo | consulta | filtros inferidos (disciplina/nível) | relaxados | estado e três primeiros COM contorno | SEM contorno | alvo mantido (com/sem) | busca certificada sobre o tema original');
  for (const [, tema, alvo] of internas) {
    const rels = relsDe(alvo);
    const acerta = (r: Resultado) => r.internos.slice(0, 3).some((x) => rels.includes(x));
    const baseAcerta = acerta(await base(tema));
    for (const [v, monta] of variantes) {
      const q = monta(tema, alvo);
      const sc = await servico(q), ss = await servico(q, { contornarFiltroInferido: false });
      const rc = rotular(sc.resposta), rs = rotular(ss.resposta), a = sc.resposta.assistente;
      const esp = esperadoInferido(v, alvo);
      const s = resumoSint[v]!;
      s.n++;
      if (a.filtrosInferidos.disciplina === esp.d && a.filtrosInferidos.nivel === esp.n) s.inferiuTudo++;
      if (a.filtrosRelaxados) s.relaxou++;
      if (acerta(rc)) s.hitCom++;
      if (acerta(rs)) s.hitSem++;
      if (baseAcerta) s.hitBase++;
      if (rc.estado === 'externo') s.externoIndevidoCom++;
      if (rs.estado === 'externo') s.externoIndevidoSem++;
      if (baseAcerta && !acerta(rc)) s.perdeuQueBaseAcertava.push(`"${q}"`);
      dizer(`${v} | ${alvo} | "${q}" | ${a.filtrosInferidos.disciplina ?? '-'}/${a.filtrosInferidos.nivel ?? '-'} | ${a.filtrosRelaxados} | ${rc.estado} ${top3(rc)} | ${rs.estado} ${top3(rs)} | ${acerta(rc) ? 'SIM' : 'NAO'}/${acerta(rs) ? 'SIM' : 'NAO'} | ${baseAcerta ? 'acerta' : 'não acerta'}`);
    }
  }
  dizer('');
  dizer('## Resumo do sintético (por variante; "inferiu tudo" = os dois filtros esperados foram inferidos exatamente)');
  for (const [v, s] of Object.entries(resumoSint))
    dizer(`${v}: ${s.n} consultas; inferiu tudo ${s.inferiuTudo}; contorno acionado (relaxados) ${s.relaxou}; alvo mantido com contorno ${s.hitCom}, sem contorno ${s.hitSem} (a busca certificada acertava ${s.hitBase} dos temas originais); estado externo com/sem contorno ${s.externoIndevidoCom}/${s.externoIndevidoSem}; perdeu apesar de a base acertar (com contorno): ${s.perdeuQueBaseAcertava.length}${s.perdeuQueBaseAcertava.length ? ' → ' + s.perdeuQueBaseAcertava.join('; ') : ''}`);

  if (arg('--saida')) writeFileSync(arg('--saida')!, saida.join('\n') + '\n');
  if (arg('--json')) writeFileSync(arg('--json')!, JSON.stringify({ base: agregar(L), rota: agregar(R), semContorno: agregar(RSem), diferencas: diferencas.length, perdeuComContorno: perdeuRota, perdeuSemContorno: perdeuSem, estresse: tabela, sintetico: resumoSint }, null, 1));
} finally {
  substituirConfiguracaoAssistenteParaTeste(undefined);
  await limpar();
  await db.$disconnect();
}
