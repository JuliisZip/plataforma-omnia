import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { login } from '../src/modules/auth/auth.service.js';
import { limparEscola, titular } from './escola.fixture.js';

const url = new URL(process.env.DATABASE_URL!);
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !url.pathname.endsWith('_test'))
  throw Error('Banco isolado obrigatório');
const app = createApp(),
  A = randomUUID(),
  B = randomUUID();
const P = randomUUID(),
  P2 = randomUUID(),
  Q = randomUUID(),
  Q2 = randomUUID(),
  QB = randomUUID(),
  DA = randomUUID(),
  DB = randomUUID(),
  aluno = randomUUID(),
  alunoB = randomUUID();
const outroAdmin = randomUUID();
const usuarios = [outroAdmin, P, P2, Q, Q2, QB, DA, DB, aluno, alunoB];
const senhaDeEnsaio = randomUUID();
const tokens = new Map<string, string>();
const como = (u: string, req: request.Test, escola: string = A) =>
  req.set('X-Instituicao-Id', escola).auth(tokens.get(u)!, { type: 'bearer' });
const corpoTurma = { nome: 'Turma 5A', serie: '5', anoLetivo: 2026 };
let tA: string, tB: string, versao: string, atividade: string, legada: string;
const curriculo = {
  titulo: 'Cores',
  disciplina: 'Arte',
  nivelEnsino: '5',
  tempoEstimadoMinutos: 20,
  atipicidade: 'geral',
  descricao: 'Material fictício',
  objetivosAprendizagem: ['Observar'],
  instrucoesAplicacao: ['Comparar'],
};
const parecer = () => ({
  versaoId: versao,
  avaliacoesCriterios: ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes'].map(
    (criterioId) => ({ criterioId, atendido: true, parecer: 'Adequado' }),
  ),
});
const decidir = (u: string, e = A) =>
  como(u, request(app).post('/api/curadoria/' + atividade + '/aprovar'), e).send(parecer());
async function observada(id: string) {
  const fila = await como(DA, request(app).get('/api/gestao/versoes-pendentes')).expect(200);
  const item = fila.body.data.find((v: {id:string}) => v.id === id);
  if (!item) throw Error('Versão não observada na fila');
  return item.esperada as string | null;
}
async function designar(u: string) {
  const v = await titular(A, u);
  return como(DA, request(app).put('/api/gestao/versoes/' + versao + '/designacao')).send({
    vinculoId: v.id, esperada: await observada(versao),
    motivo: 'Designação controlada',
  });
}
beforeAll(async () => {
  const senha = senhaDeEnsaio,
    senhaHash = await bcrypt.hash(senha, 4);
  for (const e of [A, B]) await db.instituicoes.create({ data: { id: e, nome: 'Escola de teste' } });
  for (const u of usuarios) {
    const papel = [P, P2].includes(u)
      ? 'professor'
      : [Q, Q2, QB].includes(u)
        ? 'psicologo'
        : [DA, DB, outroAdmin].includes(u)
          ? 'admin'
          : 'aluno';
    await db.usuario.create({
      data: { id: u, nome: 'Identidade fictícia', email: u + '@example.test', senhaHash, perfil: papel },
    });
    for (const e of [P, Q].includes(u) ? [A, B] : [QB, DB, alunoB].includes(u) ? [B] : [A]) {
      await db.vinculos_institucionais.create({
        data: {
          instituicao_id: e,
          usuario_id: u,
          papel,
          confirmado_em: new Date(),
          referencia_fonte: 'fixture',
        },
      });
    }
    tokens.set(u, (await login(u + '@example.test', senha)).token);
  }
  tA = (await como(P, request(app).post('/api/turmas')).send(corpoTurma).expect(201)).body.data.id;
  tB = (await como(P, request(app).post('/api/turmas'), B).send(corpoTurma).expect(201)).body.data.id;
  const at = (await como(P, request(app).post('/api/atividades')).send(curriculo).expect(201)).body.data;
  atividade = at.id;
  versao = at.versaoId;
  await como(P, request(app).patch('/api/atividades/' + atividade + '/enviar-curadoria'))
    .send({ versaoId: versao })
    .expect(200);
});
afterAll(async () => {
  await limparEscola(A);
  await limparEscola(B);
  if (legada) await db.turma.deleteMany({ where: { id: legada } });
  await db.usuario.deleteMany({ where: { id: { in: usuarios } } });
  await db.$disconnect();
});
it('valida o contexto em cada chamada e mantém a identidade pessoal independente', async () => {
  const pessoal = await request(app)
    .get('/api/auth/instituicoes')
    .auth(tokens.get(P)!, { type: 'bearer' })
    .expect(200);
  expect(pessoal.body.data.map((e: { id: string }) => e.id).sort()).toEqual([A, B].sort());
  await request(app).get('/api/turmas').auth(tokens.get(P)!, { type: 'bearer' }).expect(400);
  await como(P, request(app).get('/api/turmas'), 'inválido').expect(400);
  await como(P2, request(app).get('/api/turmas'), B).expect(403);
  expect((await como(P, request(app).get('/api/turmas'))).body.data.map((t: { id: string }) => t.id)).toEqual(
    [tA],
  );
  await como(P, request(app).patch('/api/turmas/' + tB))
    .send({ nome: 'Outro nome' })
    .expect(404);
  expect((await db.turma.findUniqueOrThrow({ where: { id: tB } })).nome).toBe(corpoTurma.nome);
  await como(P, request(app).post('/api/turmas')).send(corpoTurma).expect(409);
});
it('preserva a unicidade legada e exige conciliação sem conflito', async () => {
  const t = await db.turma.create({ data: { ...corpoTurma, professorId: P } });
  legada = t.id;
  await expect(db.turma.create({ data: { ...corpoTurma, professorId: P } })).rejects.toMatchObject({
    code: 'P2002',
  });
  const lote = randomUUID();
  await db.conciliacao_legado.create({
    data: {
      lote_id: lote,
      instituicao_candidata_id: A,
      referencia_fonte: 'fixture aprovada',
      tabela_origem: 'turma',
      chave_origem: JSON.stringify({ id: t.id }),
      estado: 'pendente',
    },
  });
  const aprovar = (id: string) => como(DA, request(app).post('/api/gestao/lotes/' + id + '/aprovar'));
  await aprovar(lote).expect(409);
  expect((await db.turma.findUniqueOrThrow({ where: { id: t.id } })).instituicao_id).toBeNull();
  const livre = await db.turma.create({ data: { ...corpoTurma, nome: 'Outro legado', professorId: P } });
  const segundo = randomUUID();
  await db.conciliacao_legado.create({
    data: {
      lote_id: segundo,
      instituicao_candidata_id: A,
      referencia_fonte: 'fixture aprovada',
      tabela_origem: 'turma',
      chave_origem: JSON.stringify({ id: livre.id }),
      estado: 'pendente',
    },
  });
  await como(DB, request(app).post('/api/gestao/lotes/' + segundo + '/aprovar'), B).expect(404);
  expect((await aprovar(segundo)).body.data.quantidade).toBe(1);
  expect((await aprovar(segundo)).body.data.quantidade).toBe(0);
  expect(await db.eventos_gestao.count({ where: { referencia_lote: segundo } })).toBe(1);
});
it('limita elegibilidade, funções administrativas e acesso a dados pedagógicos', async () => {
  const candidatos = (
    await como(P, request(app).get('/api/turmas/' + tA + '/alunos/disponiveis'))
  ).body.data.map((v: { id: string }) => v.id);
  expect(candidatos).toContain(aluno);
  expect(candidatos).not.toContain(alunoB);
  await como(P, request(app).post('/api/turmas/' + tA + '/alunos'))
    .send({ alunoId: alunoB })
    .expect(422);
  await como(DB, request(app).put('/api/gestao/turmas/' + tA + '/matriculas/' + aluno), B)
    .send({ motivo: 'Teste' })
    .expect(404);
  await como(DA, request(app).get('/api/aluno/aplicacoes/' + atividade + '/resposta')).expect(403);
  const proprio = await titular(A, DA);
  await como(DA, request(app).patch('/api/gestao/vinculos/' + proprio.id + '/confirmar'))
    .send({ motivo: 'Teste' })
    .expect(404);
  await como(Q, request(app).get('/api/gestao/vinculos')).expect(403);
});
it('oculta o objeto de revisor externo ou substituído antes de avaliar o estado', async () => {
  for (const u of [DA, outroAdmin]) {
    const lista = (await como(u, request(app).get('/api/notificacoes')).expect(200)).body.data;
    expect(lista.filter((n: { atividadeId?: string; tipo: string }) => n.atividadeId === atividade && n.tipo === 'curadoria_pendente')).toHaveLength(1);
  }
  expect((await como(DB, request(app).get('/api/notificacoes'), B).expect(200)).body.data).toEqual([]);
  expect((await designar(Q)).status).toBe(204);
  expect((await designar(Q2)).status).toBe(204);
  for (const u of [Q, Q2]) {
    const lista = (await como(u, request(app).get('/api/notificacoes')).expect(200)).body.data;
    expect(lista.filter((n: { atividadeId?: string; tipo: string }) => n.atividadeId === atividade && n.tipo === 'curadoria_designada')).toHaveLength(1);
  }
  expect((await como(Q, request(app).get('/api/notificacoes'), B).expect(200)).body.data).toEqual([]);
  expect((await como(QB, request(app).get('/api/notificacoes'), B).expect(200)).body.data).toEqual([]);
  const antes = await db.atividadeVersao.findUniqueOrThrow({ where: { id: versao } });
  const ausente = await como(Q, request(app).post('/api/curadoria/' + randomUUID() + '/aprovar')).send(
    parecer(),
  );
  for (const [u, e] of [
    [Q, A],
    [Q, B],
    [QB, B],
  ] as const) {
    const r = await decidir(u!, e);
    expect(r.status).toBe(404);
    expect(r.body).toEqual(ausente.body);
    expect((await como(u!, request(app).get('/api/curadoria/fila'), e)).body.data).toEqual([]);
  }
  expect(await db.curadoria.count({ where: { versaoId: versao } })).toBe(0);
  expect(await db.atividadeVersao.findUnique({ where: { id: versao } })).toEqual(antes);
});
it('preserva 409 de estado para decisão repetida pelo revisor autorizado', async () => {
  await decidir(Q2).expect(200);
  await decidir(Q2).expect(409);
  expect(await db.curadoria.count({ where: { versaoId: versao, psicologoId: Q2 } })).toBe(1);
  expect(await db.designacoes_curadoria.count({ where: { versao_id: versao } })).toBe(2);
});
it('mantém a execução do aluno e os avisos dentro da escola do destinatário', async () => {
  const gestao = '/api/gestao/turmas/' + tA + '/matriculas/' + aluno;
  await como(DA, request(app).put(gestao)).send({ motivo: 'Matrícula fictícia' }).expect(204);
  const distribuida = await como(P, request(app).post('/api/aplicacoes'))
    .send({
      atividadeId: atividade,
      versaoId: versao,
      turmaId: tA,
      tipoDestinatario: 'turma_completa',
      alunosIds: [],
      dataInicio: new Date(Date.now() - 60000),
      dataEncerramento: new Date(Date.now() + 60000),
    })
    .expect(201);
  const resposta = '/api/aluno/aplicacoes/' + distribuida.body.data.id + '/resposta';
  await como(aluno, request(app).put(resposta)).send({ texto: 'Resposta da escola A' }).expect(200);
  await como(alunoB, request(app).get(resposta), B).expect(404);
  await como(alunoB, request(app).put(resposta), B).send({ texto: 'Outro' }).expect(404);
  expect((await como(aluno, request(app).get(resposta))).body.data.texto).toBe('Resposta da escola A');
  const avisos = (await como(aluno, request(app).get('/api/notificacoes'))).body.data;
  expect(avisos).toHaveLength(1);
  await como(alunoB, request(app).patch('/api/notificacoes/' + avisos[0].id + '/lida'), B).expect(404);
  await como(P, request(app).put('/api/favoritos/' + atividade)).expect(200);
  expect((await como(P, request(app).get('/api/favoritos'), B)).body.data).toEqual([]);
  await como(P, request(app).delete('/api/favoritos/' + atividade), B).expect(204);
  expect((await como(P, request(app).get('/api/favoritos'))).body.data).toEqual([atividade]);
  await como(DA, request(app).delete(gestao)).send({ motivo: 'Encerramento de teste' }).expect(204);
  await como(DA, request(app).put(gestao)).send({ motivo: 'Nova matrícula de teste' }).expect(204);
  await como(aluno, request(app).get(resposta)).expect(404);
  expect(
    await db.respostaAtividade.count({ where: { instituicao_id: A, texto: 'Resposta da escola A' } }),
  ).toBe(1);
});
it('serializa decisão e substituição concorrentes sem perder autoria', async () => {
  const at = (await como(P, request(app).post('/api/atividades')).send(curriculo).expect(201)).body.data;
  await como(P, request(app).patch('/api/atividades/' + at.id + '/enviar-curadoria'))
    .send({ versaoId: at.versaoId })
    .expect(200);
  let esperada = await observada(at.versaoId);
  const designacao = (vinculoId: string) =>
    como(DA, request(app).put('/api/gestao/versoes/' + at.versaoId + '/designacao')).send({
      vinculoId,
      esperada, motivo: 'Ensaio de concorrência',
    });
  await designacao((await titular(A, Q)).id).expect(204);
  esperada = await observada(at.versaoId);
  const decidirAtual = (u: string) =>
    como(u, request(app).post('/api/curadoria/' + at.id + '/aprovar')).send({
      ...parecer(),
      versaoId: at.versaoId,
    });
  const outro = (await titular(A, Q2)).id;
  const [parecerAntigo, substituicao] = await Promise.all([decidirAtual(Q), designacao(outro)]);
  expect([
    [200, 404],
    [404, 204],
  ]).toContainEqual([parecerAntigo.status, substituicao.status]);
  const substituido = substituicao.status === 204;
  if (substituido) await decidirAtual(Q2).expect(200);
  const historico = await db.curadoria.findUniqueOrThrow({ where: { versaoId: at.versaoId } });
  expect(historico.psicologoId).toBe(substituido ? Q2 : Q);
  expect(await db.designacoes_curadoria.count({ where: { versao_id: at.versaoId, fim_em: null } })).toBe(1);
});
it('minimiza coleções e isola a caixa administrativa', async () => {
  const ts = (await como(P, request(app).get('/api/turmas')).expect(200)).body.data;
  expect(Object.keys(ts[0]).sort()).toEqual(['id', 'nome', 'anoLetivo', 'serie', 'quantidadeAlunos'].sort());
  const apps = (await como(P, request(app).get('/api/aplicacoes')).expect(200)).body.data;
  expect(Object.keys(apps[0])).toEqual(['atividadeId']);
  const atividades = (await como(P, request(app).get('/api/atividades')).expect(200)).body.data;
  expect(Object.keys(atividades[0]).sort()).toEqual([
    'id', 'versaoId', 'numeroVersao', 'titulo', 'disciplina', 'nivelEnsino',
    'tempoEstimadoMinutos', 'atipicidade', 'status', 'enviadaEm',
  ].sort());
  const anteriores = (await como(DA, request(app).get('/api/notificacoes/nao-lidas/quantidade')).expect(200)).body.data.quantidade;
  const vistoria = await db.notificacao.create({
    data: {
      instituicao_id: A,
      usuarioId: DA,
      tipo: 'atividade_disponibilizada',
      titulo: 'Aviso',
      mensagem: 'Conteúdo legado restrito',
    },
  });
  const avisos = (await como(DA, request(app).get('/api/notificacoes')).expect(200)).body.data;
  expect(avisos.map((n: { id: string }) => n.id)).toContain(vistoria.id);
  expect(JSON.stringify(avisos)).not.toContain('Conteúdo legado restrito');
  await como(P, request(app).patch('/api/notificacoes/' + vistoria.id + '/lida')).expect(404);
  await como(DB, request(app).patch('/api/notificacoes/' + vistoria.id + '/lida'), B).expect(404);
  expect(
    (await como(DB, request(app).get('/api/notificacoes/nao-lidas/quantidade'), B)).body.data.quantidade,
  ).toBe(0);
  expect(
    (await como(DA, request(app).get('/api/notificacoes/nao-lidas/quantidade'))).body.data.quantidade,
  ).toBe(anteriores + 1);
});
it('transfere responsabilidade sem alterar a origem e encerra só o vínculo selecionado', async () => {
  const outro = await titular(A, P2);
  await como(DA, request(app).put('/api/gestao/turmas/' + tA + '/responsabilidade'))
    .send({ vinculoId: outro.id, motivo: 'Substituição' })
    .expect(204);
  await como(P2, request(app).get('/api/turmas/' + tA)).expect(200);
  await como(P, request(app).get('/api/turmas/' + tA)).expect(404);
  expect((await db.turma.findUniqueOrThrow({ where: { id: tA } })).professorId).toBe(P);
  const origem = await titular(A, P);
  await como(DA, request(app).patch('/api/gestao/vinculos/' + origem.id + '/encerrar'))
    .send({ motivo: 'Encerramento' })
    .expect(204);
  await como(P, request(app).get('/api/turmas')).expect(403);
  await como(P, request(app).get('/api/turmas/' + tB), B).expect(200);
});
it('audita o provisionamento offline e exige confirmação local antes de liberar o vínculo', async () => {
  const escola = randomUUID(),
    vinculo = randomUUID(),
    lote = randomUUID();
  const arquivo = join(tmpdir(), 'omnia-manifesto-' + randomUUID() + '.json');
  const executar = async (operador: string, data: Record<string, unknown>, senha = senhaDeEnsaio) => {
    await writeFile(
      arquivo,
      JSON.stringify({ instituicao: escola, operador, fonte: 'Atestado fictício', ...data }),
    );
    await promisify(execFile)(
      process.execPath,
      ['--import', 'tsx', 'scripts/provisionar-instituicao.ts', arquivo],
      {
        env: { ...process.env, OMNIA_OPERADOR_SENHA: senha },
        timeout: 15000,
      },
    );
  };
  try {
    const bootstrap = { operacao: 'bootstrap', administrador: DA, nome: 'Ensaio administrativo' };
    await expect(executar(DB, bootstrap, randomUUID())).rejects.toMatchObject({ code: 1 });
    await executar(DB, bootstrap);
    const importar = { operacao: 'importar-vinculo', usuario: P2, vinculo, papel: 'professor' };
    await expect(executar(DB, importar)).rejects.toMatchObject({ code: 1 });
    await executar(DA, importar);
    await como(P2, request(app).get('/api/turmas'), escola).expect(403);
    await como(DA, request(app).patch('/api/gestao/vinculos/' + vinculo + '/confirmar'), escola)
      .send({ motivo: 'Verificação documental fictícia' })
      .expect(204);
    await como(P2, request(app).get('/api/turmas'), escola).expect(200);
    const item = {
      operacao: 'importar-lote',
      lote,
      itens: [{ tabela: 'turma', chave: { id: randomUUID() } }],
    };
    await executar(DA, item);
    await executar(DA, item);
    expect(await db.conciliacao_legado.count({ where: { lote_id: lote } })).toBe(1);
    expect(
      await db.eventos_gestao.count({ where: { instituicao_id: escola, operacao: 'importar-lote' } }),
    ).toBe(1);
  } finally {
    await unlink(arquivo);
    await db.conciliacao_legado.deleteMany({ where: { instituicao_candidata_id: escola } });
    await db.eventos_gestao.deleteMany({ where: { instituicao_id: escola } });
    await db.vinculos_institucionais.deleteMany({ where: { instituicao_id: escola } });
    await db.instituicoes.deleteMany({ where: { id: escola } });
  }
}, 60000);

const rotaFila = '/api/gestao/versoes-pendentes';
const rotaElegiveis = '/api/gestao/psicologos-elegiveis';
async function submeterVersao() {
  const at=(await como(P2,request(app).post('/api/atividades')).send(curriculo).expect(201)).body.data;
  await como(P2,request(app).patch('/api/atividades/'+at.id+'/enviar-curadoria')).send({versaoId:at.versaoId}).expect(200);
  return at.versaoId as string;
}
function atribuir(id:string, ator:string, vinculoId:string, esperada:string|null) {
  return como(ator,request(app).put('/api/gestao/versoes/'+id+'/designacao'))
    .send({vinculoId,esperada,motivo:'Atribuição de ensaio'});
}
it('limita a projeção e verifica conta, vínculo, papel e escola no envio',async()=>{
  const id=await submeterVersao();
  const q=(await titular(A,Q2)).id;
  const fila=(await como(DA,request(app).get(rotaFila)).expect(200)).body.data;
  expect(Object.keys(fila.find((v:{id:string})=>v.id===id)).sort()).toEqual(['id','atividadeId','numero','enviadaEm','titulo','status','esperada','revisor'].sort());
  const equipe=()=>como(DA,request(app).get(rotaElegiveis));
  const opcoes=(await equipe().expect(200)).body.data;
  expect(Object.keys(opcoes.find((v:{id:string})=>v.id===q)).sort()).toEqual(['id','nome']);
  await como(P,request(app).get(rotaElegiveis)).expect(403);
  await atribuir(id,DA,(await titular(B,QB)).id,null).expect(404);
  await atribuir(id,DA,(await titular(A,P2)).id,null).expect(404);
  await db.usuario.update({where:{id:Q2},data:{ativo:false}});
  try {
    expect((await equipe()).body.data.some((v:{id:string})=>v.id===q)).toBe(false);
    await atribuir(id,DA,q,null).expect(404);
  } finally {await db.usuario.update({where:{id:Q2},data:{ativo:true}});}
  expect(await db.designacoes_curadoria.count({where:{versao_id:id}})).toBe(0);
});
it('serializa confirmações concorrentes de dois administradores sem sobrescrita',async()=>{
  const id=await submeterVersao();
  const [um,dois]=await Promise.all([titular(A,Q),titular(A,Q2)]);
    for(const esperada of [null,'substituir']){
      const lido=await observada(id);
      if(esperada===null) expect(lido).toBeNull(); else expect(lido).not.toBeNull();
      const [a,b]=await Promise.all([atribuir(id,DA,um.id,lido),atribuir(id,outroAdmin,dois.id,lido)]);
      expect([a.status,b.status].sort()).toEqual([204,409]);
      await atribuir(id,DA,um.id,lido).expect(409);
      expect(await db.designacoes_curadoria.count({where:{versao_id:id,fim_em:null}})).toBe(1);
    }
    expect(await db.designacoes_curadoria.count({where:{versao_id:id}})).toBe(2);
    expect(await db.eventos_gestao.count({where:{chave_recurso:id,operacao:'designar'}})).toBe(2);

});
it('encerra vínculo concorrente sem reativar designação anterior',async()=>{
  const id=await submeterVersao(), q=(await titular(A,Q2)).id;
  const [a,encerrar]=await Promise.all([atribuir(id,DA,q,null),como(DA,request(app).patch('/api/gestao/vinculos/'+q+'/encerrar')).send({motivo:'Fim do vínculo fictício'})]);
  expect(encerrar.status).toBe(204);
  expect([204,404]).toContain(a.status);
  await atribuir(id,DA,q,await observada(id)).expect(404);
  expect(await db.designacoes_curadoria.count({where:{versao_id:id,fim_em:null}})).toBe(0);
  if(a.status===204){expect(await observada(id)).not.toBeNull();await atribuir(id,DA,(await titular(A,Q)).id,null).expect(409);}
});
