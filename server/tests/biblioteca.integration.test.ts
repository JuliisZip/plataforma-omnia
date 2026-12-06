import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, it, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { login } from '../src/modules/auth/auth.service.js';
import { escolaFixture, titular, designar } from './escola.fixture.js';
import { limparEscolas } from './anexos.fixture.js';

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test'))
  throw Error('Exige banco descartável');
const A = randomUUID(),
  B = randomUUID(),
  profA = randomUUID(),
  profB = randomUUID(),
  psi = randomUUID(),
  aluno = randomUUID();
const app = createApp(),
  tokens = new Map<string, string>(),
  senha = randomUUID(),
  nome = 'Atividade global ' + randomUUID().slice(0, 8);
let adminA = '',
  atividade = '',
  versao = '',
  pub = '',
  copia = '',
  versaoB = '',
  turma = '',
  somenteLeitura = '';
const como = (id: string, r: request.Test, escola?: string) => {
  const req = r.auth(tokens.get(id)!, { type: 'bearer' });
  return escola ? req.set('X-Instituicao-Id', escola) : req;
};
const post = (p: string) => request(app).post('/api/' + p),
  get = (p: string) => request(app).get('/api/' + p);
const biblioteca = 'biblioteca/publicacoes';
const publicar = (permiteCopia: boolean, chave = randomUUID()) =>
  como(profA, post(biblioteca), A).send({
    versaoId: versao,
    chave,
    credito: 'Docente de Ciências',
    origem: 'Escola de teste',
    termosVersao: '1',
    aceito: true,
    permiteCopia,
  });
const copiar = (id: string, chave = randomUUID()) =>
  como(profB, post(biblioteca + '/' + id + '/copias'), B).send({ chave, minutos: 20 });
const retirar = (id: string) => como(profA, request(app).delete('/api/' + biblioteca + '/' + id), A);
async function aprovar(prof: string, escola: string, id: string, v: string) {
  await como(prof, request(app).patch('/api/atividades/' + id + '/enviar-curadoria'), escola)
    .send({ versaoId: v })
    .expect(200);
  await designar(escola, v, psi);
  await como(psi, post('curadoria/' + id + '/aprovar'), escola)
    .send({
      versaoId: v,
      avaliacoesCriterios: ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes'].map(
        (criterioId) => ({ criterioId, atendido: true, parecer: 'Adequado' }),
      ),
    })
    .expect(200);
}
beforeAll(async () => {
  const hash = await bcrypt.hash(senha, 4);
  for (const [id, perfil] of [
    [profA, 'professor'],
    [profB, 'professor'],
    [psi, 'psicologo'],
    [aluno, 'aluno'],
  ] as const) {
    await db.usuario.create({
      data: { id, perfil, nome: 'Pessoa fictícia', email: id + '@example.test', senhaHash: hash },
    });
    tokens.set(id, (await login(id + '@example.test', senha)).token);
  }
  adminA = await escolaFixture(A, [profA, psi]);
  await escolaFixture(B, [profB, psi, aluno]);
  const adm = await db.usuario.update({ where: { id: adminA }, data: { senhaHash: hash } });
  tokens.set(adminA, (await login(adm.email, senha)).token);
  const r = await como(profA, post('atividades'), A)
    .send({
      titulo: nome,
      disciplina: 'Ciências',
      nivelEnsino: '5',
      tempoEstimadoMinutos: 20,
      atipicidade: 'geral',
      descricao: 'Observar cores',
      objetivosAprendizagem: ['Observar'],
      instrucoesAplicacao: ['Comparar'],
    })
    .expect(201);
  atividade = r.body.data.id;
  versao = r.body.data.versaoId;
});
// Remove tudo o que a suíte criou (as tabelas da biblioteca são históricas e exigem a limpeza com replica).
afterAll(async () => {
  await limparEscolas([A, B], [profA, profB, psi, aluno]);
}, 60000);
it('exige parecer, consentimento e direito de adaptação', async () => {
  await publicar(false).expect(409);
  await aprovar(profA, A, atividade, versao);
  const chave = randomUUID();
  somenteLeitura = (await publicar(false, chave).expect(201)).body.id;
  expect((await publicar(false, chave).expect(200)).body.id).toBe(somenteLeitura);
  await publicar(true, chave).expect(409);
  await copiar(somenteLeitura).expect(404);
  await retirar(somenteLeitura).expect(204);
  await publicar(false, chave).expect(409);
  pub = (await publicar(true).expect(201)).body.id;
});
it('leitura e favoritos pessoais sem vínculo com a origem ou gravação acadêmica', async () => {
  // Conta só as linhas dos participantes deste arquivo: os outros arquivos gravam aplicações e respostas no mesmo banco.
  const medir = () =>
    Promise.all([
      db.aplicacao.count({ where: { professorId: { in: [profA, profB] } } }),
      db.respostaAtividade.count({ where: { alunoId: aluno } }),
      db.progressoAtividade.count({ where: { alunoId: aluno } }),
      db.feedbackAtividade.count({ where: { alunoId: aluno } }),
    ]);
  const antes = await medir();
  const fichas = (await como(aluno, get(biblioteca)).query({ busca: nome }).expect(200)).body;
  expect(fichas).toHaveLength(1);
  expect(fichas[0]).toMatchObject({ id: pub, credito: 'Docente de Ciências', versao_numero: 1 });
  expect(Object.keys(fichas[0]).sort()).toEqual(
    [
      'id',
      'titulo',
      'descricao',
      'disciplina',
      'nivel',
      'objetivos',
      'instrucoes',
      'credito',
      'origem_publica',
      'versao_numero',
      'termos_aceitos',
      'permite_copia_adaptacao',
      'favorito',
      'pode_retirar',
    ].sort(),
  );
  await como(aluno, get(biblioteca + '/' + pub)).expect(200);
  await como(aluno, request(app).put('/api/biblioteca/favoritos/' + pub)).expect(204);
  expect((await como(aluno, get(biblioteca)).query({ busca: nome, favoritos: 'sim' })).body).toHaveLength(1);
  expect((await como(profB, get(biblioteca)).query({ busca: nome, favoritos: 'sim' })).body).toEqual([]);
  expect(await medir()).toEqual(antes);
  await como(aluno, post(biblioteca + '/' + pub + '/copias'), B).expect(403);
  await como(profB, get('atividades/' + atividade), B).expect(404);
});
it('serializa repetições, preserva crédito e exige um novo parecer na escola B', async () => {
  const chave = randomUUID(),
    rs = await Promise.all([copiar(pub, chave), copiar(pub, chave)]);
  expect(rs.map((r) => r.status).sort()).toEqual([200, 201]);
  copia = rs[0]!.body.id;
  expect(rs[1]!.body.id).toBe(copia);
  expect((await copiar(pub).expect(201)).body.id).not.toBe(copia);
  const detalhe = (await como(profB, get('atividades/' + copia), B).expect(200)).body.data;
  expect(detalhe).toMatchObject({
    status: 'rascunho',
    origem: { credito: 'Docente de Ciências', versao_numero: 1, adaptador: 'Pessoa fictícia' },
  });
  versaoB = detalhe.versaoId;
  turma = (
    await como(profB, post('turmas'), B).send({ nome: 'Turma B', serie: '5', anoLetivo: 2026 }).expect(201)
  ).body.data.id;
  await como(profB, post('turmas/' + turma + '/alunos'), B)
    .send({ alunoId: aluno })
    .expect(200);
  const distribuir = () =>
    como(profB, post('aplicacoes'), B).send({
      atividadeId: copia,
      versaoId: versaoB,
      turmaId: turma,
      tipoDestinatario: 'turma_completa',
      alunosIds: [],
      dataInicio: new Date(Date.now() - 60000),
      dataEncerramento: new Date(Date.now() + 86400000),
    });
  await distribuir().expect(422);
  await aprovar(profB, B, copia, versaoB);
  const id = (await distribuir().expect(201)).body.data.id,
    rota = 'aluno/aplicacoes/' + id;
  await como(aluno, post(rota + '/iniciar'), B);
  await como(aluno, request(app).patch('/api/' + rota + '/concluir'), B)
    .send({ texto: 'Resposta fictícia B' })
    .expect(200);
  await como(aluno, post(rota + '/feedback'), B)
    .send({ sentimento: 'bem', nivelAjuda: 'um_pouco', recursosAjudaram: [] })
    .expect(201);
  expect(
    await db.biblioteca_origens.count({
      where: { atividade_derivada: copia, escola_destino: B, publicacao_id: pub },
    }),
  ).toBe(1);
});
it('permite ao autor copiar a própria publicação na própria escola, como rascunho atribuído', async () => {
  const chave = randomUUID();
  const resposta = await como(profA, post(biblioteca + '/' + pub + '/copias'), A)
    .send({ chave, minutos: 20 })
    .expect(201);
  const propria = resposta.body.id as string;
  expect(propria).not.toBe(atividade);
  // A cópia é uma atividade nova do autor, em rascunho, com o crédito da publicação preservado.
  const detalhe = (await como(profA, get('atividades/' + propria), A).expect(200)).body.data;
  expect(detalhe).toMatchObject({
    status: 'rascunho',
    numeroVersao: 1,
    origem: { credito: 'Docente de Ciências', versao_numero: 1, adaptador: 'Pessoa fictícia' },
  });
  // A origem é registrada na própria escola e a atividade original não muda.
  expect(
    await db.biblioteca_origens.count({
      where: { atividade_derivada: propria, escola_destino: A, publicacao_id: pub },
    }),
  ).toBe(1);
  const original = (await como(profA, get('atividades/' + atividade), A).expect(200)).body.data;
  expect(original.status).toBe('validada');
  // A repetição da mesma operação devolve a mesma cópia, sem criar outra.
  const repetida = await como(profA, post(biblioteca + '/' + pub + '/copias'), A)
    .send({ chave, minutos: 20 })
    .expect(200);
  expect(repetida.body.id).toBe(propria);
});
it('recupera publicações vigentes, separa catálogo e respeita filtros e paginação', async () => {
  const buscar = (busca:string, filtros:object={}) => como(aluno, post('biblioteca/pesquisa')).send({busca,...filtros});
  const internos = (await buscar(nome).expect(200)).body;
  expect(internos.estado).toBe('interno');
  expect(internos.internos.some((p:{id:string})=>p.id===pub)).toBe(true);
  expect(internos.externos).toEqual([]);
  expect((await buscar(nome,{pagina:2})).body.externos).toEqual([]);
  expect((await buscar('porcentagem')).body.externos[0].fonte).toContain('OBMEP');
  expect((await buscar('porcentagem',{favoritos:true})).body.externos).toEqual([]);
  expect((await buscar('porcentagem',{disciplina:'História'})).body.estado).toBe('vazio');
  expect((await buscar('de e para')).body.estado).toBe('reformular');
  expect((await buscar('x'.repeat(201))).status).toBeGreaterThanOrEqual(400);
});
it('retira sob concorrência sem alterar as cópias autorizadas', async () => {
  const chave = randomUUID();
  const anterior = await copiar(pub, chave).expect(201);
  await como(profB, post(biblioteca + '/' + pub + '/copias'), B)
    .send({ chave, minutos: 25 })
    .expect(409);
  const [c, r] = await Promise.all([copiar(pub), retirar(pub)]);
  expect((await copiar(pub, chave).expect(200)).body.id).toBe(anterior.body.id);
  expect([201, 404]).toContain(c.status);
  expect(r.status).toBe(204);
  await copiar(pub).expect(404);
  await como(aluno, get(biblioteca + '/' + pub)).expect(404);
  expect((await como(aluno, get(biblioteca)).query({ busca: nome })).body).toEqual([]);
  expect((await como(profB, get('atividades/' + copia), B).expect(200)).body.data.status).toBe('validada');
});
it('suspende para revisão humana, documenta decisão e exige autorização nova', async () => {
  const id = (await publicar(true).expect(201)).body.id;
  const sql = readFileSync('scripts/revisao-biblioteca.sql', 'utf8').match(
    /DO \$revisao\$[\s\S]*?\$revisao\$;/,
  )![0];
  let responsavel = adminA;
  const chaveSuspensa = randomUUID();
  async function decidir(acao: string, derivado = '') {
    await db.$transaction(async (tx) => {
      for (const [chave, valor] of Object.entries({
        acao,
        publicacao: id,
        ator: responsavel,
        derivado,
        motivo: 'Revisão fictícia',
      }))
        await tx.$queryRaw`SELECT set_config(${'omnia.revisao.' + chave},${valor},true)`;
      await tx.$executeRawUnsafe(sql);
    });
  }
  const [loginBanco] = await db.$queryRaw<{ usuario: string }[]>`SELECT session_user::text AS usuario`;
  await expect(decidir('suspender')).rejects.toThrow();
  const operador = loginBanco!.usuario.match(/^omnia_revisor_([a-f0-9-]{36})$/)?.[1];
  if (!operador) {
    // Com a conta usual da API, a operação central deve falhar fechada.
    pub = id;
    return;
  }
  await db.usuario.create({
    data: {
      id: operador,
      nome: 'Operador fictício',
      email: operador + '@example.test',
      perfil: 'admin',
      senhaHash: 'inutilizavel',
    },
  });
  responsavel = operador;
  const anterior = await copiar(id, chaveSuspensa).expect(201);
  await decidir('suspender');
  expect((await copiar(id, chaveSuspensa).expect(200)).body.id).toBe(anterior.body.id);
  await copiar(id).expect(404);
  await como(aluno, get(biblioteca + '/' + id)).expect(404);
  await publicar(true).expect(409);
  await decidir('preservar_derivado', anterior.body.id);
  expect(
    await db.eventos_gestao.count({
      where: {
        instituicao_id: B,
        ator_usuario_id: operador,
        chave_recurso: anterior.body.id,
        operacao: 'preservar_derivado',
      },
    }),
  ).toBe(1);
  await decidir('liberar_nova_autorizacao');
  await como(aluno, get(biblioteca + '/' + id)).expect(404);
  pub = (await publicar(true).expect(201)).body.id;
});
it('encerrar vínculo retira o episódio na transação e conserva a origem do derivado', async () => {
  const vinculo = await titular(A, profA);
  await db.vinculos_institucionais.create({
    data: {
      instituicao_id: B,
      usuario_id: profA,
      papel: 'professor',
      referencia_fonte: 'segunda escola',
      confirmado_em: new Date(),
    },
  });
  async function novaVersao(escola: string) {
    const r = await como(profA, post('atividades'), escola)
      .send({
        titulo: 'Outra versão fictícia',
        disciplina: 'Arte',
        nivelEnsino: '5',
        tempoEstimadoMinutos: 15,
        atipicidade: 'geral',
        descricao: 'Observar',
        objetivosAprendizagem: ['Comparar'],
        instrucoesAplicacao: ['Descrever'],
      })
      .expect(201);
    await aprovar(profA, escola, r.body.data.id, r.body.data.versaoId);
    return r.body.data.versaoId as string;
  }
  const publicarOutra = (escola: string, versaoId: string) =>
    como(profA, post(biblioteca), escola).send({
      versaoId,
      chave: randomUUID(),
      credito: 'Autor',
      origem: 'Escola de teste',
      termosVersao: '1',
      aceito: true,
      permiteCopia: false,
    });
  const outra = (await publicarOutra(B, await novaVersao(B)).expect(201)).body.id;
  const concorrente = await novaVersao(A);
  const [tentativa] = await Promise.all([
    publicarOutra(A, concorrente),
    como(adminA, request(app).patch('/api/gestao/vinculos/' + vinculo.id + '/encerrar'), A)
      .send({ motivo: 'Encerramento de teste' })
      .expect(204),
  ]);
  expect([201, 403]).toContain(tentativa.status);
  if (tentativa.status === 201) await como(aluno, get(biblioteca + '/' + tentativa.body.id)).expect(404);
  await como(aluno, get(biblioteca + '/' + outra)).expect(200);
  await db.vinculos_institucionais.create({
    data: {
      instituicao_id: A,
      usuario_id: profA,
      papel: 'professor',
      referencia_fonte: 'novo vínculo',
      confirmado_em: new Date(),
    },
  });
  await como(aluno, get(biblioteca + '/' + pub)).expect(404);
  await copiar(pub).expect(404);
  expect(await db.eventos_gestao.count({ where: { chave_recurso: pub, operacao: 'retirar' } })).toBe(1);
  expect(await db.biblioteca_origens.count({ where: { atividade_derivada: copia } })).toBe(1);
});

it('mantém a vigência na pesquisa e preserva a ordem pedagógica do índice', async () => {
  const pesquisar = async (busca:string) => (await como(aluno,post('biblioteca/pesquisa')).send({busca}).expect(200)).body;
  // Ao final do cenário, os episódios da primeira escola foram retirados ou suspensos.
  const historico = await db.biblioteca_publicacoes.findMany({where:{escola_origem:A,retirada_em:{not:null}},select:{id:true}});
  expect(historico.length).toBeGreaterThan(1);
  const encontrados = (await pesquisar(nome)).internos.map((f:{id:string})=>f.id);
  for(const antigo of historico) expect(encontrados).not.toContain(antigo.id);
  const outra = (await pesquisar('Outra versão fictícia')).internos;
  expect(outra.length).toBeGreaterThan(0);
  expect((await pesquisar('zxqv inexistente')).estado).toBe('vazio');
  const [r] = await db.$queryRaw<{ponderado:boolean; flexao:boolean}[]>`
    SELECT ts_rank_cd(biblioteca_vetor_pt('frações','{}','','','','{}'),plainto_tsquery('portuguese','frações'))
         > ts_rank_cd(biblioteca_vetor_pt('','{}','','','','{frações}'),plainto_tsquery('portuguese','frações')) AS ponderado,
         biblioteca_vetor_pt('desenhos','{}','','','','{}') @@ plainto_tsquery('portuguese','desenho') AS flexao`;
  expect(r).toEqual({ponderado:true,flexao:true});
});
