// Latência da ROTA COMPLETA do assistente e por INSTRUÇÃO SQL (etapa 5.35, itens e e f). Executar no diretório server, com DATABASE_URL de um PostgreSQL
// descartável local (banco terminado em _test) já migrado, SEM versão de sinônimos publicada de outra origem. Dois modos:
//
//   npx tsx scripts/medir-rota-latencia.mts preparar --n 4000 --consultas consultas.json
//       insere N publicações sintéticas (vocabulário pseudo-aleatório, semente fixa 20261207, o mesmo gerador de medir-unidades.mts), publica a versão
//       SINTÉTICA de sinônimos (40 grupos de 8 termos), cria o usuário da medição, faz ANALYZE e grava as consultas em um arquivo JSON.
//   npx tsx scripts/medir-rota-latencia.mts amostra --n 4000 --consultas consultas.json --saida amostra.json [--duracao 130] [--pensar 100] [--explain explain.txt]
//       UMA amostra, num processo NOVO (o início do processo faz parte da medição): faz login, liga a instrumentação e dispara requisições
//       sequenciais POST /api/biblioteca/assistente/pesquisa (supertest em processo: autenticação, validação, serviço, auditoria e JSON) durante
//       `duracao` segundos, com `pensar` ms entre elas. A duração cobre pelo menos duas renovações do cache de 60 s de valoresPublicados.
//   npx tsx scripts/medir-rota-latencia.mts limpar
//
// INSTRUMENTAÇÃO (só neste script, nada de produção muda): db.$queryRaw e db.$executeRaw são embrulhados para medir cada instrução e rotulá-la pelo texto
// do SQL: limite (INSERT em assistente_uso), soGenericas, resolverSinonimos, buscaPrincipal, buscaExterna, termosNaoEncontrados, valoresPublicados e
// normalizacao (renovação do cache de 60 s e passada de normalização), auditoria (INSERT em assistente_auditoria, DEPOIS da resposta). O que sobra do
// tempo total da requisição, descontadas as instruções, é "resto" (autenticação por Prisma, validação, JSON, supertest).
// Para medir com SET jit = off na SESSÃO de medição: rodar o processo com PGOPTIONS="-c jit=off" (o driver o aplica a toda conexão nova);
// o script imprime o valor de `SHOW jit` que a sessão enxerga.
// Anota o uso de CPU da máquina (antes e durante). Usa session_replication_role=replica só neste banco _test e remove tudo no modo `limpar`.
import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { performance } from 'node:perf_hooks';

const t00 = performance.now();
const modo = process.argv[2];
const arg = (nome: string) => { const i = process.argv.indexOf(nome); return i < 0 ? undefined : process.argv[i + 1]; };
if (!['preparar', 'amostra', 'limpar'].includes(modo ?? '')) throw Error('Uso: medir-rota-latencia.mts preparar|amostra|limpar');
const url = new URL(process.env.DATABASE_URL ?? 'postgresql://invalido');
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Banco de ensaio obrigatório');
process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'medicao-local-sem-valor-de-seguranca-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

const { Prisma } = await import('@prisma/client');
const { db } = await import('../src/shared/database.ts');
const { substituirConfiguracaoAssistenteParaTeste } = await import('../src/shared/assistente-config.ts');

const uuid = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const ESCOLA = uuid(951), PROFESSOR = uuid(952), VINCULO = uuid(953), ADMIN = uuid(954), USUARIO_HTTP = uuid(955);
const EMAIL_ADMIN = 'medicao-latencia-admin@example.test', EMAIL_HTTP = 'medicao-latencia-http@example.test';
const SENHA_HTTP = 'senha-de-medicao-5-35-' + uuid(1).slice(-4);
const percentil = (v: number[], p: number) => (v.length ? v.slice().sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * p))]! : 0);
const arred = (x: number) => Number(x.toFixed(2));
const resumo = (v: number[]) => ({ n: v.length, p50: arred(percentil(v, 0.5)), p95: arred(percentil(v, 0.95)), p99: arred(percentil(v, 0.99)), max: arred(v.length ? Math.max(...v) : 0) });
const cpu = () => os.cpus().reduce((a, c) => ({ ocioso: a.ocioso + c.times.idle, total: a.total + Object.values(c.times).reduce((x, y) => x + y, 0) }), { ocioso: 0, total: 0 });
const usoDeCpu = (a: ReturnType<typeof cpu>, b: ReturnType<typeof cpu>) => Number((100 * (1 - (b.ocioso - a.ocioso) / Math.max(1, b.total - a.total))).toFixed(1));

async function limpar() {
  await db.$transaction(async (tx: typeof db) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    const meus = [PROFESSOR, ADMIN, USUARIO_HTTP];
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM sessoes WHERE usuario_id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_termos WHERE versao_id IN (SELECT id FROM public.assistente_sinonimo_versoes WHERE criada_por = ${ADMIN}::uuid)`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_versoes WHERE criada_por = ${ADMIN}::uuid`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${meus}::uuid[])`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ${ESCOLA}::uuid`;
  });
}

try {
  if (modo === 'limpar') {
    await limpar();
    console.log('limpo');
  }

  if (modo === 'preparar') {
    const { carregarVersao, publicarVersao, validarArquivoSinonimos } = await import('../src/modules/assistente/sinonimos.ts');
    const { pesquisarPorUnidades } = await import('../src/modules/assistente/pesquisa-unidades.ts');
    const n = Number(arg('--n') ?? 1000);
    const arquivo = arg('--consultas');
    if (!arquivo) throw Error('Informe --consultas <arquivo.json>');
    await limpar();
    const [p0] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
    if (p0!.n) throw Error('Há versão de sinônimos publicada de outra origem; use um banco descartável sem ela.');
    await db.$transaction(async (tx: typeof db) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${ESCOLA}::uuid, 'Escola de medição de latência')`;
      await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PROFESSOR}::uuid, 'Professor de medição', 'medicao-latencia-professor@example.test', 'inutilizavel', 'professor', now())`;
      await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${ADMIN}::uuid, 'Admin de medição', ${EMAIL_ADMIN}, 'inutilizavel', 'admin', now())`;
      await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULO}::uuid, ${ESCOLA}::uuid, ${PROFESSOR}::uuid, 'professor', now() - interval '1 day', 'medição')`;
    });
    // Vocabulário pseudo-aleatório com semente fixa (o mesmo gerador de medir-unidades.mts).
    let s = 20261207;
    const aleatorio = () => ((s = (s + 0x6d2b79f5) | 0), ((Math.imul(s ^ (s >>> 15), 1 | s) >>> 0) / 4294967296));
    const silabas = ['ba', 'be', 'bi', 'bo', 'ca', 'ce', 'ci', 'co', 'cu', 'da', 'de', 'di', 'do', 'fa', 'fe', 'fi', 'fo', 'ga', 'go', 'la', 'le', 'li', 'lo', 'ma', 'me', 'mi', 'mo', 'na', 'ne', 'ni', 'no', 'pa', 'pe', 'pi', 'po', 'ra', 're', 'ri', 'ro', 'sa', 'se', 'si', 'so', 'ta', 'te', 'ti', 'to', 'va', 've', 'vi', 'vo'];
    const vocab = new Set<string>();
    while (vocab.size < 600) vocab.add(Array.from({ length: 2 + Math.floor(aleatorio() * 2) }, () => silabas[Math.floor(aleatorio() * silabas.length)]).join('') + (aleatorio() < 0.3 ? 's' : ''));
    const V = [...vocab];
    const frase = (k: number) => Array.from({ length: k }, () => V[Math.floor(aleatorio() * V.length)]).join(' ');
    const titulos = Array.from({ length: n }, () => frase(4)), descricoes = Array.from({ length: n }, () => frase(14));
    for (let i = 0; i < n; i += 200) {
      const t = titulos.slice(i, i + 200), d = descricoes.slice(i, i + 200);
      await db.$transaction(async (tx: typeof db) => {
        await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
        await tx.$executeRaw`
          INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
          SELECT gen_random_uuid(), ${ESCOLA}::uuid, gen_random_uuid(), ${VINCULO}::uuid, gen_random_uuid(), 1, 'Medição', 'Escola de medição', '1', 'termos', false,
                 x.titulo, x.descricao, 'Matemática', '6º ano', '{}', '{}'
            FROM unnest(${t}::text[], ${d}::text[]) AS x(titulo, descricao)`;
      });
    }
    const grupos = Array.from({ length: 40 }, (_, g) => V.slice(g * 8, g * 8 + 8));
    await db.$executeRawUnsafe('ANALYZE biblioteca_publicacoes');
    const r = await validarArquivoSinonimos({ grupos: grupos.map((termos) => ({ termos })) });
    if (!r.ok) throw Error('lista sintética inválida');
    const c = await carregarVersao(r.arquivo, EMAIL_ADMIN);
    await publicarVersao(c.numero);
    // Consultas: 40 "no teto" (dois termos de grupos e uma palavra livre; expansão máxima) e 40 sem termo de sinônimo (descartam-se as que acionam grupo).
    const consultasNoTeto = Array.from({ length: 40 }, (_, i) => `${grupos[i]![0]} ${grupos[(i + 7) % 40]![0]} ${V[320 + Math.floor(aleatorio() * 280)]}`);
    const semSinonimo: string[] = [];
    while (semSinonimo.length < 40) {
      const q = frase(2 + Math.floor(aleatorio() * 3)).split(' ').map((w) => (V.indexOf(w) < 320 ? V[320 + Math.floor(aleatorio() * 280)] : w)).join(' ');
      const rr = await pesquisarPorUnidades(q, undefined, undefined, 1, false, PROFESSOR, ESCOLA, Prisma.sql`p.id`, Prisma.sql`TRUE`);
      if (rr.sinonimos && rr.sinonimos.unidadesDeSinonimo > 0) continue;
      semSinonimo.push(q);
    }
    // Intercala: duas consultas sem sinônimo para cada uma no teto, para a amostra refletir um uso misto.
    const mistas: string[] = [];
    for (let i = 0; i < 40; i++) mistas.push(semSinonimo[i]!, consultasNoTeto[i]!, semSinonimo[(i + 13) % 40]!);
    const bcrypt = (await import('bcryptjs')).default;
    await db.usuario.create({ data: { id: USUARIO_HTTP, nome: 'Usuário HTTP de medição', email: EMAIL_HTTP, senhaHash: await bcrypt.hash(SENHA_HTTP, 4), perfil: 'professor' } });
    await db.$executeRawUnsafe('ANALYZE');
    writeFileSync(arquivo, JSON.stringify({ n, consultas: mistas }, null, 1));
    const [{ c: total }] = await db.$queryRaw<{ c: number }[]>`SELECT count(*)::int AS c FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    console.log(`preparado: ${total} publicações, versão de sinônimos ${c.numero}, ${mistas.length} consultas em ${arquivo}`);
  }

  if (modo === 'amostra') {
    const bcryptOk = true; void bcryptOk;
    const supertest = (await import('supertest')).default;
    const { createApp } = await import('../src/app.ts');
    const { login } = await import('../src/modules/auth/auth.service.ts');
    const { limparValoresPublicadosParaTeste } = await import('../src/modules/assistente/valores-publicados.ts');
    void limparValoresPublicadosParaTeste;
    const { consultas } = JSON.parse(readFileSync(arg('--consultas')!, 'utf8')) as { consultas: string[] };
    const duracaoMs = Number(arg('--duracao') ?? 130) * 1000, pensarMs = Number(arg('--pensar') ?? 100);
    substituirConfiguracaoAssistenteParaTeste({ ativo: true, limitePorMinuto: 1_000_000, limitePorDia: 1_000_000 });
    const jit = (await db.$queryRaw<{ jit: string; disp: boolean }[]>`SELECT current_setting('jit') AS jit, pg_jit_available() AS disp`)[0]!;
    const token = (await login(EMAIL_HTTP, SENHA_HTTP)).token;
    const app = createApp();
    const rotuloDe = (sql: string): string =>
      /INSERT INTO public\.assistente_uso/.test(sql) ? 'limite'
      : /INSERT INTO public\.assistente_auditoria/.test(sql) ? 'auditoria'
      : /SELECT DISTINCT p\.disciplina/.test(sql) ? 'valoresPublicados'
      : /biblioteca_dobrar_pt\(u\.s\)/.test(sql) ? 'normalizacao'
      : /AS generica/.test(sql) ? 'soGenericas'
      : /assistente_sinonimo_versoes/.test(sql) ? 'resolverSinonimos'
      : /AS adequado/.test(sql) ? 'buscaPrincipal'
      : /fichas AS/.test(sql) ? 'buscaExterna'
      : /alt2/.test(sql) ? 'termosNaoEncontrados'
      : 'outras';
    type Instr = { r: string; ms: number; t: number };
    let atual: Instr[] | null = null;
    const fora: Instr[] = [];
    let ultimaBusca: { sql: string; values: unknown[] } | null = null;
    const textoSql = (a: unknown[]): { sql: string; values: unknown[] } => {
      const sql = Array.isArray(a[0]) ? Prisma.sql(a[0] as unknown as TemplateStringsArray, ...a.slice(1)) : (a[0] as { sql: string; values: unknown[] });
      return { sql: sql.text, values: [...sql.values] }; // .text usa $1, $2 (serve ao EXPLAIN); o rótulo por regex funciona igual
    };
    for (const nome of ['$queryRaw', '$executeRaw'] as const) {
      const original = (db as unknown as Record<string, (...x: unknown[]) => Promise<unknown>>)[nome]!.bind(db);
      (db as unknown as Record<string, unknown>)[nome] = async (...a: unknown[]) => {
        const { sql, values } = textoSql(a);
        const r = rotuloDe(sql);
        const t0 = performance.now();
        try { return await original(...a); } finally {
          const e = { r, ms: performance.now() - t0, t: t0 - t00 };
          if (r === 'buscaPrincipal') ultimaBusca = { sql, values };
          (r === 'auditoria' || !atual ? fora : atual).push(e);
        }
      };
    }
    const cpuIni = cpu();
    const inicioDaAmostra = performance.now();
    const requisicoes: { i: number; t: number; ms: number; status: number; instrucoes: Instr[]; consulta: number }[] = [];
    for (let i = 0; performance.now() - inicioDaAmostra < duracaoMs; i++) {
      const consulta = i % consultas.length;
      atual = [];
      const t0 = performance.now();
      const r = await supertest(app).post('/api/biblioteca/assistente/pesquisa').auth(token, { type: 'bearer' }).send({ busca: consultas[consulta] });
      const ms = performance.now() - t0;
      requisicoes.push({ i, t: arred(t0 - t00), ms: arred(ms), status: r.status, instrucoes: atual.map((e) => ({ r: e.r, ms: arred(e.ms), t: arred(e.t) })), consulta });
      atual = null;
      await new Promise((ok) => setTimeout(ok, pensarMs));
    }
    const cpuDurante = usoDeCpu(cpuIni, cpu());
    await new Promise((ok) => setTimeout(ok, 500));
    // Por instrução (dentro das requisições + auditoria fora delas).
    const porRotulo = new Map<string, number[]>();
    for (const q of requisicoes) for (const e of q.instrucoes) (porRotulo.get(e.r) ?? porRotulo.set(e.r, []).get(e.r)!).push(e.ms);
    for (const e of fora) (porRotulo.get(e.r) ?? porRotulo.set(e.r, []).get(e.r)!).push(e.ms);
    const instrucoes = Object.fromEntries([...porRotulo].map(([k, v]) => [k, resumo(v)]));
    const resto = requisicoes.map((q) => q.ms - q.instrucoes.reduce((a, e) => a + e.ms, 0));
    const saida = {
      n: Number(arg('--n')), jit: jit.jit, jitDisponivel: jit.disp, pgoptions: process.env.PGOPTIONS ?? null, node: process.version,
      processoAteAPrimeiraRequisicaoMs: arred((requisicoes[0]?.t ?? 0)), duracaoS: Number(arg('--duracao') ?? 130),
      rotaCompleta: { ...resumo(requisicoes.map((q) => q.ms)), erros: requisicoes.filter((q) => q.status !== 200).length },
      instrucoes, restoDaRequisicao: resumo(resto),
      carga: { cpuDuranteMedicaoPct: cpuDurante, nucleos: os.cpus().length, memoriaLivreMB: Math.round(os.freemem() / 1048576) },
      requisicoes, auditoriaFora: fora.filter((e) => e.r === 'auditoria').map((e) => ({ ms: arred(e.ms), t: arred(e.t) })),
    };
    writeFileSync(arg('--saida')!, JSON.stringify(saida));
    console.log(JSON.stringify({ n: saida.n, jit: saida.jit, rota: saida.rotaCompleta, instrucoes }, null, 1));
    if (arg('--explain') && ultimaBusca) {
      const { sql, values } = ultimaBusca as { sql: string; values: unknown[] };
      const linhas: string[] = [`SHOW jit = ${jit.jit}; pg_jit_available() = ${jit.disp}; PGOPTIONS = ${process.env.PGOPTIONS ?? '(ausente)'}`, 'Instrução: a busca principal da última requisição da amostra (EXPLAIN com os mesmos parâmetros).', ''];
      const bruto = db as unknown as { $queryRawUnsafe: (q: string, ...v: unknown[]) => Promise<Record<string, string>[]> };
      // Três execuções com a configuração da sessão (jit conforme o servidor/PGOPTIONS) e três com SET LOCAL jit = off, numa transação, na mesma conexão.
      for (const [rotulo, desligar] of [['jit como na sessão de medição', false], ['SET LOCAL jit = off', true]] as const) {
        for (let k = 1; k <= 3; k++) {
          const plano = await db.$transaction(async (tx: typeof db) => {
            if (desligar) await tx.$executeRawUnsafe('SET LOCAL jit = off');
            return await (tx as unknown as typeof bruto).$queryRawUnsafe('EXPLAIN (ANALYZE, VERBOSE, BUFFERS) ' + sql, ...values);
          });
          linhas.push(`===== EXPLAIN (ANALYZE, VERBOSE, BUFFERS), ${rotulo}, execução ${k}`);
          for (const l of plano) linhas.push(l['QUERY PLAN'] ?? JSON.stringify(l));
          linhas.push('');
        }
      }
      writeFileSync(arg('--explain')!, linhas.join('\n'));
      console.log('linha JIT no plano: ' + (linhas.some((l) => l.startsWith('JIT:')) ? 'SIM' : 'NÃO'));
    }
  }
} finally {
  substituirConfiguracaoAssistenteParaTeste(undefined);
  await db.$disconnect();
}
