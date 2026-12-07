import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

// Dados SINTÉTICOS para o spec do navegador do assistente de pesquisa (E9). Exige PostgreSQL local descartável (banco terminado em _test) e
// NODE_ENV=test. Cria uma escola, um professor publicador, cinco publicações fictícias (disciplina e nível definidos), uma versão PUBLICADA
// de sinônimos (grupo fração/porção) e quatro usuários de navegação (professor e aluno SEM instituição, psicólogo e administrador COM vínculo
// confirmado). Nenhum texto é de pessoa real.
export async function prepararAssistente() {
  const url = new URL(process.env.DATABASE_URL);
  if (process.env.NODE_ENV !== 'test' || !['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test'))
    throw Error('Requer PostgreSQL local descartável');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  try {
    const senha = 'Senha-' + randomUUID();
    const senhaHash = await bcrypt.hash(senha, 4);
    const escola = await db.instituicoes.create({ data: { nome: 'Escola fictícia do assistente' } });
    const novo = async (perfil, comVinculo) => {
      const usuario = await db.usuario.create({
        data: { nome: `Pessoa fictícia (${perfil})`, email: `${randomUUID()}@example.test`, senhaHash, perfil },
      });
      let vinculo = null;
      if (comVinculo)
        vinculo = await db.vinculos_institucionais.create({
          data: { instituicao_id: escola.id, usuario_id: usuario.id, papel: perfil, referencia_fonte: 'fixture assistente', confirmado_em: new Date() },
        });
      return { usuario, vinculo };
    };
    const publicador = await novo('professor', true);
    const professor = await novo('professor', false);
    const aluno = await novo('aluno', false);
    const psicologo = await novo('psicologo', true);
    const admin = await novo('admin', true);
    const publicacoes = [
      ['Frações equivalentes na reta', 'Matemática', '6º ano'],
      ['Comparar frações com desenhos', 'Matemática', '6º ano'],
      ['Sobre uma porção de arroz', 'Matemática', '6º ano'],
      ['Leitura de poemas rimados', 'Língua Portuguesa', '7º ano'],
      ['Narrador e ponto de vista', 'Língua Portuguesa', '7º ano'],
    ];
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      for (const [titulo, disciplina, nivel] of publicacoes)
        await tx.$executeRaw`
          INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
          VALUES (gen_random_uuid(),${escola.id}::uuid,gen_random_uuid(),${publicador.vinculo.id}::uuid,gen_random_uuid(),1,'Docente fictício','Escola fictícia do assistente','1','Autorizo a leitura gratuita desta versão por professores e alunos do Omnia.',false,
                  ${titulo},${'Material sintético de ' + disciplina + ' para o ensaio do navegador.'},${disciplina},${nivel},ARRAY['Compreender o tema'],ARRAY['Leia o material','Responda às perguntas'])`;
      // Versão de sinônimos já PUBLICADA (grupo "fração" e "porção"), para a contagem de sinônimos acrescentados.
      // Idempotente: se já houver versão publicada (o spec pode preparar os dados mais de uma vez no mesmo banco), não cria outra.
      const ja = await tx.$queryRaw`SELECT 1 AS x FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
      if (ja.length === 0) {
        const [v] = await tx.$queryRaw`
          INSERT INTO public.assistente_sinonimo_versoes (numero, estado, publicada_em) SELECT COALESCE(max(numero), 0) + 1, 'publicada', now() FROM public.assistente_sinonimo_versoes RETURNING id`;
        await tx.$executeRaw`
          INSERT INTO public.assistente_sinonimo_termos (versao_id, grupo, termo) VALUES (${v.id}::uuid, 1, 'fracao'), (${v.id}::uuid, 1, 'porcao')`;
      }
    });
    return {
      senha,
      professor: { email: professor.usuario.email },
      aluno: { email: aluno.usuario.email },
      psicologo: { email: psicologo.usuario.email },
      admin: { email: admin.usuario.email },
    };
  } finally {
    await db.$disconnect();
  }
}
