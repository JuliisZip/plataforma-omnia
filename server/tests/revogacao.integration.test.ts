import { escolaFixture, limparEscola, titular, designar, prepararTurma } from './escola.fixture.js';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { login } from '../src/modules/auth/auth.service.js';

const banco = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(banco.hostname) || !banco.pathname.endsWith('_test')) {
  throw new Error('Use PostgreSQL local exclusivo de testes.');
}
const escola = randomUUID();
const app = createApp();
const professor = randomUUID(),
  aluno = randomUUID(),
  colega = randomUUID();
const ids = [professor, aluno, colega];
const tokens = new Map<string, string>();
const como = (id: string, req: request.Test) =>
  req.set('X-Instituicao-Id', escola).auth(tokens.get(id)!, { type: 'bearer' });
let turmaId: string, atividadeId: string, versaoId: string;

beforeAll(async () => {
  const senha = randomUUID(),
    senhaHash = await bcrypt.hash(senha, 4);
  for (const id of ids) {
    const email = id + '@example.test';
    await db.usuario.create({
      data: {
        id,
        email,
        nome: 'Participante fictício',
        senhaHash,
        perfil: id === professor ? 'professor' : 'aluno',
      },
    });
    tokens.set(id, (await login(email, senha)).token);
  }
  await escolaFixture(escola, ids);
});
beforeEach(async () => {
  const turma = await db.turma.create({
    data: {
      professorId: professor,
      nome: randomUUID(),
      serie: '5',
      anoLetivo: 2026,
      matriculas: { create: [aluno, colega].map((alunoId) => ({ alunoId })) },
    },
  });
  turmaId = turma.id;
  await prepararTurma(escola, turmaId, professor, [aluno, colega]);
  const atividade = await db.atividade.create({
    data: {
      autorId: professor,
      instituicao_id: escola,
      autor_vinculo_id: (await titular(escola, professor)).id,
      versoes: {
        create: {
          instituicao_id: escola,
          numero: 1,
          titulo: 'Comparação',
          disciplina: 'Ciências',
          nivelEnsino: '5',
          tempoEstimadoMinutos: 10,
          atipicidade: 'geral',
          descricao: 'Comparar formas',
          objetivosAprendizagem: ['Observar'],
          instrucoesAplicacao: ['Comparar'],
          adaptacoesPropostas: [],
          status: 'validada',
        },
      },
    },
    include: { versoes: true },
  });
  atividadeId = atividade.id;
  versaoId = atividade.versoes[0]!.id;
});
afterAll(async () => {
  await limparEscola(escola);
  await db.aplicacao.deleteMany({ where: { professorId: professor } });
  await db.atividade.deleteMany({ where: { autorId: professor } });
  await db.turma.deleteMany({ where: { professorId: professor } });
  await db.usuario.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

function distribuir(alunosIds = [aluno, colega]) {
  return como(professor, request(app).post('/api/aplicacoes')).send({
    turmaId,
    versaoId,
    atividadeId,
    alunosIds,
    tipoDestinatario: 'alunos_especificos',
    dataInicio: new Date(Date.now() - 60000),
    dataEncerramento: new Date(Date.now() + 3600000),
  });
}
const rota = () => '/api/aluno/atividades/' + atividadeId;
const remover = () => como(professor, request(app).delete('/api/turmas/' + turmaId + '/alunos/' + aluno));
const painel = () => como(aluno, request(app).get('/api/aluno/painel'));
const feedback = { sentimento: 'bem', nivelAjuda: 'um_pouco', recursosAjudaram: [] };
async function historico(aplicacaoId: string) {
  const where = { aplicacaoId_alunoId: { aplicacaoId, alunoId: aluno } };
  return Promise.all([
    db.respostaAtividade.findUniqueOrThrow({ where }),
    db.progressoAtividade.findUniqueOrThrow({ where }),
    db.feedbackAtividade.findUniqueOrThrow({ where }),
  ]);
}

describe('Revogação da distribuição individual', () => {
  it('encerra operações com sessão aberta e preserva o trabalho e o acesso do colega', async () => {
    const dist = await distribuir().expect(201);
    const base = rota();
    await como(aluno, request(app).put(base + '/resposta'))
      .send({ texto: 'Duas formas' })
      .expect(200);
    await como(aluno, request(app).patch(base + '/concluir')).expect(200);
    await como(aluno, request(app).post(base + '/feedback'))
      .send(feedback)
      .expect(201);
    const antes = await historico(dist.body.data.id);
    await remover().expect(204);
    expect((await painel().expect(200)).body.data.atividades).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ atividadeId })]),
    );
    for (const req of [
      request(app).get(base),
      request(app).get(base + '/resposta'),
      request(app).get(base + '/feedback'),
      request(app).post(base + '/iniciar'),
      request(app)
        .patch(base + '/progresso')
        .send({ passoAtual: 1, totalPassos: 1 }),
      request(app).patch(base + '/concluir'),
      request(app)
        .put(base + '/resposta')
        .send({ texto: 'Depois' }),
      request(app).patch(base + '/resposta/finalizar'),
      request(app)
        .post(base + '/feedback')
        .send(feedback),
    ]) {
      await como(aluno, req).expect(404);
    }
    expect(await historico(dist.body.data.id)).toEqual(antes);
    await como(colega, request(app).get(base)).expect(200);
    expect(await db.aplicacaoAluno.count({ where: { aplicacaoId: dist.body.data.id } })).toBe(2);
  });

  it('rematrícula mantém a revogação e uma nova distribuição cria um direito independente', async () => {
    const anterior = (await distribuir().expect(201)).body.data.id;
    await remover().expect(204);
    const where = { aplicacaoId_alunoId: { aplicacaoId: anterior, alunoId: aluno } };
    const encerrado = await db.aplicacaoAluno.findUniqueOrThrow({ where });
    expect(encerrado.revogadoEm).toBeInstanceOf(Date);
    await como(professor, request(app).post('/api/turmas/' + turmaId + '/alunos'))
      .send({ alunoId: aluno })
      .expect(200);
    await como(aluno, request(app).get(rota())).expect(404);
    const nova = (await distribuir([aluno]).expect(201)).body.data.id;
    const itens = (await painel()).body.data.atividades.filter(
      (a: { atividadeId: string }) => a.atividadeId === atividadeId,
    );
    expect(itens.map((a: { aplicacaoId: string }) => a.aplicacaoId)).toEqual([nova]);
    await como(aluno, request(app).post(rota() + '/iniciar')).expect(200);
    expect(await db.aplicacaoAluno.findUnique({ where })).toEqual(encerrado);
  });

  it('preserva a distribuição do mesmo aluno em outra turma', async () => {
    const primeiraTurma = turmaId;
    await distribuir([aluno]).expect(201);
    const outra = await db.turma.create({
      data: {
        professorId: professor,
        nome: randomUUID(),
        serie: '5',
        anoLetivo: 2026,
        matriculas: { create: { alunoId: aluno } },
      },
    });
    turmaId = outra.id;
    await prepararTurma(escola, turmaId, professor, [aluno]);
    const nova = (await distribuir([aluno]).expect(201)).body.data.id;
    turmaId = primeiraTurma;
    await remover().expect(204);
    const itens = (await painel().expect(200)).body.data.atividades.filter(
      (a: { atividadeId: string }) => a.atividadeId === atividadeId,
    );
    expect(itens.map((a: { aplicacaoId: string }) => a.aplicacaoId)).toEqual([nova]);
    await como(aluno, request(app).put(rota() + '/resposta'))
      .send({ texto: 'Outra turma' })
      .expect(200);
    expect(await db.respostaAtividade.count({ where: { aplicacaoId: nova, alunoId: aluno } })).toBe(1);
  });

  it('ordena distribuição e execução já em espera atrás da desvinculação', async () => {
    const anterior = (await distribuir().expect(201)).body.data.id;
    // A barreira usa outro cliente/transação do pool. Só prossegue após observar
    // o UPDATE real da rota esperando pelo lock no PostgreSQL.
    let remocao!: Promise<request.Response>,
      envio!: Promise<request.Response>,
      escrita!: Promise<request.Response>;
    await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL stats_fetch_consistency = 'none'`;
        const [holder] = await tx.$queryRaw<
          { pid: number }[]
        >`SELECT pg_backend_pid() AS pid FROM turma_alunos
        WHERE turma_id = ${turmaId}::uuid AND aluno_id = ${aluno}::uuid FOR UPDATE`;
        remocao = remover().then((r) => r);
        async function bloqueados() {
          const [r] = await tx.$queryRaw<{ n: number }[]>`WITH RECURSIVE espera(pid) AS (
 SELECT ${holder!.pid}::int
 UNION
 SELECT l.pid FROM espera e JOIN (SELECT DISTINCT pid FROM pg_locks WHERE NOT granted) l ON e.pid=ANY(pg_blocking_pids(l.pid))
 ) SELECT (count(*)-1)::int AS n FROM espera`;
          return r!.n;
        }
        async function aguardar(n: number) {
          const limite = Date.now() + 3500;
          while ((await bloqueados()) < n) {
            if (Date.now() > limite) throw new Error('A barreira de concorrência não foi atingida');
            await delay(15);
          }
        }
        await aguardar(1);
        envio = distribuir([aluno]).then((r) => r);
        escrita = como(aluno, request(app).put(rota() + '/resposta'))
          .send({ texto: 'Concorrente' })
          .then((r) => r);
        await aguardar(3);
      },
      { timeout: 10000 },
    );
    const resultados = await Promise.all([remocao, envio, escrita]);
    expect(resultados.map((r) => r.status)).toEqual([204, 422, 404]);
    expect(await db.aplicacao.count({ where: { turmaId } })).toBe(1);
    expect(await db.respostaAtividade.count({ where: { aplicacaoId: anterior } })).toBe(0);
  }, 15000);
});
