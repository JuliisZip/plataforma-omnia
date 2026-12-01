import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

export async function prepararVersaoBiblioteca() {
  const url = new URL(process.env.DATABASE_URL);
  if (
    process.env.NODE_ENV !== 'test' ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    !url.pathname.endsWith('_test')
  )
    throw Error('Requer PostgreSQL local descartável');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  try {
    const senha = randomUUID(),
      senhaHash = await bcrypt.hash(senha, 4);
    return await db.$transaction(async (tx) => {
      const escola = await tx.instituicoes.create({ data: { nome: 'Escola de origem fictícia' } });
      const profissionais = {};
      for (const papel of ['professor', 'psicologo', 'admin']) {
        const usuario = await tx.usuario.create({
          data: {
            nome: 'Profissional fictício',
            email: randomUUID() + '@example.test',
            senhaHash,
            perfil: papel,
          },
        });
        const vinculo = await tx.vinculos_institucionais.create({
          data: {
            instituicao_id: escola.id,
            usuario_id: usuario.id,
            papel,
            referencia_fonte: 'fixture navegador',
            confirmado_em: new Date(),
          },
        });
        profissionais[papel] = { usuario, vinculo };
      }
      const { professor, psicologo, admin } = profissionais,
        titulo = 'Leitura de cores ' + randomUUID().slice(0,8);
      const atividade = await tx.atividade.create({
        data: {
          autorId: professor.usuario.id,
          autor_vinculo_id: professor.vinculo.id,
          instituicao_id: escola.id,
        },
      });
      const v = await tx.atividadeVersao.create({
        data: {
          atividadeId: atividade.id,
          instituicao_id: escola.id,
          numero: 1,
          titulo,
          disciplina: 'Arte',
          nivelEnsino: '5',
          tempoEstimadoMinutos: 20,
          atipicidade: 'geral',
          descricao: 'Observar cores e formas.',
          objetivosAprendizagem: ['Comparar cores'],
          instrucoesAplicacao: ['Escolha uma forma'],
          adaptacoesPropostas: [],
          status: 'validada',
        },
      });
      const d = await tx.designacoes_curadoria.create({
        data: {
          instituicao_id: escola.id,
          versao_id: v.id,
          psicologo_id: psicologo.usuario.id,
          vinculo_psicologo_id: psicologo.vinculo.id,
          designado_por_vinculo_id: admin.vinculo.id,
        },
      });
      await tx.curadoria.create({
        data: {
          instituicao_id: escola.id,
          versaoId: v.id,
          psicologoId: psicologo.usuario.id,
          designacao_id: d.id,
          decisao: 'aprovada',
          avaliacoesCriterios: [],
        },
      });
      return { email: professor.usuario.email, senha, atividade: atividade.id, titulo };
    });
  } finally {
    await db.$disconnect();
  }
}
