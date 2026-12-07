// Seed da DEMONSTRAÇÃO PÚBLICA (contas fictícias): npm run demo:seed
//
// Cria as quatro contas (professor, aluno, psicólogo, administrador) com senhas fortes e ÚNICAS, geradas AGORA, e as grava SÓ em um arquivo
// fora do repositório (OMNIA_DEMO_CREDENCIAIS, caminho absoluto). As senhas nunca são impressas, nunca vão para o banco em texto e não
// ficam em variável de ambiente. Cria também uma instituição fictícia, uma turma, três atividades já validadas e três materiais na biblioteca.
// Diferente de prisma/seed.ts, funciona com NODE_ENV=production (é para o banco de uma demonstração publicada), mas só em banco que
// não tenha nenhuma conta fora do domínio @demo.omnia.example: assim não roda por engano em um banco com usuários reais.
//
// Variáveis: DATABASE_URL (a do servidor) e OMNIA_DEMO_CREDENCIAIS (arquivo novo; se já existir, o script para sem mexer em nada).
// Reexecutar (com outro arquivo) GIRA as senhas das quatro contas e não duplica nenhum dado. Código de saída: 0 concluído; 2 recusado
// (nada foi alterado); 1 falha inesperada.
import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { validarRaizPrivada } from '../src/shared/anexos-config.js';

export const DOMINIO_DEMO = 'demo.omnia.example';
const PERFIS = ['professor', 'aluno', 'psicologo', 'admin'] as const;
type PerfilDemo = (typeof PERFIS)[number];
const NOMES: Record<PerfilDemo, string> = {
  professor: 'Professor Demonstração',
  aluno: 'Aluno Demonstração',
  psicologo: 'Psicólogo Demonstração',
  admin: 'Administrador Demonstração',
};
const CODIGO_ESCOLA = 'demo-ficticio';
const NOME_ESCOLA = 'Escola Demonstração (fictícia)';

// Mesmos textos de aceite que a rota POST /api/biblioteca/publicacoes grava (biblioteca.routes.ts).
const LEITURA = 'Autorizo a leitura gratuita desta versão por professores e alunos do Omnia.';
const ADAPTACAO =
  ' Além da leitura, autorizo professores de qualquer instituição no Omnia a copiar e adaptar esta versão para fins educacionais, com atribuição e nova curadoria antes da distribuição.';

// Conteúdo 100% fictício, sem e-mail, telefone, identificador nem nome de pessoa.
const MATERIAIS = [
  {
    titulo: 'Frações com barras de papel',
    disciplina: 'Matemática',
    nivel: '6º ano',
    descricao: 'Comparar frações usando tiras de papel dobradas ao meio, em terços e em quartos.',
    objetivos: ['Comparar partes de um inteiro', 'Reconhecer frações equivalentes simples'],
    instrucoes: ['Dobre três tiras do mesmo tamanho', 'Pinte as partes pedidas', 'Compare as tiras lado a lado'],
    copia: true,
  },
  {
    titulo: 'Personagens e ações de um conto',
    disciplina: 'Língua Portuguesa',
    nivel: '7º ano',
    descricao: 'Identificar quem age em um conto curto e o que cada personagem faz em cada parte da história.',
    objetivos: ['Identificar os personagens', 'Relacionar ações e momentos da narrativa'],
    instrucoes: ['Leia o conto em voz alta', 'Liste os personagens', 'Ligue cada ação ao seu personagem'],
    copia: true,
  },
  {
    titulo: 'Lista de verificação para revisar um texto',
    disciplina: 'Estratégias de estudo',
    nivel: '6º ano',
    descricao: 'Montar uma lista curta de passos para revisar um texto antes de entregá-lo.',
    objetivos: ['Planejar a revisão de um texto', 'Usar uma lista de verificação'],
    instrucoes: ['Escolha três itens da lista', 'Revise o texto item por item', 'Marque o que já foi conferido'],
    copia: false,
  },
] as const;

// 24 caracteres base64url (144 bits de aleatoriedade): forte, sem símbolos que atrapalhem a digitação em uma demonstração ao vivo.
export const gerarSenha = () => randomBytes(18).toString('base64url');

export class Recusado extends Error {}

export interface OpcoesDoSeed {
  db: PrismaClient;
  arquivo: string;
  custoBcrypt?: number;
  repositorio?: string;
}
export async function semearDemonstracao({ db, arquivo, custoBcrypt = 12, repositorio }: OpcoesDoSeed) {
  if (!path.isAbsolute(arquivo)) throw new Recusado('OMNIA_DEMO_CREDENCIAIS deve ser um caminho absoluto.');
  const alvo = path.resolve(arquivo);
  // O arquivo (e a pasta dele) não pode estar dentro do repositório: lá as senhas iriam parar no git.
  try {
    validarRaizPrivada(path.dirname(alvo), repositorio);
  } catch {
    throw new Recusado('O arquivo de credenciais deve ficar FORA do repositório (a pasta dele não pode estar dentro nem acima do repositório).');
  }
  if (existsSync(alvo)) throw new Recusado('O arquivo de credenciais já existe; escolha um nome novo (o seed não sobrescreve).');
  const estranhas = await db.usuario.count({ where: { NOT: { email: { endsWith: '@' + DOMINIO_DEMO } } } });
  if (estranhas > 0) throw new Recusado('O banco tem contas que não são de demonstração; nada foi feito.');

  const senhas = Object.fromEntries(PERFIS.map((p) => [p, gerarSenha()])) as Record<PerfilDemo, string>;
  const hashes = Object.fromEntries(await Promise.all(PERFIS.map(async (p) => [p, await bcrypt.hash(senhas[p], custoBcrypt)]))) as Record<PerfilDemo, string>;
  const email = (p: PerfilDemo) => `${p}@${DOMINIO_DEMO}`;

  // Tudo em uma transação: ou o banco fica completo, ou fica como estava. O arquivo só é gravado depois do commit.
  const criado = await db.$transaction(async (tx) => {
    const usuarios = {} as Record<PerfilDemo, { id: string }>;
    for (const p of PERFIS)
      usuarios[p] = await tx.usuario.upsert({
        where: { email: email(p) },
        update: { senhaHash: hashes[p], ativo: true }, // gira a senha; sessões antigas seguem pela regra normal de expiração
        create: { nome: NOMES[p], email: email(p), perfil: p, senhaHash: hashes[p] },
        select: { id: true },
      });
    const existente = await tx.instituicoes.findUnique({ where: { codigo_origem: CODIGO_ESCOLA }, select: { id: true } });
    if (existente) return { estrutura: false };

    const escola = await tx.instituicoes.create({ data: { nome: NOME_ESCOLA, codigo_origem: CODIGO_ESCOLA } });
    const vinculos = {} as Record<PerfilDemo, string>;
    for (const p of PERFIS)
      vinculos[p] = (
        await tx.vinculos_institucionais.create({
          data: {
            instituicao_id: escola.id,
            usuario_id: usuarios[p].id,
            papel: p,
            confirmado_em: new Date(),
            confirmado_por: usuarios.admin.id,
            referencia_fonte: 'seed da demonstração (conta fictícia)',
          },
          select: { id: true },
        })
      ).id;
    const turma = await tx.turma.create({
      data: { professorId: usuarios.professor.id, nome: '6º ano A (fictícia)', serie: '6º ano', anoLetivo: 2026, instituicao_id: escola.id },
    });
    await tx.responsabilidades_docentes.create({
      data: { instituicao_id: escola.id, turma_id: turma.id, professor_id: usuarios.professor.id, vinculo_docente_id: vinculos.professor },
    });
    await tx.periodos_matricula.create({
      data: { instituicao_id: escola.id, turma_id: turma.id, aluno_id: usuarios.aluno.id, vinculo_discente_id: vinculos.aluno },
    });
    await tx.eventos_gestao.create({
      data: { instituicao_id: escola.id, ator_usuario_id: usuarios.admin.id, operacao: 'bootstrap', entidade: 'instituicao', chave_recurso: escola.id, motivo: 'Seed da demonstração (dados fictícios)' },
    });
    for (const m of MATERIAIS) {
      const atividade = await tx.atividade.create({
        data: { autorId: usuarios.professor.id, autor_vinculo_id: vinculos.professor, instituicao_id: escola.id },
      });
      const versao = await tx.atividadeVersao.create({
        data: {
          atividadeId: atividade.id,
          instituicao_id: escola.id,
          numero: 1,
          titulo: m.titulo,
          disciplina: m.disciplina,
          nivelEnsino: m.nivel,
          tempoEstimadoMinutos: 30,
          atipicidade: 'geral',
          descricao: m.descricao,
          objetivosAprendizagem: [...m.objetivos],
          instrucoesAplicacao: [...m.instrucoes],
          adaptacoesPropostas: [],
          status: 'validada',
          enviadaEm: new Date(),
        },
      });
      const designacao = await tx.designacoes_curadoria.create({
        data: {
          instituicao_id: escola.id,
          versao_id: versao.id,
          psicologo_id: usuarios.psicologo.id,
          vinculo_psicologo_id: vinculos.psicologo,
          designado_por_vinculo_id: vinculos.admin,
        },
      });
      await tx.curadoria.create({
        data: { instituicao_id: escola.id, versaoId: versao.id, psicologoId: usuarios.psicologo.id, designacao_id: designacao.id, decisao: 'aprovada', avaliacoesCriterios: [] },
      });
      const aceite = LEITURA + (m.copia ? ADAPTACAO : '');
      await tx.$executeRaw`INSERT INTO biblioteca_publicacoes
        (escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
        VALUES (${escola.id}::uuid,${versao.id}::uuid,${vinculos.professor}::uuid,${randomUUID()}::uuid,${1},${'Equipe de demonstração (fictícia)'},${NOME_ESCOLA},'1',${aceite},${m.copia},${m.titulo},${m.descricao},${m.disciplina},${m.nivel},${[...m.objetivos]}::text[],${[...m.instrucoes]}::text[])`;
    }
    return { estrutura: true };
  });

  // Só depois do commit: o arquivo é novo ('wx'), só o dono lê (0600 onde o sistema respeita) e nunca sai na saída do programa.
  mkdirSync(path.dirname(alvo), { recursive: true });
  const linhas = [
    '# Contas FICTÍCIAS da demonstração do Omnia. Guarde este arquivo FORA do repositório e apague-o depois da demonstração.',
    `# Gerado em ${new Date().toISOString()}. Cada senha é única e vale só para a conta ao lado.`,
    ...PERFIS.map((p) => `${p}\t${email(p)}\t${senhas[p]}`),
    '',
  ];
  writeFileSync(alvo, linhas.join('\n'), { flag: 'wx', mode: 0o600 });
  return { arquivo: alvo, contas: PERFIS.length, estruturaCriada: criado.estrutura, materiais: criado.estrutura ? MATERIAIS.length : 0 };
}

// Execução direta (npm run demo:seed); importado por testes, nada roda.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arquivo = process.env.OMNIA_DEMO_CREDENCIAIS;
  const url = process.env.DATABASE_URL;
  let codigo = 0;
  if (!arquivo || !url) {
    console.error('Defina DATABASE_URL e OMNIA_DEMO_CREDENCIAIS (caminho absoluto de um arquivo NOVO, fora do repositório). Nada foi feito.');
    codigo = 2;
  } else {
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
    try {
      const r = await semearDemonstracao({ db, arquivo });
      console.log(
        `Demonstração pronta: ${r.contas} contas fictícias (senhas únicas), ${r.estruturaCriada ? `1 instituição, 1 turma, 3 atividades e ${r.materiais} materiais criados` : 'estrutura já existia (preservada)'}.`,
      );
      console.log(`Credenciais gravadas em: ${r.arquivo} (as senhas NÃO são exibidas aqui).`);
    } catch (e) {
      if (e instanceof Recusado) {
        console.error(`Recusado: ${(e as Error).message}`);
        codigo = 2;
      } else {
        // Só o nome do tipo do erro: a mensagem de banco pode trazer trechos de SQL ou parâmetros.
        console.error(`Falha no seed da demonstração (${e instanceof Error ? e.name : 'desconhecida'}). Nada além do que foi confirmado foi gravado.`);
        codigo = 1;
      }
    } finally {
      await db.$disconnect();
    }
  }
  process.exitCode = codigo;
}
