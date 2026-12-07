// Medições da busca por unidades de cobertura (assistente, E6). Executar no diretório server, com DATABASE_URL de um PostgreSQL descartável
// local (banco terminado em _test) já migrado, SEM versão de sinônimos publicada de outra origem:
//   npx tsx scripts/medir-unidades.mts latencia [--n 1000] [--repeticoes 20] [--saida <arquivo.json>]
//   npx tsx scripts/medir-unidades.mts demonstracao [--saida <arquivo.txt>]
//
// latencia: insere N publicações sintéticas (vocabulário pseudo-aleatório com semente fixa), publica uma versão SINTÉTICA de sinônimos
//   (40 grupos de 8 termos), faz ANALYZE e mede, por configuração, o tempo de cada chamada (p50, p95, p99, máximo):
//     A) pesquisar() (a busca atual);                          B) pesquisarPorUnidades() ignorando a lista (sinonimos:false);
//     C) pesquisarPorUnidades() com a versão, consultas SEM termo de sinônimo (custo da resolução);
//     D) pesquisarPorUnidades() com a versão, consultas com a expansão NO TETO (12 termos acrescentados).
//   Anota a carga da máquina (uso médio de CPU antes e durante a medição). Critério do plano: p95 < 300 ms com 1.000 publicações.
// demonstracao: usa os 14 materiais do fixture do avaliador e uma lista SINTÉTICA de sinônimos. Roda cada consulta na literal (L), com a lista mas sem acrescentar
//   recupera e que a consulta literal não encontra, e que a cobertura do termo original não é diluída.
// Usa session_replication_role=replica só neste banco _test e remove tudo o que insere ao final.
import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { performance } from 'node:perf_hooks';

const modo = process.argv[2];
const arg = (nome: string) => {
  const i = process.argv.indexOf(nome);
  return i < 0 ? undefined : process.argv[i + 1];
};
if (!['latencia', 'demonstracao'].includes(modo ?? '')) throw Error('Uso: medir-unidades.mts latencia|demonstracao');
const url = new URL(process.env.DATABASE_URL ?? 'postgresql://invalido');
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Banco de ensaio obrigatório');
process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'medicao-local-sem-valor-de-seguranca-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

const { Prisma } = await import('@prisma/client');
const { db } = await import('../src/shared/database.ts');
const { pesquisar } = await import('../src/modules/biblioteca/pesquisa.ts');
const { pesquisarPorUnidades } = await import('../src/modules/assistente/pesquisa-unidades.ts');
const { carregarVersao, publicarVersao, validarArquivoSinonimos } = await import('../src/modules/assistente/sinonimos.ts');
const { pesquisarComAssistente } = await import('../src/modules/assistente/assistente.service.ts');
const { substituirConfiguracaoAssistenteParaTeste } = await import('../src/shared/assistente-config.ts');

const uuid = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const ESCOLA = uuid(901), PROFESSOR = uuid(902), VINCULO = uuid(903), ADMIN = uuid(904), USUARIO_HTTP = uuid(905);
const EMAIL_ADMIN = 'medicao-unidades-admin@example.test';
const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;
const ids: { versoes: number[] } = { versoes: [] };

async function limpar() {
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    const meus = [PROFESSOR, ADMIN, USUARIO_HTTP];
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM sessoes WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_termos WHERE versao_id IN (SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${ids.versoes}::int[]))`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${ids.versoes}::int[])`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ${ESCOLA}::uuid`;
  });
}
async function base() {
  await limpar();
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${ESCOLA}::uuid, 'Escola de medição')`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PROFESSOR}::uuid, 'Professor de medição', 'medicao-unidades-professor@example.test', 'inutilizavel', 'professor', now())`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${ADMIN}::uuid, 'Admin de medição', ${EMAIL_ADMIN}, 'inutilizavel', 'admin', now())`;
    await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULO}::uuid, ${ESCOLA}::uuid, ${PROFESSOR}::uuid, 'professor', now() - interval '1 day', 'medição')`;
  });
}
async function inserir(titulos: string[], descricoes: string[], idsFixos?: string[]) {
  for (let i = 0; i < titulos.length; i += 200) {
    const t = titulos.slice(i, i + 200), d = descricoes.slice(i, i + 200), f = idsFixos?.slice(i, i + 200) ?? t.map(() => null);
    await db.$transaction(async (tx: typeof db) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      await tx.$executeRaw`
        INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
        SELECT COALESCE(x.id::uuid, gen_random_uuid()), ${ESCOLA}::uuid, gen_random_uuid(), ${VINCULO}::uuid, gen_random_uuid(), 1, 'Medição', 'Escola de medição', '1', 'termos', false,
               x.titulo, x.descricao, 'Matemática', '6º ano', '{}', '{}'
          FROM unnest(${t}::text[], ${d}::text[], ${f}::text[]) AS x(titulo, descricao, id)`;
    });
  }
}
async function publicarSinteticos(grupos: string[][]): Promise<number> {
  const r = await validarArquivoSinonimos({ grupos: grupos.map((termos) => ({ termos })) });
  if (!r.ok) throw Error('lista sintética inválida: ' + JSON.stringify(r.problemas.slice(0, 3)));
  const c = await carregarVersao(r.arquivo, EMAIL_ADMIN);
  ids.versoes.push(c.numero);
  await publicarVersao(c.numero);
  return c.numero;
}
async function exigirSemPublicada() {
  const [p] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
  if (p!.n) throw Error('Há versão de sinônimos publicada de outra origem; use um banco descartável sem ela.');
}
const percentil = (v: number[], p: number) => v.slice().sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * p))]!;
const cpu = () => os.cpus().reduce((a, c) => ({ ocioso: a.ocioso + c.times.idle, total: a.total + Object.values(c.times).reduce((x, y) => x + y, 0) }), { ocioso: 0, total: 0 });
const usoDeCpu = (a: ReturnType<typeof cpu>, b: ReturnType<typeof cpu>) => Number((100 * (1 - (b.ocioso - a.ocioso) / Math.max(1, b.total - a.total))).toFixed(1));

try {
  await base();
  await exigirSemPublicada();

  if (modo === 'latencia') {
    const n = Number(arg('--n') ?? 1000), repeticoes = Number(arg('--repeticoes') ?? 20);
    // Vocabulário pseudo-aleatório (sílabas do português) com semente fixa: 600 palavras de 2 a 3 sílabas.
    let s = 20261207;
    const aleatorio = () => ((s = (s + 0x6d2b79f5) | 0), ((Math.imul(s ^ (s >>> 15), 1 | s) >>> 0) / 4294967296));
    const silabas = ['ba', 'be', 'bi', 'bo', 'ca', 'ce', 'ci', 'co', 'cu', 'da', 'de', 'di', 'do', 'fa', 'fe', 'fi', 'fo', 'ga', 'go', 'la', 'le', 'li', 'lo', 'ma', 'me', 'mi', 'mo', 'na', 'ne', 'ni', 'no', 'pa', 'pe', 'pi', 'po', 'ra', 're', 'ri', 'ro', 'sa', 'se', 'si', 'so', 'ta', 'te', 'ti', 'to', 'va', 've', 'vi', 'vo'];
    const vocab = new Set<string>();
    while (vocab.size < 600) vocab.add(Array.from({ length: 2 + Math.floor(aleatorio() * 2) }, () => silabas[Math.floor(aleatorio() * silabas.length)]).join('') + (aleatorio() < 0.3 ? 's' : ''));
    const V = [...vocab];
    const frase = (k: number) => Array.from({ length: k }, () => V[Math.floor(aleatorio() * V.length)]).join(' ');
    await inserir(Array.from({ length: n }, () => frase(4)), Array.from({ length: n }, () => frase(14)));
    // 40 grupos de 8 termos (320 palavras do vocabulário, sem repetição); os termos dos grupos aparecem nos textos.
    const grupos = Array.from({ length: 40 }, (_, g) => V.slice(g * 8, g * 8 + 8));
    await db.$executeRawUnsafe('ANALYZE biblioteca_publicacoes');
    // Consultas SEM termo de sinônimo: só entram as que, depois de publicada a versão, NÃO acionam nenhum grupo (o reconhecimento é por radical:
    // uma palavra com o mesmo radical de um termo, por exemplo o plural, aciona o grupo; essas são descartadas e contadas).
    let consultasSemSinonimo: string[] = [];
    let descartadas = 0;
    const consultasNoTeto = Array.from({ length: 40 }, (_, i) => `${grupos[i]![0]} ${grupos[(i + 7) % 40]![0]} ${V[320 + Math.floor(aleatorio() * 280)]}`);
    const idle = cpu(); await new Promise((r) => setTimeout(r, 3000)); const cargaAntes = usoDeCpu(idle, cpu());
    const versao = await publicarSinteticos(grupos);
    const U0 = (t: string, o = {}) => pesquisarPorUnidades(t, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo, o);
    while (consultasSemSinonimo.length < 40) {
      const c = frase(2 + Math.floor(aleatorio() * 3)).split(' ').map((w) => (V.indexOf(w) < 320 ? V[320 + Math.floor(aleatorio() * 280)] : w)).join(' ');
      const r = await U0(c);
      if (r.sinonimos && r.sinonimos.unidadesDeSinonimo > 0) { descartadas++; continue; }
      consultasSemSinonimo.push(c);
    }
    const exec = async (rotulo: string, consultas: string[], f: (t: string) => Promise<unknown>) => {
      for (const c of consultas) await f(c); // aquecimento
      const tempos: number[] = [];
      for (let r = 0; r < repeticoes; r++) for (const c of consultas) { const t0 = performance.now(); await f(c); tempos.push(performance.now() - t0); }
      const t = (x: number) => Number(x.toFixed(1));
      return { configuracao: rotulo, chamadas: tempos.length, p50: t(percentil(tempos, 0.5)), p95: t(percentil(tempos, 0.95)), p99: t(percentil(tempos, 0.99)), max: t(Math.max(...tempos)) };
    };
    const inicio = cpu();
    const A = (t: string) => pesquisar(t, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo);
    const U = (t: string, o = {}) => pesquisarPorUnidades(t, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo, o);
    const resumos: unknown[] = [];
    resumos.push(await exec('A) pesquisar() atual, consultas sem termo de sinônimo', consultasSemSinonimo, A));
    resumos.push(await exec('B) pesquisarPorUnidades(sinonimos:false), mesmas consultas', consultasSemSinonimo, (t) => U(t, { sinonimos: false })));
    resumos.push(await exec('C) pesquisarPorUnidades() com a versão publicada, consultas sem termo de sinônimo', consultasSemSinonimo, (t) => U(t)));
    resumos.push(await exec('A2) pesquisar() atual, consultas do teto (só os lexemas digitados)', consultasNoTeto, A));
    const D = await exec('D) pesquisarPorUnidades() com a versão publicada, expansão NO TETO (12 termos)', consultasNoTeto, (t) => U(t));
    resumos.push(D);
    // E e F: o SERVIÇO do assistente inteiro (validação, filtro, limite, inferência, sinônimos, busca e termos não encontrados), sem HTTP.
    substituirConfiguracaoAssistenteParaTeste({ ativo: true, limitePorMinuto: 1_000_000, limitePorDia: 1_000_000 });
    const S = (t: string) => pesquisarComAssistente({ usuarioId: PROFESSOR, papel: 'professor', escola: ESCOLA, busca: t }, { campos, ativo });
    resumos.push(await exec('E) serviço do assistente inteiro, consultas sem termo de sinônimo', consultasSemSinonimo, S));
    resumos.push(await exec('F) serviço do assistente inteiro, expansão NO TETO (inclui a consulta de termos não encontrados)', consultasNoTeto, S));
    let ultimoDaRota: unknown = null;
    if (process.argv.includes('--http')) {
      // G: a ROTA HTTP inteira (supertest em processo: rota, autenticação, validação, serviço e JSON), expansão no teto.
      const bcrypt = (await import('bcryptjs')).default;
      const supertest = (await import('supertest')).default;
      const { createApp } = await import('../src/app.ts');
      const { login } = await import('../src/modules/auth/auth.service.ts');
      const email = 'medicao-rota-http@example.test', senhaHttp = 'senha-de-medicao-' + Date.now();
      await db.usuario.create({ data: { id: USUARIO_HTTP, nome: 'Usuário HTTP de medição', email, senhaHash: await bcrypt.hash(senhaHttp, 4), perfil: 'professor' } });
      const token = (await login(email, senhaHttp)).token;
      const app = createApp();
      const H = (t: string) => supertest(app).post('/api/biblioteca/assistente/pesquisa').auth(token, { type: 'bearer' }).send({ busca: t });
      resumos.push(await exec('G) rota HTTP inteira (supertest: autenticação, validação, serviço e JSON), expansão NO TETO', consultasNoTeto, H));
      ultimoDaRota = (await H(consultasNoTeto[0]!)).body?.assistente?.sinonimos ?? null;
      await new Promise((r) => setTimeout(r, 1000)); // deixa as gravações de auditoria (depois da resposta) terminarem antes da limpeza
    }
    substituirConfiguracaoAssistenteParaTeste(undefined);
    const amostra = await U(consultasNoTeto[0]!);
    const carga = { cpuAntesPct: cargaAntes, cpuDuranteMedicaoPct: usoDeCpu(inicio, cpu()), nucleos: os.cpus().length, memoriaLivreMB: Math.round(os.freemem() / 1048576), memoriaTotalMB: Math.round(os.totalmem() / 1048576) };
    const saida = { publicacoes: n, repeticoes, versaoSintetica: versao, gruposDeSinonimos: 40, termosPorGrupo: 8, consultasSemSinonimoDescartadasPorAcionarGrupo: descartadas, sinonimosNaAmostraDaRota: ultimoDaRota, amostraDoTeto: { unidades: amostra.unidades, sinonimos: amostra.sinonimos }, carga, resultados: resumos, criterio: { p95MaxMs: 300, p95Teto: (D as { p95: number }).p95, atendido: (D as { p95: number }).p95 < 300, p95ServicoNoTeto: (resumos.find((r) => (r as { configuracao: string }).configuracao.startsWith('F)')) as { p95: number } | undefined)?.p95 ?? null, p95RotaHttpNoTeto: (resumos.find((r) => (r as { configuracao: string }).configuracao.startsWith('G)')) as { p95: number } | undefined)?.p95 ?? null } };
    const texto = JSON.stringify(saida, null, 1);
    console.log(texto);
    if (arg('--saida')) writeFileSync(arg('--saida')!, texto);
  }

  if (modo === 'demonstracao') {
    const f = JSON.parse(readFileSync(new URL('../tests/fixtures/recuperacao-pt.json', import.meta.url), 'utf8')) as { corpus: [string, string, string][] };
    const idDe = new Map(f.corpus.map(([id], i) => [id, uuid(1000 + i)]));
    const tituloDe = new Map(f.corpus.map(([id, t]) => [idDe.get(id)!, `${id} ${t}`]));
    await inserir(f.corpus.map((c) => c[1]), f.corpus.map((c) => c[2]), f.corpus.map(([id]) => idDe.get(id)!));
    // Lista SINTÉTICA, só para a demonstração (nenhum conteúdo real). O reconhecimento do termo digitado é por radical (E6b).
    const grupos = [['fração', 'porção'], ['lista de verificação', 'checklist'], ['contorno', 'perímetro'], ['poema', 'poesia'], ['revisar', 'revisão'], ['sequência', 'ordem']];
    const versao = await publicarSinteticos(grupos);
    const consultas = ['fração', 'frações equivalentes', 'lista de verificação', 'listas de verificações de estudo', 'lista de verificação de estudo', 'contorno de figuras', 'poesia', 'revisar o conteúdo', 'ordem de acontecimentos', 'reta numérica'];
    type Linha = { id: string; cobertura?: number };
    const rotulo = (x: Linha) => `${tituloDe.get(x.id) ?? '?'} [cob ${(x.cobertura ?? 0).toFixed(2)}]`;
    const lista = (l: Linha[]) => (l.length ? l.map(rotulo).join(' | ') : '-');
    const linhas: string[] = [
      `DEMONSTRAÇÃO com lista SINTÉTICA de sinônimos (versão ${versao}): ${JSON.stringify(grupos)}`,
      'Corpus: os 14 materiais do fixture do avaliador. "cob" = cobertura (unidades satisfeitas / unidades), limiar 0,5.',
      'Cada consulta roda em TRÊS configurações:',
      '  L  = literal (sinonimos:false): um lexema por unidade, como pesquisar();',
      '  U0 = unidades com a lista, mas SEM acrescentar nenhum sinônimo (teto 0): só o termo composto reagrupa palavras em uma unidade e muda o denominador;',
      '  E  = expandida (teto padrão de 12 termos).',
      'Leitura: o que E acha a mais que U0 foi recuperado POR SINÔNIMO; o que U0 acha a mais ou a menos que L mudou só porque o número de unidades (denominador) mudou.', '',
    ];
    let porSinonimo = 0, soDenominadorGanhou = 0, soDenominadorPerdeu = 0;
    for (const c of consultas) {
      const opc = { incluirCobertura: true };
      const L = (await pesquisarPorUnidades(c, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo, { ...opc, sinonimos: false })) as { internos: Linha[]; unidades: number; estado: string };
      const U0 = (await pesquisarPorUnidades(c, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo, { ...opc, expansaoMax: 0 })) as { internos: Linha[]; unidades: number; estado: string };
      const E = (await pesquisarPorUnidades(c, undefined, undefined, 1, false, PROFESSOR, ESCOLA, campos, ativo, opc)) as { internos: Linha[]; unidades: number; estado: string; sinonimos: { unidadesDeSinonimo: number; acrescentados: number } | null };
      const tem = (l: Linha[], x: Linha) => l.some((y) => y.id === x.id);
      const recSin = E.internos.filter((x) => !tem(U0.internos, x));
      const ganhouDen = U0.internos.filter((x) => !tem(L.internos, x));
      const perdeuDen = L.internos.filter((x) => !tem(U0.internos, x));
      const dilu = L.internos.filter((x) => E.internos.some((y) => y.id === x.id && (y.cobertura ?? 0) < (x.cobertura ?? 0) - 1e-9));
      porSinonimo += recSin.length; soDenominadorGanhou += ganhouDen.length; soDenominadorPerdeu += perdeuDen.length;
      linhas.push(`Consulta: "${c}"  (unidades: L ${L.unidades}, U0 ${U0.unidades}, E ${E.unidades}; unidades de sinônimo ${E.sinonimos?.unidadesDeSinonimo ?? 0}, termos acrescentados ${E.sinonimos?.acrescentados ?? 0})`,
        `  L  [${L.estado}]: ${lista(L.internos)}`,
        `  U0 [${U0.estado}]: ${lista(U0.internos)}`,
        `  E  [${E.estado}]: ${lista(E.internos)}`,
        `  recuperado POR SINÔNIMO (E menos U0): ${lista(recSin)}`,
        `  mudou só pelo DENOMINADOR (U0 contra L): ganhou ${lista(ganhouDen)}; perdeu ${lista(perdeuDen)}`,
        `  cobertura diluída pela expansão em publicação que a literal já achava: ${dilu.length ? lista(dilu) : 'nenhuma'}`, '');
    }
    linhas.push(`Totais nas ${consultas.length} consultas: recuperadas POR SINÔNIMO ${porSinonimo}; ganhas só pelo denominador ${soDenominadorGanhou}; perdidas só pelo denominador ${soDenominadorPerdeu}.`);
    console.log(linhas.join('\n'));
    if (arg('--saida')) writeFileSync(arg('--saida')!, linhas.join('\n') + '\n');
  }
} finally {
  await limpar();
  await db.$disconnect();
}
