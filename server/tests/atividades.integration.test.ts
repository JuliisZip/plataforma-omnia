import { escolaFixture, limparEscola, titular, designar, prepararTurma } from './escola.fixture.js';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { login } from '../src/modules/auth/auth.service.js';

if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test'))
  throw new Error('Use um banco terminado em _test.');
const escola = randomUUID();
const app = createApp();
const ids = Array.from({ length: 4 }, () => randomUUID());
const tokens: string[] = [];
const content = {
  titulo: 'Atividade de integração',
  disciplina: 'Ciências',
  nivelEnsino: '5º Ano',
  tempoEstimadoMinutos: 30,
  atipicidade: 'tea',
  descricao: 'Descrição original',
  objetivosAprendizagem: ['Observar'],
  instrucoesAplicacao: ['Comparar as imagens'],
  adaptacoesPropostas: ['Apoio visual'],
};
const criteria = ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes'];
const review = (versaoId: string, count = 5) => ({
  versaoId,
  avaliacoesCriterios: criteria.map((criterioId, i) => ({
    criterioId,
    atendido: i < count,
    parecer: 'Parecer justificado',
  })),
});
const auth = (req: request.Test, actor = 0) =>
  req.set('X-Instituicao-Id', escola).auth(tokens[actor]!, { type: 'bearer' });
async function create() {
  const r = await auth(request(app).post('/api/atividades')).send(content);
  expect(r.status).toBe(201);
  return r.body.data as { id: string; versaoId: string };
}
async function submit(a: { id: string; versaoId: string }) {
  expect(
    (
      await auth(request(app).patch(`/api/atividades/${a.id}/enviar-curadoria`)).send({
        versaoId: a.versaoId,
      })
    ).status,
  ).toBe(200);
  await designar(escola, a.versaoId, ids[2]!);
}
beforeAll(async () => {
  const senhaHash = await bcrypt.hash('integracao-atividades-123', 4);
  for (const [index, id] of ids.entries()) {
    await db.usuario.create({
      data: {
        id,
        nome: `Teste atividades ${index}`,
        email: `${id}@example.test`,
        senhaHash,
        perfil: index < 2 ? 'professor' : index === 2 ? 'psicologo' : 'aluno',
      },
    });
    tokens.push((await login(`${id}@example.test`, 'integracao-atividades-123')).token);
  }
  await escolaFixture(escola, ids);
});
afterAll(async () => {
  await limparEscola(escola);
  // Cascatas removem apenas versões e pareceres das atividades desta execução.
  await db.atividade.deleteMany({ where: { autorId: { in: ids } } });
  await db.usuario.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});
describe('Atividades versionadas e curadoria com PostgreSQL real', () => {
  it('valida autenticação, perfis e autoria, sem expor rascunhos', async () => {
    expect((await request(app).get('/api/atividades')).status).toBe(401);
    expect((await auth(request(app).get('/api/atividades'), 3)).status).toBe(403);
    expect((await auth(request(app).post('/api/atividades'), 2).send(content)).status).toBe(403);
    expect(
      (await auth(request(app).post('/api/atividades')).send({ ...content, autorId: ids[1] })).status,
    ).toBe(400);
    expect(
      (await auth(request(app).post('/api/atividades')).send({ ...content, tempoEstimadoMinutos: 0 })).status,
    ).toBe(400);
    const a = await create();
    const base = `/api/atividades/${a.id}`;
    for (const req of [
      request(app).get(base),
      request(app).get(`${base}/versoes`),
      request(app).get(`${base}/ajustes-pendentes`),
      request(app)
        .patch(base)
        .send({ ...content, versaoId: a.versaoId }),
      request(app).patch(`${base}/enviar-curadoria`).send({ versaoId: a.versaoId }),
    ]) {
      expect((await auth(req, 1)).status).toBe(404);
    }
    expect((await auth(request(app).get(base), 2)).status).toBe(404);
    expect((await auth(request(app).get('/api/atividades'), 1)).body.data).toEqual([]);
    expect((await auth(request(app).get('/api/curadoria/fila'))).status).toBe(403);
    await submit(a);
    expect((await auth(request(app).get(base), 2)).status).toBe(200);
    expect(
      (await auth(request(app).post(`/api/curadoria/${a.id}/aprovar`)).send(review(a.versaoId))).status,
    ).toBe(403);
  });
  it('exige estado válido, versão atual e cinco critérios distintos', async () => {
    const a = await create();
    const base = `/api/curadoria/${a.id}`;
    expect((await auth(request(app).post(`${base}/aprovar`), 2).send(review(a.versaoId))).status).toBe(404);
    await submit(a);
    expect(
      (await auth(request(app).patch(`/api/atividades/${a.id}`)).send({ ...content, versaoId: a.versaoId }))
        .status,
    ).toBe(409);
    expect((await auth(request(app).post(`${base}/aprovar`), 2).send(review(randomUUID()))).status).toBe(409);
    expect((await auth(request(app).post(`${base}/aprovar`), 2).send(review(a.versaoId, 4))).status).toBe(
      422,
    );
    const malformed = review(a.versaoId);
    malformed.avaliacoesCriterios[4] = malformed.avaliacoesCriterios[0]!;
    expect((await auth(request(app).post(`${base}/aprovar`), 2).send(malformed)).status).toBe(400);
    expect(
      (
        await auth(request(app).post(`${base}/aprovar`), 2).send({
          ...review(a.versaoId),
          versaoId: undefined,
        })
      ).status,
    ).toBe(400);
    expect(await db.curadoria.count({ where: { versaoId: a.versaoId } })).toBe(0);
  });
  it('aceita uma única decisão concorrente e preserva aprovação ao editar', async () => {
    const a = await create();
    await submit(a);
    const results = await Promise.all(
      [1, 2].map(() => auth(request(app).post(`/api/curadoria/${a.id}/aprovar`), 2).send(review(a.versaoId))),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.curadoria.count({ where: { versaoId: a.versaoId } })).toBe(1);
    const edited = await auth(request(app).patch(`/api/atividades/${a.id}`)).send({
      ...content,
      titulo: 'Nova proposta',
      versaoId: a.versaoId,
    });
    expect(edited.status).toBe(200);
    expect(edited.body.data).toMatchObject({ status: 'rascunho', numeroVersao: 2, titulo: 'Nova proposta' });
    expect(edited.body.data.validadaPor).toBeUndefined();
    const versions = await auth(request(app).get(`/api/atividades/${a.id}/versoes`));
    expect(versions.body.data).toHaveLength(2);
    expect(versions.body.data[1]).toMatchObject({
      status: 'validada',
      titulo: content.titulo,
      versaoId: a.versaoId,
    });
    expect(
      (await auth(request(app).get(`/api/curadoria/historico?atividadeId=${a.id}`), 1)).body.data,
    ).toEqual([]);
    expect(
      (
        await auth(request(app).patch(`/api/atividades/${a.id}/enviar-curadoria`)).send({
          versaoId: a.versaoId,
        })
      ).status,
    ).toBe(409);
    await submit({ id: a.id, versaoId: edited.body.data.versaoId });
    expect(
      (await auth(request(app).post(`/api/curadoria/${a.id}/aprovar`), 2).send(review(a.versaoId))).status,
    ).toBe(409);
  });
  it('exige respostas às pendências e cria versão com histórico intacto', async () => {
    const a = await create();
    await submit(a);
    expect(
      (
        await auth(request(app).post(`/api/curadoria/${a.id}/solicitar-ajustes`), 2).send(
          review(a.versaoId, 4),
        )
      ).status,
    ).toBe(200);
    const pending = await auth(request(app).get(`/api/atividades/${a.id}/ajustes-pendentes`));
    expect(pending.body.data.criteriosPendentes).toHaveLength(1);
    const payload = {
      versaoId: a.versaoId,
      respostasAjustes: [{ criterioId: 'perfil', resposta: 'Corrigido' }],
      conteudoAtualizado: {
        descricao: 'Descrição revisada',
        objetivosAprendizagem: ['Comparar'],
        instrucoesAplicacao: ['Seguir apoio visual'],
      },
    };
    expect((await auth(request(app).post(`/api/atividades/${a.id}/reenviar`)).send(payload)).status).toBe(
      400,
    );
    payload.respostasAjustes[0]!.criterioId = 'adaptacoes';
    const revised = await auth(request(app).post(`/api/atividades/${a.id}/reenviar`)).send(payload);
    expect(revised.status).toBe(200);
    await designar(escola, revised.body.data.versaoId, ids[2]!);
    expect(revised.body.data).toMatchObject({
      numeroVersao: 2,
      status: 'em_analise',
      descricao: 'Descrição revisada',
    });
    expect((await auth(request(app).post(`/api/atividades/${a.id}/reenviar`)).send(payload)).status).toBe(
      409,
    );
    const view = await auth(request(app).get(`/api/curadoria/atividades/${a.id}`), 2);
    expect(view.body.data.historicoRevisoes[0].avaliacoesCriterios[4].respostaProfessor).toBe('Corrigido');
    expect((await db.atividadeVersao.findUniqueOrThrow({ where: { id: a.versaoId } })).descricao).toBe(
      content.descricao,
    );
    expect(
      JSON.stringify(
        (await db.curadoria.findUniqueOrThrow({ where: { versaoId: a.versaoId } })).avaliacoesCriterios,
      ),
    ).not.toContain('respostaProfessor');
    expect(
      (
        await auth(request(app).post(`/api/curadoria/${a.id}/aprovar`), 2).send(
          review(revised.body.data.versaoId),
        )
      ).status,
    ).toBe(200);
    expect(
      (await auth(request(app).get(`/api/curadoria/historico?atividadeId=${a.id}`))).body.data,
    ).toHaveLength(2);
  });
  it('notifica somente o professor autor sobre cada decisão da curadoria', async () => {
    for (const [rota, count, tipo] of [
      ['aprovar', 5, 'atividade_aprovada'],
      ['recusar', 0, 'atividade_recusada'],
      ['solicitar-ajustes', 4, 'ajustes_solicitados'],
    ] as const) {
      const a = await create();
      await submit(a);
      const antes = await auth(request(app).get('/api/notificacoes/nao-lidas/quantidade'));
      expect(antes.status).toBe(200);
      const decidir = () => auth(request(app).post(`/api/curadoria/${a.id}/${rota}`), 2).send(review(a.versaoId, count));
      expect((await decidir()).status).toBe(200);
      expect((await decidir()).status).toBe(409);
      const lista = await auth(request(app).get('/api/notificacoes'));
      expect(lista.status).toBe(200);
      const avisos = lista.body.data.filter((n: { atividadeId?: string }) => n.atividadeId === a.id);
      expect(avisos).toHaveLength(1);
      expect(avisos[0]).toMatchObject({ tipo, atividadeId: a.id, lida: false, perfilDestino: 'professor' });
      const depois = await auth(request(app).get('/api/notificacoes/nao-lidas/quantidade'));
      expect(depois.body.data.quantidade).toBe(antes.body.data.quantidade + 1);
      for (const actor of [1, 2, 3]) {
        const outra = await auth(request(app).get('/api/notificacoes'), actor);
        expect(outra.status).toBe(200);
        expect(outra.body.data.filter((n: { atividadeId?: string }) => n.atividadeId === a.id)).toEqual([]);
      }
      expect((await auth(request(app).patch(`/api/notificacoes/${avisos[0].id}/lida`))).status).toBe(200);
    }
  });
  it('recusa com cinco critérios não atendidos e permite nova proposta', async () => {
    const a = await create();
    await submit(a);
    expect(
      (await auth(request(app).post(`/api/curadoria/${a.id}/recusar`), 2).send(review(a.versaoId, 0))).status,
    ).toBe(200);
    const edited = await auth(request(app).patch(`/api/atividades/${a.id}`)).send({
      ...content,
      versaoId: a.versaoId,
    });
    expect(edited.body.data.status).toBe('rascunho');
    expect((await db.atividadeVersao.findUniqueOrThrow({ where: { id: a.versaoId } })).status).toBe(
      'recusada',
    );
  });
});
