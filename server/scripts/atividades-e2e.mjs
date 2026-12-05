// Limpeza restrita aos registros criados pelo teste de interface.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
config({ path: new URL('../.env', import.meta.url) });
function bancoLocal() {
  const url = new URL(process.env.DATABASE_URL);
  if (process.env.NODE_ENV !== 'test' || !url.pathname.endsWith('_test') || !['localhost', '127.0.0.1'].includes(url.hostname))
    throw new Error('Fixture permitida apenas para teste local identificado.');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
}

// A página identifica somente os cookies emitidos para o contexto isolado do teste.
export async function limparSessoesTeste(hashes) {
  const db = bancoLocal();
  try {
    const where = {
      tokenHash: { in: hashes },
      usuario: {
        email: { in: ['aluno@omnia.example', 'professor@omnia.example', 'psicologo@omnia.example'] },
      },
    };
    await db.sessao.deleteMany({ where });
    assert.equal(await db.sessao.count({ where }), 0);
  } finally {
    await db.$disconnect();
  }
}

export async function conferirPersistencia(atividadeId, id, titulo, texto, comentario) {
  const db = bancoLocal();
  try {
    const app = await db.aplicacao.findUniqueOrThrow({
      where: { id },
      include: {
        versao: true,
        turma: true,
        alunos: { include: { aluno: { select: { email: true } } } },
        progressos: true,
        respostas: true,
        feedbacks: true,
      },
    });
    assert.equal(app.versao.atividadeId, atividadeId);
    assert.equal(app.versao.status, 'validada');
    assert.equal(app.versao.titulo, titulo);
    assert.equal(app.turma.nome, 'Turma demonstração');
    assert.deepEqual(
      app.alunos.map((a) => a.aluno.email),
      ['aluno@omnia.example'],
    );
    assert.deepEqual(
      app.progressos.map((p) => [p.passoAtual, p.status]),
      [[2, 'concluida']],
    );
    assert.deepEqual(
      app.respostas.map((r) => [r.texto, r.finalizada]),
      [[texto, true]],
    );
    assert.deepEqual(
      app.feedbacks.map((f) => [f.sentimento, f.nivelAjuda, f.recursosAjudaram, f.comentario]),
      [['muito_bem', 'um_pouco', ['etapas_separadas'], comentario]],
    );
    assert.equal(
      await db.notificacao.count({ where: { atividadeId, usuarioId: app.alunos[0].alunoId, lida: true } }),
      1,
    );
  } finally {
    await db.$disconnect();
  }
}

export async function limparAtividadeTeste(id, titulo) {
  assert.match(titulo, /^E2E Atividade [0-9a-f-]{36}$/);
  const db = bancoLocal();
  try {
    const activity = await db.atividade.findFirst({
      where: { id, autor: { email: 'professor@omnia.example' }, versoes: { some: { numero: 1, titulo } } },
      select: { id: true },
    });
    assert.ok(activity, 'A atividade deve pertencer à execução atual.');
    const versions = await db.atividadeVersao.findMany({ where: { atividadeId: id }, select: { id: true } });
    const apps = await db.aplicacao.findMany({
      where: { versao: { atividadeId: id } },
      select: { id: true },
    });
    await db.$transaction([
      db.notificacao.deleteMany({ where: { atividadeId: id, usuario: { email: 'aluno@omnia.example' } } }),
      db.aplicacao.deleteMany({
        where: {
          versaoId: { in: versions.map((v) => v.id) },
          professor: { email: 'professor@omnia.example' },
        },
      }),
      db.curadoria.deleteMany({ where: { versaoId: { in: versions.map((v) => v.id) } } }),
      db.designacoes_curadoria.deleteMany({ where: { versao_id: { in: versions.map((v) => v.id) } } }),
      db.atividade.deleteMany({
        where: { id, autor: { email: 'professor@omnia.example' }, versoes: { some: { numero: 1, titulo } } },
      }),
    ]);
    const aplicacaoId = { in: apps.map((a) => a.id) };
    const versaoId = { in: versions.map((v) => v.id) };
    const restantes = await Promise.all([
      db.atividade.count({ where: { id } }),
      db.atividadeVersao.count({ where: { atividadeId: id } }),
      db.curadoria.count({ where: { versaoId } }),
      db.aplicacao.count({ where: { versaoId } }),
      db.aplicacaoAluno.count({ where: { aplicacaoId } }),
      db.progressoAtividade.count({ where: { aplicacaoId } }),
      db.respostaAtividade.count({ where: { aplicacaoId } }),
      db.feedbackAtividade.count({ where: { aplicacaoId } }),
      db.notificacao.count({ where: { atividadeId: id } }),
    ]);
    assert.ok(
      restantes.every((n) => n === 0),
      'Restaram registros vinculados ao teste.',
    );
    console.log('Limpeza verificada no banco para %s: zero registros vinculados.', id);
  } finally {
    await db.$disconnect();
  }
}

export async function prepararRevisorAdicional() {
  const db = bancoLocal();
  try {
    return await db.$transaction(async tx => {
      const origem = await tx.vinculos_institucionais.findFirstOrThrow({
        where: {usuarios_vinculos_institucionais_usuario_id_papelTousuarios:{email:'psicologo@omnia.example'},fim_em:null},
        select: {instituicao_id:true},
      });
      const conta = await tx.usuario.create({data:{
        nome:'Revisor auxiliar fictício',email:randomUUID()+'@example.test',senhaHash:'sem login de ensaio',perfil:'psicologo',
      }});
      const vinculo = await tx.vinculos_institucionais.create({data:{
        instituicao_id:origem.instituicao_id,usuario_id:conta.id,papel:'psicologo',confirmado_em:new Date(),referencia_fonte:'fixture administrativa',
      }});
      return {pessoa:conta.id,vinculo:vinculo.id};
    });
  } finally {await db.$disconnect();}
}
export async function limparRevisorAdicional(revisor) {
  const db=bancoLocal();
  try {await db.$transaction([
    db.vinculos_institucionais.delete({where:{id:revisor.vinculo}}),
    db.usuario.delete({where:{id:revisor.pessoa}}),
  ]);} finally {await db.$disconnect();}
}