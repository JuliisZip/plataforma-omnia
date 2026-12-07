import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { substituirConfiguracaoAssistenteParaTeste } from '../src/shared/assistente-config.js';
import { login } from '../src/modules/auth/auth.service.js';
import { limparValoresPublicadosParaTeste } from '../src/modules/assistente/valores-publicados.js';

// Cache de 60 s de valoresPublicados(ativo) (ajuste 5.34-a). O fragmento `ativo` (biblioteca.routes.ts) NÃO usa o usuário, a escola nem o vínculo de
// quem pergunta: ele olha só a publicação (retirada_em) e o vínculo e a instituição de QUEM PUBLICOU (v.id = p.vinculo_publicador, i.ativa, datas do
// vínculo). A biblioteca é do Omnia inteiro (termos: leitura por professores e alunos de qualquer escola), então o conjunto de valores é GLOBAL e o
// cache não precisa de chave por usuário ou escola. Este teste prova isso pela rota, com o cache quente, com dois usuários de escolas diferentes.
// Só dados do próprio arquivo, banco terminado em _test, valores fictícios.
vi.setConfig({ testTimeout: 90000 });

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Exige banco descartável');

const ROTA = '/api/biblioteca/assistente/pesquisa';
const app = createApp();
const senha = randomUUID();
// Escola A publica "Cartografia"; a escola B publica "Heráldica"; a escola C está INATIVA e publica "Esotérica" (não conta para ninguém).
const ESCOLAS = { A: randomUUID(), B: randomUUID(), C: randomUUID() };
const PUBLICADORES = { A: randomUUID(), B: randomUUID(), C: randomUUID() };
const VINCULOS_PUB = { A: randomUUID(), B: randomUUID(), C: randomUUID() };
const usuarios: string[] = [...Object.values(PUBLICADORES)];
const tokens = new Map<string, string>();
const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

async function usuarioDaEscola(perfil: 'professor' | 'aluno', escola: string): Promise<string> {
  const id = randomUUID();
  await db.usuario.create({ data: { id, perfil, nome: 'Pessoa fictícia', email: `${id}@example.test`, senhaHash: await bcrypt.hash(senha, 4) } });
  usuarios.push(id);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (gen_random_uuid(), ${escola}::uuid, ${id}::uuid, ${perfil}, now() - interval '1 day', 'teste')`;
  });
  tokens.set(id, (await login(`${id}@example.test`, senha)).token);
  return id;
}
async function publicacao(escola: keyof typeof ESCOLAS, titulo: string, disciplina: string, nivel: string): Promise<string> {
  const id = randomUUID();
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`
      INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
      VALUES (${id}::uuid,${ESCOLAS[escola]}::uuid,gen_random_uuid(),${VINCULOS_PUB[escola]}::uuid,gen_random_uuid(),1,'Teste','Escola de teste','1','termos',false,${titulo},'',${disciplina},${nivel},'{}','{}')`;
  });
  return id;
}
const perguntar = async (usuario: string, escola: string, busca: string) => {
  const r = await request(app).post(ROTA).auth(tokens.get(usuario)!, { type: 'bearer' }).set('X-Instituicao-Id', escola).send({ busca });
  expect(r.status, busca).toBe(200);
  return { estado: r.body.estado as string, filtros: r.body.assistente.filtrosInferidos as { disciplina: string | null; nivel: string | null }, texto: r.body.assistente.textoUsado as string };
};

let profA = '', alunoB = '';
beforeAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    for (const k of ['A', 'B', 'C'] as const) {
      await tx.$executeRaw`INSERT INTO instituicoes (id, nome, ativa, encerrada_em) VALUES (${ESCOLAS[k]}::uuid, ${'Escola de teste ' + k}, ${k !== 'C'}, ${k === 'C' ? new Date() : null})`;
      await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PUBLICADORES[k]}::uuid, 'Professor publicador', ${`${randomUUID()}@example.test`}, 'inutilizavel', 'professor', now())`;
      await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULOS_PUB[k]}::uuid, ${ESCOLAS[k]}::uuid, ${PUBLICADORES[k]}::uuid, 'professor', now() - interval '1 day', 'teste')`;
    }
  });
  await publicacao('A', 'Mapas antigos e escalas', 'Cartografia', '7º ano');
  await publicacao('B', 'Brasões e cores', 'Heráldica', '7º ano');
  await publicacao('C', 'Rituais de teste', 'Esotérica', '7º ano');
  profA = await usuarioDaEscola('professor', ESCOLAS.A);
  alunoB = await usuarioDaEscola('aluno', ESCOLAS.B);
}, 120000);

beforeAll(() => { substituirConfiguracaoAssistenteParaTeste({ ativo: true, limitePorMinuto: 100, limitePorDia: 1000 }); });
afterEach(() => { vi.useRealTimers(); });

afterAll(async () => {
  substituirConfiguracaoAssistenteParaTeste(undefined);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    const escolas = Object.values(ESCOLAS);
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ANY(${escolas}::uuid[])`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ANY(${escolas}::uuid[])`;
    await tx.$executeRaw`DELETE FROM sessoes WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ANY(${escolas}::uuid[])`;
  });
  await db.$disconnect();
}, 120000);

describe('valoresPublicados(ativo): o cache não depende de quem pergunta nem da escola', () => {
  const consultas = ['cartografia', 'heráldica', 'esotérica'];

  it('cache quente por um usuário da escola A: o aluno da escola B vê exatamente o que veria com o cache frio, e vice-versa', async () => {
    const resultados: Record<string, unknown> = {};
    // 1) o professor da escola A (cache FRIO) aquece o cache e pergunta pelas três disciplinas
    limparValoresPublicadosParaTeste();
    for (const c of consultas) resultados['A frio ' + c] = await perguntar(profA, ESCOLAS.A, c);
    // 2) o aluno da escola B, com o cache QUENTE (criado por A), pergunta o mesmo
    for (const c of consultas) resultados['B quente(A) ' + c] = await perguntar(alunoB, ESCOLAS.B, c);
    // 3) referência: o aluno da escola B com o cache frio (limpo antes de cada pergunta) e o professor de A com o cache quente (criado por B)
    for (const c of consultas) { limparValoresPublicadosParaTeste(); resultados['B frio ' + c] = await perguntar(alunoB, ESCOLAS.B, c); }
    for (const c of consultas) resultados['A quente(B) ' + c] = await perguntar(profA, ESCOLAS.A, c);
    for (const c of consultas) {
      expect(resultados['B quente(A) ' + c], `${c}: B com cache quente de A`).toEqual(resultados['B frio ' + c]);
      expect(resultados['A quente(B) ' + c], `${c}: A com cache quente de B`).toEqual(resultados['A frio ' + c]);
      expect(resultados['A frio ' + c], `${c}: a escola de quem pergunta não muda o resultado`).toEqual(resultados['B frio ' + c]);
    }
    // a disciplina da OUTRA escola é inferida (a biblioteca é do Omnia inteiro), e a da escola inativa não é inferida por ninguém
    expect((resultados['A frio heráldica'] as { filtros: { disciplina: string | null } }).filtros.disciplina).toBe('Heráldica');
    expect((resultados['B quente(A) cartografia'] as { filtros: { disciplina: string | null } }).filtros.disciplina).toBe('Cartografia');
    for (const k of ['A frio ', 'B quente(A) ', 'B frio ', 'A quente(B) ']) expect((resultados[k + 'esotérica'] as { filtros: { disciplina: string | null } }).filtros.disciplina).toBeNull();
  });

  it('controle: a escola C só fica de fora porque está inativa (reativada, a disciplina dela passa a ser inferida)', async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      await tx.$executeRaw`UPDATE instituicoes SET ativa = true, encerrada_em = NULL WHERE id = ${ESCOLAS.C}::uuid`;
    });
    try {
      limparValoresPublicadosParaTeste();
      expect((await perguntar(alunoB, ESCOLAS.B, 'esotérica')).filtros.disciplina).toBe('Esotérica');
    } finally {
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
        await tx.$executeRaw`UPDATE instituicoes SET ativa = false, encerrada_em = now() WHERE id = ${ESCOLAS.C}::uuid`;
      });
      limparValoresPublicadosParaTeste();
    }
  });

  it('a única dependência é do tempo e dos dados: uma publicação retirada continua nos valores até o cache expirar (60 s) e some depois, para todos', async () => {
    limparValoresPublicadosParaTeste();
    const retirada = await publicacao('B', 'Brasões extras', 'Vexilologia', '8º ano');
    expect((await perguntar(profA, ESCOLAS.A, 'vexilologia')).filtros.disciplina).toBe('Vexilologia'); // aquece (A)
    await db.$executeRaw`UPDATE biblioteca_publicacoes SET retirada_em = now() WHERE id = ${retirada}::uuid`;
    expect((await perguntar(alunoB, ESCOLAS.B, 'vexilologia')).filtros.disciplina).toBe('Vexilologia'); // ainda no cache, para B também
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61_000 }); // 61 s depois: o cache expirou
    expect((await perguntar(alunoB, ESCOLAS.B, 'vexilologia')).filtros.disciplina).toBeNull();
    expect((await perguntar(profA, ESCOLAS.A, 'vexilologia')).filtros.disciplina).toBeNull();
    await pausa(10);
  });
});
