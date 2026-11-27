import 'dotenv/config';
import { PrismaClient, Perfil } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

// Provisiona contas fictícias dos quatro perfis para desenvolvimento.
// A senha vem do ambiente e não é armazenada em texto no código ou no banco.
if (process.env.NODE_ENV === 'production') throw new Error('Seed demonstrativo bloqueado em produção.');
const senha = process.env.SEED_PASSWORD;
if (!senha || senha.length < 12 || Buffer.byteLength(senha) > 72) throw new Error('Configure SEED_PASSWORD (12 caracteres a 72 bytes).');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const senhaHash = await bcrypt.hash(senha, 12);
  for (const perfil of Object.values(Perfil)) {
    await db.usuario.upsert({
      where: { email: `${perfil}@omnia.example` },
      update: {}, // Reexecutar não redefine senhas nem privilégios de contas existentes.
      create: { nome: `Demo ${perfil}`, email: `${perfil}@omnia.example`, perfil, senhaHash },
    });
  }
  const professor = await db.usuario.findUniqueOrThrow({ where: { email: 'professor@omnia.example' } });
  const aluno = await db.usuario.findUniqueOrThrow({ where: { email: 'aluno@omnia.example' } });
  if (professor.perfil !== 'professor' || aluno.perfil !== 'aluno') throw new Error('Perfis das contas de demonstração incompatíveis.');
  // Somente a criação inicial adiciona o aluno. Reexecutar não desfaz alterações do usuário.
  await db.turma.upsert({
    where: { professorId_nome_anoLetivo: { professorId: professor.id, nome: 'Turma demonstração', anoLetivo: 2026 } },
    update: {},
    create: { professorId: professor.id, nome: 'Turma demonstração', serie: '5º Ano', anoLetivo: 2026, matriculas: { create: { alunoId: aluno.id } } },
  });
  console.log('Contas e turma demonstrativas disponíveis. Registros existentes preservados.');
} finally { await db.$disconnect(); }
