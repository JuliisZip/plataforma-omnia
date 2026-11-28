import 'dotenv/config';
import { PrismaClient, Perfil } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

// Provisiona contas fictícias dos quatro perfis para desenvolvimento.
// A senha vem do ambiente e não é armazenada em texto no código ou no banco.
if (process.env.NODE_ENV === 'production') throw new Error('Seed demonstrativo bloqueado em produção.');
const senha = process.env.SEED_PASSWORD;
if (!senha || senha.length < 12 || Buffer.byteLength(senha) > 72)
  throw new Error('Configure SEED_PASSWORD (12 caracteres a 72 bytes).');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const senhaHash = await bcrypt.hash(senha, 12);
  const local = new URL(process.env.DATABASE_URL!);
  const institucional =
    process.env.NODE_ENV === 'test' &&
    ['localhost', '127.0.0.1'].includes(local.hostname) &&
    local.pathname.endsWith('_test');
  const vazio = institucional && (await db.usuario.count()) === 0;
  for (const perfil of Object.values(Perfil)) {
    await db.usuario.upsert({
      where: { email: `${perfil}@omnia.example` },
      update: {}, // Reexecutar não redefine senhas nem privilégios de contas existentes.
      create: { nome: `Demo ${perfil}`, email: `${perfil}@omnia.example`, perfil, senhaHash },
    });
  }
  const professor = await db.usuario.findUniqueOrThrow({ where: { email: 'professor@omnia.example' } });
  const aluno = await db.usuario.findUniqueOrThrow({ where: { email: 'aluno@omnia.example' } });
  if (professor.perfil !== 'professor' || aluno.perfil !== 'aluno')
    throw new Error('Perfis das contas de demonstração incompatíveis.');
  // Somente a criação inicial adiciona o aluno. Reexecutar não desfaz alterações do usuário.
  const dadosTurma = { professorId: professor.id, nome: 'Turma demonstração', anoLetivo: 2026 };
  const turma =
    (await db.turma.findFirst({ where: dadosTurma })) ??
    (await db.turma.create({
      data: { ...dadosTurma, serie: '5º Ano', matriculas: { create: { alunoId: aluno.id } } },
    }));
  if (vazio)
    await db.$transaction(async (tx) => {
      const escola = await tx.instituicoes.create({
        data: { nome: 'Escola demonstração', codigo_origem: 'seed-ficticio' },
      });
      const usuarios = await tx.usuario.findMany({
        where: { email: { in: Object.values(Perfil).map((p) => p + '@omnia.example') } },
      });
      const admin = usuarios.find((u) => u.perfil === 'admin')!;
      const vinculos = new Map<string, string>();
      for (const u of usuarios) {
        const v = await tx.vinculos_institucionais.create({
          data: {
            instituicao_id: escola.id,
            usuario_id: u.id,
            papel: u.perfil,
            confirmado_em: new Date(),
            confirmado_por: admin.id,
            referencia_fonte: 'seed demonstrativo em banco vazio',
          },
        });
        vinculos.set(u.id, v.id);
      }
      await tx.turma.update({ where: { id: turma.id }, data: { instituicao_id: escola.id } });
      await tx.responsabilidades_docentes.create({
        data: {
          instituicao_id: escola.id,
          turma_id: turma.id,
          professor_id: professor.id,
          vinculo_docente_id: vinculos.get(professor.id)!,
        },
      });
      await tx.periodos_matricula.create({
        data: {
          instituicao_id: escola.id,
          turma_id: turma.id,
          aluno_id: aluno.id,
          vinculo_discente_id: vinculos.get(aluno.id)!,
        },
      });
      await tx.eventos_gestao.create({
        data: {
          instituicao_id: escola.id,
          ator_usuario_id: admin.id,
          operacao: 'bootstrap',
          entidade: 'instituicao',
          chave_recurso: escola.id,
          motivo: 'Fixture do seed',
        },
      });
    });
  console.log('Contas e turma demonstrativas disponíveis. Registros existentes preservados.');
} finally {
  await db.$disconnect();
}
