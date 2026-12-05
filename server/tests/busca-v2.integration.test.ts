import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { login } from '../src/modules/auth/auth.service.js';
import { escolaFixture, designar } from './escola.fixture.js';
import { limparEscolas, TX } from './anexos.fixture.js';

// Busca da biblioteca com o vetor v2 (índice biblioteca_busca_pt2_gin): o stemmer roda sobre o texto preparado
// (biblioteca_preparar_pt) e os acentos dos lexemas são dobrados depois (biblioteca_tsvector_pt).
const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test'))
  throw Error('Exige banco descartável');
const A = randomUUID(),
  B = randomUUID(),
  prof = randomUUID(),
  psi = randomUUID(),
  aluno = randomUUID(),
  senha = randomUUID();
// Palavra única só de letras (sobrevive ao tokenizador) que identifica os títulos desta suíte. As consultas não a incluem:
// a cobertura mínima de 50% deixaria qualquer título com a marca satisfazer metade de uma consulta de dois termos.
const marca = [...randomUUID().replace(/-/g, '')].map((c) => 'ghijklmnopqrstuv'[parseInt(c, 16)]).join('').slice(0, 10) + 'zq';
const app = createApp(),
  tokens = new Map<string, string>(),
  ids = new Map<string, string>();
const como = (id: string, r: request.Test, escola?: string) => {
  const req = r.auth(tokens.get(id)!, { type: 'bearer' });
  return escola ? req.set('X-Instituicao-Id', escola) : req;
};
const post = (p: string) => request(app).post('/api/' + p);
const pesquisar = async (busca: string, extra: object = {}) =>
  (await como(aluno, post('biblioteca/pesquisa')).send({ busca, ...extra }).expect(200)).body as {
    estado: string;
    internos: { id: string; titulo: string }[];
    externos: { titulo: string; url: string; fonte: string; condicoes: string }[];
  };
const achados = async (busca: string) => (await pesquisar(busca)).internos.map((p) => p.id);

// Cria, envia, designa, aprova e publica uma atividade; devolve o id da publicação.
async function publicarMaterial(rotulo: string, titulo: string, descricao: string) {
  const r = await como(prof, post('atividades'), A)
    .send({
      titulo,
      disciplina: 'Ciências',
      nivelEnsino: '5',
      tempoEstimadoMinutos: 20,
      atipicidade: 'geral',
      descricao,
      objetivosAprendizagem: ['Observar'],
      instrucoesAplicacao: ['Comparar'],
    })
    .expect(201);
  const atividade = r.body.data.id as string,
    versao = r.body.data.versaoId as string;
  await como(prof, request(app).patch('/api/atividades/' + atividade + '/enviar-curadoria'), A).send({ versaoId: versao }).expect(200);
  await designar(A, versao, psi);
  await como(psi, post('curadoria/' + atividade + '/aprovar'), A)
    .send({
      versaoId: versao,
      avaliacoesCriterios: ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes'].map((criterioId) => ({
        criterioId,
        atendido: true,
        parecer: 'Adequado',
      })),
    })
    .expect(200);
  const pub = await como(prof, post('biblioteca/publicacoes'), A)
    .send({ versaoId: versao, chave: randomUUID(), credito: 'Docente fictício', origem: 'Escola de teste', termosVersao: '1', aceito: true, permiteCopia: false })
    .expect(201);
  ids.set(rotulo, pub.body.id);
  return pub.body.id as string;
}

beforeAll(async () => {
  const hash = await bcrypt.hash(senha, 4);
  for (const [id, perfil] of [[prof, 'professor'], [psi, 'psicologo'], [aluno, 'aluno']] as const) {
    await db.usuario.create({ data: { id, perfil, nome: 'Pessoa fictícia', email: id + '@example.test', senhaHash: hash } });
    tokens.set(id, (await login(id + '@example.test', senha)).token);
  }
  await escolaFixture(A, [prof, psi]);
  await escolaFixture(B, [aluno]);
  await publicarMaterial('comparacao', `Comparação de textos ${marca}`, 'Ler e comparar dois textos curtos.');
  await publicarMaterial('comparar', `Comparar números ${marca}`, 'Dizer qual número é maior.');
  await publicarMaterial('alfabetizacao', `Alfabetização inicial ${marca}`, 'Reconhecer letras e sílabas.');
  await publicarMaterial('fracoes', `Frações equivalentes ${marca}`, 'Representar partes de um inteiro.');
  await publicarMaterial('acoes', `Ações das personagens ${marca}`, 'Identificar o que cada personagem faz.');
  await publicarMaterial('equacoes', `Equações simples ${marca}`, 'Resolver igualdades com uma incógnita.');
  await publicarMaterial('cao', `Cão guia ${marca}`, 'Reconhecer o trabalho do cão-guia.');
  await publicarMaterial('caos', `Caos urbano ${marca}`, 'Discutir a desordem nas cidades.');
}, 180000);
afterAll(async () => {
  await limparEscolas([A, B], [prof, psi, aluno]);
}, 60000);

it('(i) comparacao, comparação e comparar encontram os mesmos materiais (ligação entre -ção e o verbo)', async () => {
  for (const consulta of ['comparação', 'comparacao', 'comparar', 'comparações']) {
    const encontrados = await achados(consulta);
    expect(encontrados, consulta).toContain(ids.get('comparacao'));
    expect(encontrados, consulta).toContain(ids.get('comparar'));
  }
});

it('(ii) alfabetizacao e alfabetizar encontram o material de alfabetização', async () => {
  for (const consulta of ['alfabetização', 'alfabetizacao', 'alfabetizar']) expect(await achados(consulta), consulta).toContain(ids.get('alfabetizacao'));
});

it('(iii) consulta sem acento e no plural encontra o material acentuado', async () => {
  for (const consulta of ['fracoes', 'fração', 'frações']) expect(await achados(consulta), consulta).toContain(ids.get('fracoes'));
  expect(await achados('acoes')).toContain(ids.get('acoes'));
  expect(await achados('equacoes')).toContain(ids.get('equacoes'));
});

it('(iv) consulta acentuada e consulta decomposta (NFC e NFD) são equivalentes', async () => {
  for (const composta of ['frações', 'comparação']) {
    const decomposta = composta.normalize('NFD');
    expect(decomposta).not.toBe(composta);
    expect(await achados(decomposta)).toEqual(await achados(composta));
  }
  expect(await achados('frações'.normalize('NFD'))).toContain(ids.get('fracoes'));
  const [r] = await db.$queryRaw<{ igual: boolean }[]>`SELECT biblioteca_tsvector_pt(${'frações'.normalize('NFD')}) = biblioteca_tsvector_pt(${'frações'}) AS igual`;
  expect(r!.igual).toBe(true);
});

it('(v) "caos" não encontra "cão" (palavras de 4 letras sem acento ficam como estão)', async () => {
  const caos = await achados('caos');
  expect(caos).toContain(ids.get('caos'));
  expect(caos).not.toContain(ids.get('cao'));
  const cao = await achados('cão');
  expect(cao).toContain(ids.get('cao'));
  expect(cao).not.toContain(ids.get('caos'));
});

it('(vi) publicação retirada ou suspensa continua fora da busca', async () => {
  const retirada = ids.get('equacoes')!;
  expect(await achados('equacoes')).toContain(retirada);
  await como(prof, request(app).delete('/api/biblioteca/publicacoes/' + retirada), A).expect(204);
  expect(await achados('equacoes')).not.toContain(retirada);
  // A suspensão deixa o mesmo estado no banco (retirada_em preenchida); a busca filtra por ele.
  const suspensa = ids.get('acoes')!;
  expect(await achados('acoes')).toContain(suspensa);
  await db.$executeRaw`UPDATE biblioteca_publicacoes SET retirada_em = clock_timestamp() WHERE id = ${suspensa}::uuid`;
  expect(await achados('acoes')).not.toContain(suspensa);
  expect(await achados('frações')).toContain(ids.get('fracoes'));
});

it('(vii) o plano da expressão v2 usa o índice biblioteca_busca_pt2_gin com dados suficientes', async () => {
  // 4000 linhas sintéticas com vocabulário disjunto da marca: com poucas linhas o custo do índice parcial por data empata com o do GIN.
  // Só em banco _test, com o mesmo recurso da limpeza das suítes.
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRawUnsafe(
      `INSERT INTO biblioteca_publicacoes (escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
       SELECT $1::uuid, gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 1, 'c','o','1','t', false, 'Material sintetico '||g||' '||md5(g::text), 'Descricao sintetica '||md5((g*7)::text), 'Ciencias','5', ARRAY['obj '||md5((g*3)::text)], ARRAY['ins '||md5((g*5)::text)]
       FROM generate_series(1,4000) g`,
      A,
    );
  }, TX);
  await db.$executeRawUnsafe('ANALYZE biblioteca_publicacoes');
  const expr = 'public.biblioteca_vetor_pt_v2(p.titulo,p.objetivos,p.disciplina,p.nivel,p.descricao,p.instrucoes)';
  const planoDe = async (parametros: string) =>
    db.$transaction(async (tx) => {
      if (parametros) await tx.$executeRawUnsafe(parametros);
      const linhas = await tx.$queryRawUnsafe<{ 'QUERY PLAN': string }[]>(
        `EXPLAIN SELECT p.id FROM biblioteca_publicacoes p WHERE p.retirada_em IS NULL AND ${expr} @@ (SELECT string_agg(quote_literal(t), ' | ')::tsquery FROM unnest(tsvector_to_array(public.biblioteca_tsvector_pt($1))) t)`,
        'fracoes',
      );
      return linhas.map((l) => l['QUERY PLAN']).join('\n');
    });
  // Consulta de um só termo. Com a varredura sequencial desligada o índice precisa ser escolhido; sem desligá-la,
  // o planejador pode preferir a varredura sequencial em tabelas pequenas, e isso também é aceito.
  expect(await planoDe('SET LOCAL enable_seqscan = off')).toContain('biblioteca_busca_pt2_gin');
  expect(await planoDe('')).toMatch(/Bitmap Index Scan on biblioteca_busca_pt2_gin|Seq Scan on biblioteca_publicacoes/);
}, 180000);

it('(viii) o catálogo externo mantém o aviso, a fonte e o link https com no-referrer', async () => {
  const r = await pesquisar('porcentagem');
  expect(r.estado).toBe('externo');
  expect(r.internos).toEqual([]);
  expect(r.externos.length).toBeGreaterThan(0);
  for (const e of r.externos) {
    expect(e.url).toMatch(/^https:\/\//);
    expect(e.fonte.length).toBeGreaterThan(0);
    expect(e.condicoes.length).toBeGreaterThan(0);
  }
  // consulta sem acento e no plural também chega ao catálogo
  expect((await pesquisar('porcentagens')).estado).toBe('externo');
  const pagina = readFileSync('../client/src/pages/comum/BibliotecaPage.tsx', 'utf8');
  expect(pagina).toContain('Sem aprovação pela curadoria do Omnia');
  expect(pagina).toContain('referrerPolicy="no-referrer"');
});

it('(ix) consulta só com palavras genéricas pede reformulação, com ou sem acento e em qualquer caixa', async () => {
  for (const busca of ['exercicio', 'EXERCÍCIOS', 'Materiais', 'atividades material'])
    expect((await pesquisar(busca)).estado, busca).toBe('reformular');
  // uma palavra genérica acompanhada de um tema continua sendo busca
  expect((await pesquisar('atividades de frações')).estado).not.toBe('reformular');
});

it('(x) o pré-filtro de disciplina e nível do catálogo ignora acento e caixa', async () => {
  const base = await pesquisar('porcentagem');
  expect(base.estado).toBe('externo');
  const disciplina = await pesquisar('porcentagem', { disciplina: 'matematica' });
  expect(disciplina.estado).toBe('externo');
  expect(disciplina.externos.map((e) => e.url)).toEqual(base.externos.map((e) => e.url));
  expect((await pesquisar('porcentagem', { disciplina: 'MATEMÁTICA' })).estado).toBe('externo');
  expect((await pesquisar('porcentagem', { disciplina: 'História' })).estado).toBe('vazio');
  expect((await pesquisar('porcentagem', { nivel: '9º ano do ensino médio' })).estado).toBe('vazio');
});
