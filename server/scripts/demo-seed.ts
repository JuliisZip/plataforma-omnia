// Seed da DEMONSTRAÇÃO PÚBLICA (contas fictícias): npm run demo:seed [-- --professores=N]
//
// Cria as contas de N professores (professor01@..., professor02@...; padrão 1, máximo 60) e as de aluno, psicólogo e administrador, cada uma
// com senha forte e ÚNICA, geradas AGORA, e as grava SÓ em um arquivo fora do repositório (OMNIA_DEMO_CREDENCIAIS, caminho absoluto). As
// senhas nunca são impressas, nunca vão para o banco em texto e não ficam em variável de ambiente. Cria também uma instituição fictícia,
// uma turma e nove atividades já validadas POR PROFESSOR (cada um vê as suas), uma matrícula do aluno na turma do professor01 e nove materiais
// na biblioteca (publicados uma vez só, pelo professor01, para a busca não mostrar títulos repetidos).
// Diferente de prisma/seed.ts, funciona com NODE_ENV=production (é para o banco de uma demonstração publicada), mas só em banco que
// não tenha nenhuma conta fora do domínio @demo.omnia.example: assim não roda por engano em um banco com usuários reais.
//
// Número de professores: argumento --professores=N (ou --professores N), senão OMNIA_DEMO_PROFESSORES, senão 1. Fora de 1 a 60: recusado.
// Variáveis: DATABASE_URL (a do servidor) e OMNIA_DEMO_CREDENCIAIS (arquivo novo; se já existir, o script para sem mexer em nada).
// Reexecutar (com outro arquivo) GIRA as senhas das contas pedidas e não duplica nenhum dado; com um N maior acrescenta só os professores
// novos (e a estrutura deles). Com um N MENOR as contas que já existiam além de N continuam como estão (não são apagadas nem desativadas).
// Código de saída: 0 concluído; 2 recusado (nada foi alterado); 1 falha inesperada.
import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { validarRaizPrivada } from '../src/shared/anexos-config.js';

export const DOMINIO_DEMO = 'demo.omnia.example';
type PerfilDemo = 'professor' | 'aluno' | 'psicologo' | 'admin';
export const MAX_PROFESSORES = 60;
interface Conta {
  chave: string;
  perfil: PerfilDemo;
  nome: string;
  email: string;
}
const NOMES_FIXOS: Record<Exclude<PerfilDemo, 'professor'>, string> = {
  aluno: 'Aluno Demonstração',
  psicologo: 'Psicólogo Demonstração',
  admin: 'Administrador Demonstração',
};
// professor01 .. professorNN (dois dígitos), depois aluno, psicólogo e administrador (um de cada).
export function contasDaDemonstracao(professores: number): Conta[] {
  const docentes: Conta[] = Array.from({ length: professores }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return { chave: `professor${n}`, perfil: 'professor', nome: `Professor Demonstração ${n}`, email: `professor${n}@${DOMINIO_DEMO}` };
  });
  const fixas = (Object.keys(NOMES_FIXOS) as (keyof typeof NOMES_FIXOS)[]).map<Conta>((p) => ({ chave: p, perfil: p, nome: NOMES_FIXOS[p], email: `${p}@${DOMINIO_DEMO}` }));
  return [...docentes, ...fixas];
}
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
  {
    titulo: 'Dividindo pizzas de papel em frações iguais',
    disciplina: 'Matemática',
    nivel: '5º ano',
    descricao: 'Recortar círculos de papel em partes iguais e escrever a fração que cada parte representa.',
    objetivos: ['Representar frações de um inteiro', 'Comparar partes iguais de um mesmo círculo'],
    instrucoes: ['Recorte dois círculos do mesmo tamanho', 'Divida um em quatro partes e o outro em oito', 'Escreva a fração de cada parte'],
    copia: true,
  },
  {
    titulo: 'Tabuada com jogo de cartas',
    disciplina: 'Matemática',
    nivel: '4º ano',
    descricao: 'Treinar a tabuada do dois ao cinco com cartas que formam pares de multiplicações e resultados.',
    objetivos: ['Memorizar multiplicações simples', 'Relacionar a multiplicação à soma de parcelas iguais'],
    instrucoes: ['Embaralhe as cartas de multiplicação e as de resultado', 'Vire duas cartas por vez', 'Fique com o par quando o resultado combinar'],
    copia: true,
  },
  {
    titulo: 'O ciclo da água em um copo',
    disciplina: 'Ciências',
    nivel: '4º ano',
    descricao: 'Observar, em um copo coberto com plástico, como a água evapora, condensa e volta a pingar.',
    objetivos: ['Reconhecer a evaporação e a condensação', 'Registrar uma observação em desenho'],
    instrucoes: ['Coloque um pouco de água morna no copo', 'Cubra com plástico e deixe perto da janela', 'Desenhe o que aparece no plástico depois de alguns minutos'],
    copia: false,
  },
  {
    titulo: 'Plantas e luz: o experimento do feijão',
    disciplina: 'Ciências',
    nivel: '5º ano',
    descricao: 'Comparar o crescimento de dois feijões, um perto da luz e outro em um lugar escuro, e anotar o que muda.',
    objetivos: ['Levantar uma hipótese sobre o crescimento das plantas', 'Registrar observações em uma tabela simples'],
    instrucoes: ['Plante um feijão em cada copo com algodão úmido', 'Deixe um perto da janela e outro dentro de uma caixa', 'Anote a altura de cada um a cada dia'],
    copia: true,
  },
  {
    titulo: 'Rosa dos ventos e pontos cardeais na sala de aula',
    disciplina: 'Geografia',
    nivel: '6º ano',
    descricao: 'Desenhar a planta da sala e marcar os pontos cardeais para descrever onde cada objeto está.',
    objetivos: ['Usar os pontos cardeais para se orientar', 'Representar um espaço conhecido em uma planta'],
    instrucoes: ['Desenhe o contorno da sala em uma folha', 'Marque o norte e a rosa dos ventos', 'Descreva a posição de três objetos usando os pontos cardeais'],
    copia: true,
  },
  {
    titulo: 'Linha do tempo de uma cidade imaginária',
    disciplina: 'História',
    nivel: '7º ano',
    descricao: 'Organizar em ordem cronológica acontecimentos inventados de uma cidade imaginária e explicar o que mudou entre eles.',
    objetivos: ['Ordenar acontecimentos no tempo', 'Explicar uma mudança entre dois momentos'],
    instrucoes: ['Leia os cartões com os acontecimentos', 'Cole os cartões em ordem em uma tira de papel', 'Escreva uma frase sobre o que mudou entre dois cartões'],
    copia: false,
  },
] as const;
// Materiais da demonstração (9): cada professor recebe uma atividade validada por material, e o professor01 os publica na biblioteca.
export const MATERIAIS_DEMO = MATERIAIS;

// 24 caracteres base64url (144 bits de aleatoriedade): forte, sem símbolos que atrapalhem a digitação em uma demonstração ao vivo.
export const gerarSenha = () => randomBytes(18).toString('base64url');

export class Recusado extends Error {}

// Número de professores pedido: argumento (--professores=N ou --professores N), senão variável, senão 1. Inteiro de 1 a 60; o resto é recusado.
export function lerNumeroDeProfessores(argv: readonly string[], env: Record<string, string | undefined> = {}): number {
  let bruto: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--professores') bruto = argv[i + 1] ?? 'ausente'; // sem valor: recusa (não vale como "padrão")
    else if (a.startsWith('--professores=')) bruto = a.slice('--professores='.length);
  }
  bruto ??= env.OMNIA_DEMO_PROFESSORES;
  if (bruto === undefined || bruto === '') return 1;
  if (!/^\d{1,3}$/.test(bruto.trim())) throw new Recusado(`O número de professores deve ser um inteiro de 1 a ${MAX_PROFESSORES}.`);
  return validarProfessores(Number(bruto.trim()));
}
function validarProfessores(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > MAX_PROFESSORES) throw new Recusado(`O número de professores deve ser um inteiro de 1 a ${MAX_PROFESSORES}.`);
  return n;
}

export interface OpcoesDoSeed {
  db: PrismaClient;
  arquivo: string;
  /** Quantas contas de professor (1 a 60; padrão 1). */
  professores?: number;
  custoBcrypt?: number;
  repositorio?: string;
}
export async function semearDemonstracao({ db, arquivo, professores = 1, custoBcrypt = 12, repositorio }: OpcoesDoSeed) {
  const qtdProfessores = validarProfessores(professores);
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

  const contas = contasDaDemonstracao(qtdProfessores);
  const senhas = new Map(contas.map((c) => [c.chave, gerarSenha()]));
  const hashes = new Map(await Promise.all(contas.map(async (c) => [c.chave, await bcrypt.hash(senhas.get(c.chave)!, custoBcrypt)] as const)));
  const docentes = contas.filter((c) => c.perfil === 'professor');

  // Tudo em uma transação: ou o banco fica completo, ou fica como estava. O arquivo só é gravado depois do commit.
  // As linhas de cada tabela entram em UMA instrução (createMany, com os UUIDs gerados aqui): a conexão do seed costuma ser remota, e uma
  // ida e volta por linha levaria minutos com 60 professores. O prazo da transação é folgado pelo mesmo motivo.
  const criado = await db.$transaction(
    async (tx) => {
      const usuarios = new Map<string, string>();
      for (const c of contas) {
        const u = await tx.usuario.upsert({
          where: { email: c.email },
          update: { senhaHash: hashes.get(c.chave)!, ativo: true }, // gira a senha; sessões antigas seguem pela regra normal de expiração
          create: { nome: c.nome, email: c.email, perfil: c.perfil, senhaHash: hashes.get(c.chave)! },
          select: { id: true },
        });
        usuarios.set(c.chave, u.id);
      }
      const admin = usuarios.get('admin')!;
      const aluno = usuarios.get('aluno')!;
      const psicologo = usuarios.get('psicologo')!;

      let escola = await tx.instituicoes.findUnique({ where: { codigo_origem: CODIGO_ESCOLA }, select: { id: true } });
      const escolaNova = !escola;
      escola ??= await tx.instituicoes.create({ data: { nome: NOME_ESCOLA, codigo_origem: CODIGO_ESCOLA }, select: { id: true } });
      const instituicao_id = escola.id;

      // Vínculos confirmados: um por conta, criados só para quem ainda não tem.
      const existentes = await tx.vinculos_institucionais.findMany({ where: { instituicao_id, usuario_id: { in: [...usuarios.values()] } }, select: { id: true, usuario_id: true } });
      const vinculo = new Map(existentes.map((v) => [v.usuario_id, v.id]));
      const vinculosNovos = contas
        .filter((c) => !vinculo.has(usuarios.get(c.chave)!))
        .map((c) => {
          const id = randomUUID();
          vinculo.set(usuarios.get(c.chave)!, id);
          return { id, instituicao_id, usuario_id: usuarios.get(c.chave)!, papel: c.perfil, confirmado_em: new Date(), confirmado_por: admin, referencia_fonte: 'seed da demonstração (conta fictícia)' };
        });
      if (vinculosNovos.length) await tx.vinculos_institucionais.createMany({ data: vinculosNovos });
      const vinculoDe = (chave: string) => vinculo.get(usuarios.get(chave)!)!;
      if (escolaNova)
        await tx.eventos_gestao.create({ data: { instituicao_id, ator_usuario_id: admin, operacao: 'bootstrap', entidade: 'instituicao', chave_recurso: instituicao_id, motivo: 'Seed da demonstração (dados fictícios)' } });

      // Estrutura de cada professor que ainda não tem turma: 1 turma, 1 responsabilidade e uma atividade validada e aprovada por material (9).
      const comTurma = new Set((await tx.turma.findMany({ where: { instituicao_id, professorId: { in: docentes.map((d) => usuarios.get(d.chave)!) } }, select: { professorId: true } })).map((x) => x.professorId));
      const novos = docentes.filter((d) => !comTurma.has(usuarios.get(d.chave)!));
      const turmas: Prisma.TurmaCreateManyInput[] = [];
      const responsabilidades: { instituicao_id: string; turma_id: string; professor_id: string; vinculo_docente_id: string }[] = [];
      const atividades: { id: string; autorId: string; autor_vinculo_id: string; instituicao_id: string }[] = [];
      const versoes: Prisma.AtividadeVersaoCreateManyInput[] = [];
      const designacoes: { id: string; instituicao_id: string; versao_id: string; psicologo_id: string; vinculo_psicologo_id: string; designado_por_vinculo_id: string }[] = [];
      const curadorias: { instituicao_id: string; versaoId: string; psicologoId: string; designacao_id: string; decisao: 'aprovada'; avaliacoesCriterios: [] }[] = [];
      let turmaDoPrimeiro: string | undefined;
      const versoesDoPrimeiro: { id: string; material: (typeof MATERIAIS)[number] }[] = [];
      for (const d of novos) {
        const professorId = usuarios.get(d.chave)!;
        const turmaId = randomUUID();
        if (d.chave === 'professor01') turmaDoPrimeiro = turmaId;
        turmas.push({ id: turmaId, professorId, nome: '6º ano A (fictícia)', serie: '6º ano', anoLetivo: 2026, instituicao_id });
        responsabilidades.push({ instituicao_id, turma_id: turmaId, professor_id: professorId, vinculo_docente_id: vinculoDe(d.chave) });
        for (const m of MATERIAIS) {
          const atividadeId = randomUUID();
          const versaoId = randomUUID();
          const designacaoId = randomUUID();
          if (d.chave === 'professor01') versoesDoPrimeiro.push({ id: versaoId, material: m });
          atividades.push({ id: atividadeId, autorId: professorId, autor_vinculo_id: vinculoDe(d.chave), instituicao_id });
          versoes.push({
            id: versaoId,
            atividadeId,
            instituicao_id,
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
          });
          designacoes.push({ id: designacaoId, instituicao_id, versao_id: versaoId, psicologo_id: psicologo, vinculo_psicologo_id: vinculoDe('psicologo'), designado_por_vinculo_id: vinculoDe('admin') });
          curadorias.push({ instituicao_id, versaoId, psicologoId: psicologo, designacao_id: designacaoId, decisao: 'aprovada', avaliacoesCriterios: [] });
        }
      }
      if (novos.length) {
        await tx.turma.createMany({ data: turmas });
        await tx.responsabilidades_docentes.createMany({ data: responsabilidades });
        await tx.atividade.createMany({ data: atividades });
        await tx.atividadeVersao.createMany({ data: versoes });
        await tx.designacoes_curadoria.createMany({ data: designacoes });
        await tx.curadoria.createMany({ data: curadorias });
      }
      // O aluno é matriculado na turma do professor01 (uma matrícula ativa por aluno na instituição), e os nove materiais são publicados na
      // biblioteca uma vez só, pelo professor01. Ambos só na criação da estrutura dele.
      if (turmaDoPrimeiro) {
        const jaMatriculado = await tx.periodos_matricula.count({ where: { instituicao_id, aluno_id: aluno } });
        if (!jaMatriculado)
          await tx.periodos_matricula.create({ data: { instituicao_id, turma_id: turmaDoPrimeiro, aluno_id: aluno, vinculo_discente_id: vinculoDe('aluno') } });
        for (const { id: versaoId, material: m } of versoesDoPrimeiro) {
          const aceite = LEITURA + (m.copia ? ADAPTACAO : '');
          await tx.$executeRaw`INSERT INTO biblioteca_publicacoes
            (escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
            VALUES (${instituicao_id}::uuid,${versaoId}::uuid,${vinculoDe('professor01')}::uuid,${randomUUID()}::uuid,${1},${'Equipe de demonstração (fictícia)'},${NOME_ESCOLA},'1',${aceite},${m.copia},${m.titulo},${m.descricao},${m.disciplina},${m.nivel},${[...m.objetivos]}::text[],${[...m.instrucoes]}::text[])`;
        }
      }
      return { professoresNovos: novos.length, materiais: versoesDoPrimeiro.length, escolaNova };
    },
    { timeout: 300_000, maxWait: 60_000 },
  );

  // Só depois do commit: o arquivo é novo ('wx'), só o dono lê (0600 onde o sistema respeita) e nunca sai na saída do programa.
  mkdirSync(path.dirname(alvo), { recursive: true });
  const linhas = [
    '# Contas FICTÍCIAS da demonstração do Omnia. Guarde este arquivo FORA do repositório e apague-o depois da demonstração.',
    `# Gerado em ${new Date().toISOString()}. Cada senha é única e vale só para a conta ao lado. Colunas: perfil, e-mail, senha (separadas por TAB).`,
    ...contas.map((c) => `${c.perfil}\t${c.email}\t${senhas.get(c.chave)}`),
    '',
  ];
  writeFileSync(alvo, linhas.join('\n'), { flag: 'wx', mode: 0o600 });
  return {
    arquivo: alvo,
    contas: contas.length,
    professores: qtdProfessores,
    estruturaCriada: criado.escolaNova || criado.professoresNovos > 0,
    professoresNovos: criado.professoresNovos,
    materiais: criado.materiais,
  };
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
    let db: PrismaClient | undefined;
    try {
      const professores = lerNumeroDeProfessores(process.argv.slice(2), process.env);
      db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
      const r = await semearDemonstracao({ db, arquivo, professores });
      console.log(
        `Demonstração pronta: ${r.contas} contas fictícias (${r.professores} de professor; senhas únicas), ${
          r.estruturaCriada
            ? `${r.professoresNovos} professor(es) com turma e ${MATERIAIS.length} atividades cada${r.materiais ? ` e ${r.materiais} materiais na biblioteca` : ''}`
            : 'estrutura já existia (preservada)'
        }.`,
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
      await db?.$disconnect();
    }
  }
  process.exitCode = codigo;
}
