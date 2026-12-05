// Apoio exclusivo aos testes locais de interface. Não expõe endpoints administrativos.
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

export async function verificarRemocao(turmaId, alunoId) {
  const db = client();
  try {
    const matricula = await db.matricula.findUniqueOrThrow({
      where: { turmaId_alunoId: { turmaId, alunoId } },
    });
    return {
      ativa: matricula.ativa,
      emAcompanhamento: matricula.emAcompanhamento,
      alunoExiste: !!(await db.usuario.findUnique({ where: { id: alunoId } })),
    };
  } finally {
    await db.$disconnect();
  }
}

export async function limparTurmaTeste(id, nomeBase) {
  if (!/^E2E Turmas [0-9a-f-]{36}$/.test(nomeBase)) throw new Error('Nome de teste inválido.');
  const db = client();
  try {
    // Exige simultaneamente o ID retornado pela criação, o nome único deste teste
    // e a conta demonstrativa. Não remove turmas do usuário nem contas de alunos.
    const where = {
      id,
      nome: { in: [nomeBase, nomeBase + ' editada'] },
      professor: { email: 'professor@omnia.example' },
    };
    if (!(await db.turma.count({ where }))) return;
    await db.$transaction([
      db.periodos_matricula.deleteMany({ where: { turma_id: id } }),
      db.responsabilidades_docentes.deleteMany({ where: { turma_id: id } }),
      db.turma.deleteMany({ where }),
    ]);
  } finally {
    await db.$disconnect();
  }
}

export async function escolasNavegacao() {
  const db = client(),
    id = randomUUID(),
    senha = randomUUID(),
    escolas = [randomUUID(), randomUUID()];
  const atividadeId = randomUUID();
  const email = id + '@example.test';
  try {
    const senhaHash = await bcrypt.hash(senha, 4);
    await db.$transaction(async (tx) => {
      await tx.usuario.create({
        data: { id, email, senhaHash, nome: 'Professor multiescola', perfil: 'professor' },
      });
      for (const [indice, escola] of escolas.entries()) {
        await tx.instituicoes.create({ data: { id: escola, nome: 'Escola ' + indice } });
        const vinculo = await tx.vinculos_institucionais.create({
          data: {
            instituicao_id: escola,
            usuario_id: id,
            papel: 'professor',
            confirmado_em: new Date(),
            referencia_fonte: 'E2E',
          },
        });
        if (indice === 0)
          await tx.atividade.create({
            data: {
              id: atividadeId,
              autorId: id,
              instituicao_id: escola,
              autor_vinculo_id: vinculo.id,
              versoes: {
                create: {
                  instituicao_id: escola,
                  numero: 1,
                  status: 'validada',
                  titulo: 'Material de ensaio',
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
        const turma = await tx.turma.create({
          data: {
            instituicao_id: escola,
            professorId: id,
            nome: 'Turma da escola ' + indice,
            serie: '5',
            anoLetivo: 2026,
          },
        });
        await tx.responsabilidades_docentes.create({
          data: {
            instituicao_id: escola,
            vinculo_docente_id: vinculo.id,
            professor_id: id,
            turma_id: turma.id,
          },
        });
      }
    });
    return {
      email,
      atividadeId,
      senha,
      escolas,
      limpar: async () => {
        const banco = client();
        try {
          await banco.$transaction(async (tx) => {
            const where = { instituicao_id: { in: escolas } };
            await tx.atividade.deleteMany({ where: { id: atividadeId, autorId: id } });
            await tx.responsabilidades_docentes.deleteMany({ where });
            await tx.turma.deleteMany({ where });
            await tx.vinculos_institucionais.deleteMany({ where });
            await tx.instituicoes.deleteMany({ where: { id: { in: escolas } } });
            await tx.usuario.delete({ where: { id } });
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
