// Apoio exclusivo aos testes locais de interface. Não expõe endpoints administrativos.
// Cria uma escola fictícia com professor, aluno matriculado, turma e uma atividade validada,
// para distribuir a mesma atividade mais de uma vez pela interface.
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
config({ path: new URL('../.env', import.meta.url) });

function client() {
  const url = new URL(process.env.DATABASE_URL);
  if (
    process.env.NODE_ENV !== 'test' ||
    !url.pathname.endsWith('_test') ||
    !['localhost', '127.0.0.1'].includes(url.hostname)
  ) {
    throw new Error('Fixture permitida apenas no banco local de desenvolvimento.');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
}

export async function distribuicaoE2E() {
  const db = client();
  const escola = randomUUID(),
    professorId = randomUUID(),
    alunoId = randomUUID(),
    atividadeId = randomUUID(),
    turmaId = randomUUID();
  const senhaProfessor = randomUUID(),
    senhaAluno = randomUUID();
  const tituloAtividade = 'Atividade de ensaio ' + randomUUID();
  const [hashProfessor, hashAluno] = await Promise.all([
    bcrypt.hash(senhaProfessor, 4),
    bcrypt.hash(senhaAluno, 4),
  ]);
  try {
    await db.$transaction(async (tx) => {
      await tx.instituicoes.create({ data: { id: escola, nome: 'Escola de ensaio' } });
      await tx.usuario.create({
        data: {
          id: professorId,
          email: professorId + '@example.test',
          senhaHash: hashProfessor,
          nome: 'Professor de ensaio',
          perfil: 'professor',
        },
      });
      await tx.usuario.create({
        data: {
          id: alunoId,
          email: alunoId + '@example.test',
          senhaHash: hashAluno,
          nome: 'Aluno de ensaio',
          perfil: 'aluno',
        },
      });
      const vinculo = (usuario_id, papel) =>
        tx.vinculos_institucionais.create({
          data: {
            instituicao_id: escola,
            usuario_id,
            papel,
            confirmado_em: new Date(),
            referencia_fonte: 'E2E',
          },
        });
      const docente = await vinculo(professorId, 'professor');
      const discente = await vinculo(alunoId, 'aluno');
      await tx.atividade.create({
        data: {
          id: atividadeId,
          autorId: professorId,
          instituicao_id: escola,
          autor_vinculo_id: docente.id,
          versoes: {
            create: {
              instituicao_id: escola,
              numero: 1,
              status: 'validada',
              titulo: tituloAtividade,
              disciplina: 'Arte',
              nivelEnsino: '5',
              tempoEstimadoMinutos: 5,
              atipicidade: 'geral',
              descricao: 'Exercício',
              instrucoesAplicacao: ['Escrever'],
              objetivosAprendizagem: ['Observar'],
              adaptacoesPropostas: [],
            },
          },
        },
      });
      await tx.turma.create({
        data: {
          id: turmaId,
          instituicao_id: escola,
          professorId,
          nome: 'Turma de ensaio',
          serie: '5',
          anoLetivo: 2026,
        },
      });
      await tx.responsabilidades_docentes.create({
        data: {
          instituicao_id: escola,
          vinculo_docente_id: docente.id,
          professor_id: professorId,
          turma_id: turmaId,
        },
      });
      // A distribuição exige a matrícula ativa e o período de matrícula vigente.
      await tx.matricula.create({ data: { turmaId, alunoId } });
      await tx.periodos_matricula.create({
        data: {
          instituicao_id: escola,
          turma_id: turmaId,
          vinculo_discente_id: discente.id,
          aluno_id: alunoId,
        },
      });
    });
    return {
      atividadeId,
      tituloAtividade,
      professor: { email: professorId + '@example.test', senha: senhaProfessor },
      aluno: { email: alunoId + '@example.test', senha: senhaAluno },
      limpar: async () => {
        const banco = client();
        try {
          const where = { instituicao_id: escola };
          await banco.$transaction(async (tx) => {
            await tx.notificacao.deleteMany({ where });
            await tx.aplicacao.deleteMany({ where });
            await tx.atividade.deleteMany({ where: { id: atividadeId, autorId: professorId } });
            await tx.periodos_matricula.deleteMany({ where });
            await tx.responsabilidades_docentes.deleteMany({ where });
            await tx.turma.deleteMany({ where }); // a matrícula cai em cascata
            await tx.vinculos_institucionais.deleteMany({ where });
            await tx.instituicoes.deleteMany({ where: { id: escola } });
            await tx.usuario.deleteMany({ where: { id: { in: [professorId, alunoId] } } }); // sessões em cascata
          });
        } finally {
          await banco.$disconnect();
        }
      },
    };
  } finally {
    await db.$disconnect();
  }
}
