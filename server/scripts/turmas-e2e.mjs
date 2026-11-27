// Apoio exclusivo aos testes locais de interface. Não expõe endpoints administrativos.
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
config({ path: new URL('../.env', import.meta.url) });

function client() {
  const url = new URL(process.env.DATABASE_URL);
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('Fixture permitida apenas no banco local de desenvolvimento.');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
}

export async function verificarRemocao(turmaId, alunoId) {
  const db = client();
  try {
    const matricula = await db.matricula.findUniqueOrThrow({ where: { turmaId_alunoId: { turmaId, alunoId } } });
    return { ativa: matricula.ativa, emAcompanhamento: matricula.emAcompanhamento, alunoExiste: !!await db.usuario.findUnique({ where: { id: alunoId } }) };
  } finally { await db.$disconnect(); }
}

export async function limparTurmaTeste(id, nomeBase) {
  if (!/^E2E Turmas [0-9a-f-]{36}$/.test(nomeBase)) throw new Error('Nome de teste inválido.');
  const db = client();
  try {
    // Exige simultaneamente o ID retornado pela criação, o nome único deste teste
    // e a conta demonstrativa. Não remove turmas do usuário nem contas de alunos.
    await db.turma.deleteMany({ where: { id, nome: { in: [nomeBase, `${nomeBase} editada`] }, professor: { email: 'professor@omnia.example' } } });
  } finally { await db.$disconnect(); }
}
