import { randomUUID } from 'node:crypto';
import { db } from '../src/shared/database.js';

export async function escolaFixture(id: string, usuarios: string[]) {
  await db.instituicoes.create({ data: { id, nome: 'Escola de teste' } });
  const admin = await db.usuario.create({
    data: {
      nome: 'Coordenação fictícia',
      email: randomUUID() + '@example.test',
      senhaHash: 'inutilizavel',
      perfil: 'admin',
    },
  });
  for (const u of await db.usuario.findMany({ where: { id: { in: [...usuarios, admin.id] } } })) {
    await db.vinculos_institucionais.create({
      data: {
        instituicao_id: id,
        usuario_id: u.id,
        papel: u.perfil,
        referencia_fonte: 'fixture',
        confirmado_em: new Date(),
      },
    });
  }
  return admin.id;
}
export async function titular(escola: string, usuario: string) {
  return db.vinculos_institucionais.findFirstOrThrow({
    where: { instituicao_id: escola, usuario_id: usuario },
  });
}
export async function designar(escola: string, versao: string, psi: string) {
  const q = await titular(escola, psi),
    d = await db.vinculos_institucionais.findFirstOrThrow({
      where: { instituicao_id: escola, papel: 'admin' },
    });
  await db.designacoes_curadoria.create({
    data: {
      instituicao_id: escola,
      versao_id: versao,
      vinculo_psicologo_id: q.id,
      psicologo_id: psi,
      designado_por_vinculo_id: d.id,
    },
  });
}
export async function prepararTurma(escola: string, turma: string, p: string, alunos: string[]) {
  await db.turma.update({ where: { id: turma }, data: { instituicao_id: escola } });
  const docente = await titular(escola, p);
  await db.responsabilidades_docentes.create({
    data: { instituicao_id: escola, turma_id: turma, vinculo_docente_id: docente.id, professor_id: p },
  });
  for (const aluno of alunos) {
    const v = await titular(escola, aluno);
    await db.periodos_matricula.create({
      data: { instituicao_id: escola, turma_id: turma, vinculo_discente_id: v.id, aluno_id: aluno },
    });
  }
}
export async function limparEscola(escola: string) {
  const where = { instituicao_id: escola };
  const admin = await db.vinculos_institucionais.findFirst({ where: { ...where, papel: 'admin' } });
  await db.notificacao.deleteMany({ where });
  await db.aplicacao.deleteMany({ where });
  await db.curadoria.deleteMany({ where });
  await db.designacoes_curadoria.deleteMany({ where });
  await db.atividade.deleteMany({ where });
  await db.periodos_matricula.deleteMany({ where });
  await db.responsabilidades_docentes.deleteMany({ where });
  await db.turma.deleteMany({ where });
  await db.eventos_gestao.deleteMany({ where });
  await db.conciliacao_legado.deleteMany({ where: { instituicao_candidata_id: escola } });
  await db.vinculos_institucionais.deleteMany({ where });
  await db.instituicoes.deleteMany({ where: { id: escola } });
  if (admin) await db.usuario.deleteMany({ where: { id: admin.usuario_id } });
}
