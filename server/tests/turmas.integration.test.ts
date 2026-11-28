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
const ids = Array.from({ length: 5 }, () => randomUUID());
let professorToken: string;
let outroToken: string;
let alunoToken: string;
let turmaId: string;
let outraTurmaId: string;
beforeAll(async () => {
  const senhaHash = await bcrypt.hash('integracao-turmas-123', 4);
  for (const [index, id] of ids.entries()) {
    await db.usuario.create({
      data: {
        id,
        nome: `Teste turmas ${index}`,
        email: `${id}@example.test`,
        senhaHash,
        perfil: index < 2 ? 'professor' : 'aluno',
        ativo: index !== 4,
      },
    });
  }
  professorToken = (await login(`${ids[0]}@example.test`, 'integracao-turmas-123')).token;
  outroToken = (await login(`${ids[1]}@example.test`, 'integracao-turmas-123')).token;
  alunoToken = (await login(`${ids[2]}@example.test`, 'integracao-turmas-123')).token;
  await escolaFixture(escola, ids);
});
afterAll(async () => {
  await limparEscola(escola);
  // Remove exclusivamente os registros das identidades aleatórias desta execução.
  await db.turma.deleteMany({ where: { professorId: { in: ids } } });
  await db.usuario.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});
describe('Turmas com PostgreSQL real', () => {
  it('exige autenticação, perfil e valida entradas/autoria', async () => {
    expect((await request(app).get('/api/turmas')).status).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/turmas')
          .set('X-Instituicao-Id', escola)
          .auth(alunoToken, { type: 'bearer' })
      ).status,
    ).toBe(403);
    for (const body of [
      { nome: '', serie: '5', anoLetivo: 2026 },
      { nome: 'A', serie: '5', anoLetivo: 1999 },
      { nome: 'A', serie: '5', anoLetivo: 2026, professorId: ids[1] },
    ]) {
      expect(
        (
          await request(app)
            .post('/api/turmas')
            .set('X-Instituicao-Id', escola)
            .auth(professorToken, { type: 'bearer' })
            .send(body)
        ).status,
      ).toBe(400);
    }
    expect(
      (
        await request(app)
          .get('/api/turmas?pageSize=1000')
          .set('X-Instituicao-Id', escola)
          .auth(professorToken, { type: 'bearer' })
      ).status,
    ).toBe(400);
  });
  it('cria, persiste, pagina e impede turma duplicada', async () => {
    const body = { nome: 'Turma A', serie: '5º Ano', anoLetivo: 2026 };
    const created = await request(app)
      .post('/api/turmas')
      .set('X-Instituicao-Id', escola)
      .auth(professorToken, { type: 'bearer' })
      .send(body);
    expect(created.status).toBe(201);
    turmaId = created.body.data.id;
    expect((await db.turma.findUniqueOrThrow({ where: { id: turmaId } })).professorId).toBe(ids[0]);
    expect(
      (
        await request(app)
          .post('/api/turmas')
          .set('X-Instituicao-Id', escola)
          .auth(professorToken, { type: 'bearer' })
          .send(body)
      ).status,
    ).toBe(409);
    const other = await request(app)
      .post('/api/turmas')
      .set('X-Instituicao-Id', escola)
      .auth(professorToken, { type: 'bearer' })
      .send({ ...body, nome: 'Turma B' });
    outraTurmaId = other.body.data.id;
    const list = await request(app)
      .get('/api/turmas?pageSize=1')
      .set('X-Instituicao-Id', escola)
      .auth(professorToken, { type: 'bearer' });
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(2);
    expect(
      (
        await request(app)
          .get('/api/turmas')
          .set('X-Instituicao-Id', escola)
          .auth(outroToken, { type: 'bearer' })
      ).body.data,
    ).toEqual([]);
  });
  it('nega acesso cruzado em leitura, edição, busca, matrícula, remoção e acompanhamento', async () => {
    const base = `/api/turmas/${turmaId}`;
    const denied = [
      request(app).get(base),
      request(app).patch(base).send({ nome: 'Invadida' }),
      request(app).get(`${base}/alunos/disponiveis`),
      request(app).post(`${base}/alunos`).send({ alunoId: ids[2] }),
      request(app).delete(`${base}/alunos/${ids[2]}`),
      request(app).patch(`${base}/alunos/${ids[2]}/acompanhamento`).send({ emAcompanhamento: true }),
    ];
    for (const req of denied)
      expect((await req.set('X-Instituicao-Id', escola).auth(outroToken, { type: 'bearer' })).status).toBe(
        404,
      );
    expect((await db.turma.findUniqueOrThrow({ where: { id: turmaId } })).nome).toBe('Turma A');
  });
  it('edita e oferece apenas alunos ativos sem expor credenciais', async () => {
    const edit = await request(app)
      .patch(`/api/turmas/${turmaId}`)
      .set('X-Instituicao-Id', escola)
      .auth(professorToken, { type: 'bearer' })
      .send({ nome: 'Turma A editada' });
    expect(edit.status).toBe(200);
    const list = await request(app)
      .get(`/api/turmas/${turmaId}/alunos/disponiveis?pageSize=100`)
      .set('X-Instituicao-Id', escola)
      .auth(professorToken, { type: 'bearer' });
    expect(list.status).toBe(200);
    const offered = list.body.data as Array<{ id: string }>;
    expect(offered.some((a) => a.id === ids[2])).toBe(true);
    expect(offered.some((a) => a.id === ids[0] || a.id === ids[4])).toBe(false);
    expect(JSON.stringify(offered)).not.toContain('senhaHash');
    expect(JSON.stringify(offered)).not.toContain('email');
  });
  it('rejeita aluno inválido e torna a matrícula idempotente mesmo em concorrência', async () => {
    for (const alunoId of [ids[0], ids[4], randomUUID()]) {
      expect(
        (
          await request(app)
            .post(`/api/turmas/${turmaId}/alunos`)
            .set('X-Instituicao-Id', escola)
            .auth(professorToken, { type: 'bearer' })
            .send({ alunoId })
        ).status,
      ).toBe(422);
    }
    const results = await Promise.all(
      [1, 2].map(() =>
        request(app)
          .post(`/api/turmas/${turmaId}/alunos`)
          .set('X-Instituicao-Id', escola)
          .auth(professorToken, { type: 'bearer' })
          .send({ alunoId: ids[2] }),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(await db.matricula.count({ where: { turmaId, alunoId: ids[2] } })).toBe(1);
    expect(
      (
        await request(app)
          .get(`/api/turmas/${turmaId}`)
          .set('X-Instituicao-Id', escola)
          .auth(professorToken, { type: 'bearer' })
      ).body.data.quantidadeAlunos,
    ).toBe(1);
  });
  it('separa acompanhamento por matrícula e preserva conta ao remover', async () => {
    await request(app)
      .post(`/api/turmas/${outraTurmaId}/alunos`)
      .set('X-Instituicao-Id', escola)
      .auth(professorToken, { type: 'bearer' })
      .send({ alunoId: ids[2] });
    const base = `/api/turmas/${turmaId}/alunos/${ids[2]}`;
    expect(
      (
        await request(app)
          .patch(`${base}/acompanhamento`)
          .set('X-Instituicao-Id', escola)
          .auth(professorToken, { type: 'bearer' })
          .send({ emAcompanhamento: true })
      ).body.data.aluno.emAcompanhamento,
    ).toBe(true);
    expect(
      (
        await db.matricula.findUniqueOrThrow({
          where: { turmaId_alunoId: { turmaId: outraTurmaId, alunoId: ids[2]! } },
        })
      ).emAcompanhamento,
    ).toBe(false);
    expect(
      (
        await request(app)
          .delete(base)
          .set('X-Instituicao-Id', escola)
          .auth(professorToken, { type: 'bearer' })
      ).status,
    ).toBe(204);
    expect(await db.usuario.findUnique({ where: { id: ids[2] } })).not.toBeNull();
    expect(
      (
        await request(app)
          .patch(`${base}/acompanhamento`)
          .set('X-Instituicao-Id', escola)
          .auth(professorToken, { type: 'bearer' })
          .send({ emAcompanhamento: true })
      ).status,
    ).toBe(404);
    const again = await request(app)
      .post(`/api/turmas/${turmaId}/alunos`)
      .set('X-Instituicao-Id', escola)
      .auth(professorToken, { type: 'bearer' })
      .send({ alunoId: ids[2] });
    expect(again.body.data.alunos[0].emAcompanhamento).toBe(false);
  });
});
