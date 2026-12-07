import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { logger } from '../src/shared/logger.js';
import { substituirConfiguracaoAssistenteParaTeste } from '../src/shared/assistente-config.js';
import { login } from '../src/modules/auth/auth.service.js';
import { limparValoresPublicadosParaTeste } from '../src/modules/assistente/valores-publicados.js';

// Rota POST /api/biblioteca/assistente/pesquisa (E7b). Integração HTTP com PostgreSQL, em série, só com dados do próprio arquivo, para
// professor e aluno. Usuários, escola, publicações, linhas de uso e de auditoria criados aqui são removidos no fim (limpeza com
// session_replication_role = replica, só em banco terminado em _test). Os valores são fictícios.
vi.setConfig({ testTimeout: 90000 });

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Exige banco descartável');

const ROTA = '/api/biblioteca/assistente/pesquisa';
const app = createApp();
const senha = randomUUID();
const ESCOLA = randomUUID(), PUBLICADOR = randomUUID(), VINCULO = randomUUID();
const usuarios: string[] = [PUBLICADOR];
const tokens = new Map<string, string>();
let psicologo = '', administrador = '';
const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

async function criar(perfil: 'professor' | 'aluno' | 'psicologo' | 'admin'): Promise<string> {
  const id = randomUUID();
  await db.usuario.create({ data: { id, perfil, nome: 'Pessoa fictícia', email: `${id}@example.test`, senhaHash: await bcrypt.hash(senha, 4) } });
  usuarios.push(id);
  tokens.set(id, (await login(`${id}@example.test`, senha)).token);
  return id;
}
const ligar = (extra: Parameters<typeof substituirConfiguracaoAssistenteParaTeste>[0] = {}) =>
  substituirConfiguracaoAssistenteParaTeste({ ativo: true, limitePorMinuto: 100, limitePorDia: 1000, ...extra });
const post = (id: string | null, corpo: unknown, caminho = ROTA) => {
  const r = request(app).post(caminho);
  return (id ? r.auth(tokens.get(id)!, { type: 'bearer' }) : r).send(corpo as object);
};
async function publicacao(titulo: string, disciplina = 'Matemática', nivel = '6º ano'): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`
      INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
      VALUES (gen_random_uuid(),${ESCOLA}::uuid,gen_random_uuid(),${VINCULO}::uuid,gen_random_uuid(),1,'Teste','Escola de teste','1','termos',false,${titulo},'',${disciplina},${nivel},'{}','{}')`;
  });
}
const linhasDeAuditoria = (id: string) =>
  db.$queryRaw<{ papel: string; resultado: string; tamanho_consulta: number | null; n_termos: number | null; n_internos: number }[]>`
    SELECT papel, resultado, tamanho_consulta, n_termos, n_internos FROM public.assistente_auditoria WHERE usuario_id = ${id}::uuid ORDER BY ocorrida_em, id`;
// A rota grava a auditoria DEPOIS de responder: o teste espera a linha aparecer, com prazo.
async function esperarAuditoria(id: string, quantas: number, prazoMs = 8000) {
  const fim = Date.now() + prazoMs;
  for (;;) {
    const l = await linhasDeAuditoria(id);
    if (l.length >= quantas) return l;
    if (Date.now() > fim) throw new Error(`a linha de auditoria não apareceu em ${prazoMs} ms (há ${l.length} de ${quantas})`);
    await pausa(50);
  }
}
const usoDo = async (id: string) => (await db.$queryRaw<{ c: number }[]>`SELECT COALESCE(sum(contagem), 0)::int AS c FROM public.assistente_uso WHERE usuario_id = ${id}::uuid`)[0]!.c;
// Evita que a virada do minuto do relógio real caia no meio de um teste de limite do minuto.
async function foraDaViradaDoMinuto() {
  const seg = new Date().getSeconds();
  if (seg >= 53) await pausa((61 - seg) * 1000);
}

beforeAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${ESCOLA}::uuid, 'Escola de teste da rota')`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PUBLICADOR}::uuid, 'Professor publicador', ${`${randomUUID()}@example.test`}, 'inutilizavel', 'professor', now())`;
    await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULO}::uuid, ${ESCOLA}::uuid, ${PUBLICADOR}::uuid, 'professor', now() - interval '1 day', 'teste')`;
  });
  await publicacao('Frações equivalentes na reta');
  await publicacao('Comparar frações com desenhos');
  await publicacao('Leitura de poemas rimados', 'Língua Portuguesa', '7º ano');
  psicologo = await criar('psicologo');
  administrador = await criar('admin');
  limparValoresPublicadosParaTeste();
}, 120000);

afterEach(() => { substituirConfiguracaoAssistenteParaTeste(undefined); vi.restoreAllMocks(); });

afterAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM sessoes WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ${ESCOLA}::uuid`;
  });
  await db.$disconnect();
}, 120000);

describe('rota do assistente: acesso e flag', () => {
  it('sem login: 401, com a flag ligada ou desligada (como qualquer rota da biblioteca)', async () => {
    for (const ativa of [true, false]) {
      substituirConfiguracaoAssistenteParaTeste({ ativo: ativa });
      const r = await post(null, { busca: 'frações' });
      expect(r.status).toBe(401);
      expect(r.body).toMatchObject({ success: false, code: 'UNAUTHENTICATED' });
    }
  });

  it('psicólogo e administrador: 403, com a flag ligada ou desligada, e nada é contado nem auditado', async () => {
    for (const ativa of [true, false])
      for (const id of [psicologo, administrador]) {
        substituirConfiguracaoAssistenteParaTeste({ ativo: ativa });
        const r = await post(id, { busca: 'frações' });
        expect(r.status, `${id} ativa=${ativa}`).toBe(403);
        expect(r.body).toMatchObject({ success: false, code: 'FORBIDDEN' });
        expect(await usoDo(id)).toBe(0);
      }
  });

  it.each(['professor', 'aluno'] as const)('flag desligada (%s): 404 idêntico ao de uma rota inexistente, sem contar nem auditar, e /pesquisa segue normal', async (papel) => {
    const u = await criar(papel);
    substituirConfiguracaoAssistenteParaTeste({ ativo: false });
    const inexistente = await post(u, { busca: 'frações' }, '/api/biblioteca/assistente/nao-existe');
    const desligada = await post(u, { busca: 'frações' });
    expect(desligada.status).toBe(404);
    expect(inexistente.status).toBe(404);
    expect(desligada.body).toEqual(inexistente.body);
    expect(desligada.body).toMatchObject({ success: false, code: 'NOT_FOUND' });
    expect(Object.keys(desligada.headers).filter((h) => h.startsWith('retry') || h === 'cache-control')).toEqual(Object.keys(inexistente.headers).filter((h) => h.startsWith('retry') || h === 'cache-control'));
    expect(await usoDo(u)).toBe(0);
    await pausa(300);
    expect(await linhasDeAuditoria(u)).toHaveLength(0);
    const antiga = await post(u, { busca: 'frações equivalentes' }, '/api/biblioteca/pesquisa');
    expect(antiga.status).toBe(200);
    expect(antiga.body.estado).toBe('interno');
  });
});

describe.each(['professor', 'aluno'] as const)('rota do assistente: papel %s', (papel) => {
  it('200 no formato do plano, com Cache-Control: no-store e o bloco `assistente`', async () => {
    ligar();
    const u = await criar(papel);
    const r = await post(u, { busca: 'frações equivalentes' });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(Object.keys(r.body).sort()).toEqual(['assistente', 'estado', 'externos', 'internos']);
    expect(r.body.estado).toBe('interno');
    expect(r.body.internos.map((x: { titulo: string }) => x.titulo)).toContain('Frações equivalentes na reta');
    expect(Object.keys(r.body.assistente).sort()).toEqual(['dadosPessoais', 'filtrosInferidos', 'filtrosRelaxados', 'limite', 'sinonimos', 'termosNaoEncontrados', 'textoUsado']);
    expect(r.body.assistente).toMatchObject({
      textoUsado: 'frações equivalentes', filtrosInferidos: { disciplina: null, nivel: null }, filtrosRelaxados: false, termosNaoEncontrados: [],
      dadosPessoais: { recusa: null, avisoNomeProvavel: false }, sinonimos: { versao: null, termosAcrescentados: 0, truncado: false },
    });
    expect(r.body.assistente.limite.minuto).toMatchObject({ limite: 100, restante: 99 });
    expect(r.body.assistente.limite.dia).toMatchObject({ limite: 1000, restante: 999 });
  });

  it('validação: corpo inválido dá 400 VALIDATION_ERROR, no-store, sem contar no limite e sem auditoria', async () => {
    ligar();
    const u = await criar(papel);
    const ruins: unknown[] = [
      {}, { busca: '' }, { busca: '   ' }, { busca: 'x'.repeat(201) }, { busca: 'frações', extra: 1 }, { busca: 'frações', favoritos: true },
      { busca: 123 }, { busca: 'frações', pagina: 0 }, { busca: 'frações', pagina: 1.5 }, { busca: 'frações', disciplina: 'd'.repeat(101) },
      { busca: 'frações', semFiltrosInferidos: ['x'] }, { busca: 'frações', semFiltrosInferidos: 'nivel' }, [], 'texto',
      { busca: 'contato joao@escola.exemplo ' + 'a'.repeat(200) }, // longa E com e-mail: a validação vem antes da recusa
    ];
    for (const corpo of ruins) {
      const r = await post(u, corpo);
      expect(r.status, JSON.stringify(corpo).slice(0, 60)).toBe(400);
      expect(r.body).toMatchObject({ success: false, code: 'VALIDATION_ERROR' });
      expect(r.headers['cache-control']).toBe('no-store');
      expect(JSON.stringify(r.body)).not.toContain('joao@escola');
    }
    expect(await usoDo(u)).toBe(0);
    await pausa(300);
    expect(await linhasDeAuditoria(u)).toHaveLength(0);
  });

  it('a rota não aceita campos extras (nem `favoritos`, que existe só em /pesquisa)', async () => {
    ligar();
    const u = await criar(papel);
    expect((await post(u, { busca: 'frações', favoritos: false })).status).toBe(400);
    expect((await post(u, { busca: 'frações', qualquerCoisa: 'x' })).status).toBe(400);
    expect((await post(u, { busca: 'frações', pagina: 1, disciplina: 'Matemática', nivel: '6º ano', semFiltrosInferidos: [] })).status).toBe(200);
  });

  it('recusa por categoria: 200 estado "recusada", sem eco do trecho, conta no limite e grava a auditoria `recusada_dado_pessoal`', async () => {
    ligar();
    const u = await criar(papel);
    const casos: [string, string, string][] = [
      ['email', 'escreva para joao.silva@escola.exemplo sobre frações', 'joao.silva@escola.exemplo'],
      ['uuid', 'turma 123e4567-e89b-12d3-a456-426614174000', '123e4567-e89b-12d3-a456-426614174000'],
      ['cpf', 'cpf 529.982.247-25', '529.982.247-25'],
      ['telefone', 'ligar (11) 912345678 por favor', '912345678'],
    ];
    for (const [categoria, busca, trecho] of casos) {
      const r = await post(u, { busca });
      expect(r.status).toBe(200);
      expect(r.body.estado).toBe('recusada');
      expect(r.body.internos).toEqual([]);
      expect(r.body.assistente.dadosPessoais.recusa.categoria).toBe(categoria);
      expect(JSON.stringify(r.body)).not.toContain(trecho);
      expect(JSON.stringify(r.body)).not.toContain(busca);
    }
    expect(await usoDo(u)).toBe(casos.length * 2);
    const linhas = await esperarAuditoria(u, casos.length);
    expect(linhas.every((l) => l.resultado === 'recusada_dado_pessoal' && l.papel === papel)).toBe(true);
  });

  it('limite do minuto: o 3º pedido recebe 429 com Retry-After (segundos inteiros), corpo com janela e retryAfter; a auditoria ganha `limite_minuto`', async () => {
    ligar({ limitePorMinuto: 2, limitePorDia: 1000 });
    const u = await criar(papel);
    await foraDaViradaDoMinuto();
    expect((await post(u, { busca: 'frações' })).status).toBe(200);
    expect((await post(u, { busca: 'poemas rimados' })).status).toBe(200);
    const r = await post(u, { busca: 'frações' });
    expect(r.status).toBe(429);
    expect(r.body).toMatchObject({ success: false, code: 'RATE_LIMITED', janela: 'minuto' });
    expect(Number.isInteger(r.body.retryAfter) && r.body.retryAfter >= 1 && r.body.retryAfter <= 60).toBe(true);
    expect(r.headers['retry-after']).toBe(String(r.body.retryAfter));
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.message).toMatch(/limite de buscas por minuto/);
    const linhas = await esperarAuditoria(u, 3);
    expect(linhas.map((l) => l.resultado).sort()).toEqual(['atendida', 'atendida', 'limite_minuto']);
  });

  it('limite do dia: 429 com janela "dia" e Retry-After até a meia-noite de São Paulo (no máximo 86400); a auditoria ganha `limite_dia`', async () => {
    ligar({ limitePorMinuto: 100, limitePorDia: 2 });
    const u = await criar(papel);
    expect((await post(u, { busca: 'frações' })).status).toBe(200);
    expect((await post(u, { busca: 'frações' })).status).toBe(200);
    const r = await post(u, { busca: 'frações' });
    expect(r.status).toBe(429);
    expect(r.body).toMatchObject({ code: 'RATE_LIMITED', janela: 'dia' });
    const retry = Number(r.headers['retry-after']);
    expect(Number.isInteger(retry) && retry >= 1 && retry <= 86400).toBe(true);
    expect(r.body.retryAfter).toBe(retry);
    expect((await esperarAuditoria(u, 3)).map((l) => l.resultado)).toContain('limite_dia');
  });

  it('o 429 tem precedência sobre a recusa: no limite, uma consulta com e-mail devolve 429 e não a mensagem de recusa', async () => {
    ligar({ limitePorMinuto: 1, limitePorDia: 1000 });
    const u = await criar(papel);
    await foraDaViradaDoMinuto();
    expect((await post(u, { busca: 'frações' })).status).toBe(200);
    const r = await post(u, { busca: 'fale com ana@escola.exemplo' });
    expect(r.status).toBe(429);
    expect(JSON.stringify(r.body)).not.toContain('ana@');
  });

  it('auditoria depois da resposta: uma linha por consulta, só com papel, resultado e números; o teste espera a linha com prazo', async () => {
    ligar();
    const u = await criar(papel);
    const busca = 'frações equivalentes na reta';
    const r = await post(u, { busca });
    expect(r.status).toBe(200);
    const [linha] = await esperarAuditoria(u, 1);
    expect(linha).toMatchObject({ papel, resultado: 'atendida', tamanho_consulta: [...busca].length, n_internos: r.body.internos.length });
    expect(JSON.stringify(linha)).not.toContain('frações');
    await pausa(300);
    expect(await linhasDeAuditoria(u)).toHaveLength(1);
  });

  it('falha de banco depois do limite: 500 genérico (sem a consulta nem a mensagem do erro), linha `erro` na auditoria e log só com nome e código', async () => {
    ligar();
    const u = await criar(papel);
    limparValoresPublicadosParaTeste();
    const busca = 'consulta secreta xyzzy plugh';
    const original = db.$queryRaw.bind(db) as unknown as (...a: unknown[]) => Promise<unknown>;
    let chamadas = 0;
    // As duas primeiras instruções são as do limite (minuto e dia); a terceira falha com uma mensagem que traz a consulta e um trecho de SQL.
    vi.spyOn(db, '$queryRaw').mockImplementation(((...a: unknown[]) => {
      chamadas++;
      if (chamadas <= 2) return original(...a);
      return Promise.reject(Object.assign(new Error(`Invalid \`prisma.$queryRaw()\` invocation: SELECT ... WHERE texto = '${busca}'`), { name: 'PrismaClientKnownRequestError', code: 'P2010' }));
    }) as never);
    const espiao = vi.spyOn(logger, 'error');
    const r = await post(u, { busca });
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
    expect(JSON.stringify(r.body)).not.toContain('xyzzy');
    vi.restoreAllMocks();
    const [linha] = await esperarAuditoria(u, 1);
    expect(linha).toMatchObject({ papel, resultado: 'erro', n_termos: null });
    const registrado = JSON.stringify(espiao.mock.calls);
    expect(registrado).not.toContain('xyzzy');
    expect(registrado).not.toContain('plugh');
    expect(registrado).not.toContain('SELECT');
    expect(registrado).toContain('PrismaClientKnownRequestError');
    expect(registrado).toContain('P2010');
  });

  it('/pesquisa continua igual: mesmo formato (sem `assistente`), mesmos resultados e nada contado no limite do assistente', async () => {
    ligar();
    const u = await criar(papel);
    const a = await post(u, { busca: 'frações equivalentes' }, '/api/biblioteca/pesquisa');
    expect(a.status).toBe(200);
    expect(Object.keys(a.body).sort()).toEqual(['estado', 'externos', 'internos']);
    const b = await post(u, { busca: 'frações equivalentes' });
    expect(b.body.internos.map((x: { id: string }) => x.id)).toEqual(a.body.internos.map((x: { id: string }) => x.id));
    expect(await usoDo(u)).toBe(2); // só a chamada ao assistente contou
    substituirConfiguracaoAssistenteParaTeste({ ativo: false });
    const c = await post(u, { busca: 'frações equivalentes' }, '/api/biblioteca/pesquisa');
    expect(c.body).toEqual(a.body);
  });
});

describe('rota do assistente: configuração inválida do servidor', () => {
  it('uma variável ASSISTENTE_* inválida é falha interna (500 genérico), nunca "entrada inválida" (400), e o valor não vaza', async () => {
    const u = await criar('professor');
    const antes = process.env.ASSISTENTE_LIMITE_POR_MINUTO;
    const antesFlag = process.env.ASSISTENTE_ATIVO;
    process.env.ASSISTENTE_LIMITE_POR_MINUTO = '99999-invalido';
    process.env.ASSISTENTE_ATIVO = 'true'; // com a flag desligada a rota "não existe" (404), ver o bloco "ASSISTENTE_ATIVO=false" abaixo
    try {
      substituirConfiguracaoAssistenteParaTeste(undefined);
      const r = await post(u, { busca: 'frações' });
      expect(r.status).toBe(500);
      expect(r.body).toEqual({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
      expect(JSON.stringify(r.body)).not.toContain('99999');
    } finally {
      if (antes === undefined) delete process.env.ASSISTENTE_LIMITE_POR_MINUTO; else process.env.ASSISTENTE_LIMITE_POR_MINUTO = antes;
      if (antesFlag === undefined) delete process.env.ASSISTENTE_ATIVO; else process.env.ASSISTENTE_ATIVO = antesFlag;
      substituirConfiguracaoAssistenteParaTeste(undefined);
    }
  });
});

describe('rota do assistente: o log da configuração inválida traz só os nomes das variáveis', () => {
  it('duas variáveis inválidas: o log lista as duas pelo NOME e nenhum log, nem a resposta, contém os valores', async () => {
    const u = await criar('aluno');
    const vars = { ASSISTENTE_ATIVO: 'true', ASSISTENTE_LIMITE_POR_MINUTO: 'segredo-minuto-7391', ASSISTENTE_EXPANSAO_MAX_TERMOS: 'segredo-expansao-5528' };
    const antes = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
    const registros: unknown[][] = [];
    for (const nivel of ['error', 'warn', 'info', 'fatal', 'debug'] as const) vi.spyOn(logger, nivel).mockImplementation(((...a: unknown[]) => { registros.push(a); }) as never);
    Object.assign(process.env, vars);
    try {
      substituirConfiguracaoAssistenteParaTeste(undefined);
      const r = await post(u, { busca: 'frações' });
      expect(r.status).toBe(500);
      expect(r.body).toEqual({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
      const com = registros.find((a) => (a[0] as { variaveis?: string[] })?.variaveis);
      expect(com, 'o log com os nomes das variáveis').toBeTruthy();
      expect([...(com![0] as { variaveis: string[] }).variaveis].sort()).toEqual(['ASSISTENTE_EXPANSAO_MAX_TERMOS', 'ASSISTENTE_LIMITE_POR_MINUTO']);
      const tudo = JSON.stringify(registros) + JSON.stringify(r.body) + JSON.stringify(r.headers);
      for (const valor of ['segredo-minuto-7391', 'segredo-expansao-5528', '7391', '5528']) expect(tudo).not.toContain(valor);
    } finally {
      for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
      substituirConfiguracaoAssistenteParaTeste(undefined);
    }
  });
});

describe('rota do assistente: ASSISTENTE_ATIVO=false com QUALQUER variável ASSISTENTE_* inválida é 404 (item 3 da 5.35)', () => {
  const INVALIDAS: [string, Record<string, string>][] = [
    ['LIMITE_POR_MINUTO não numérico', { ASSISTENTE_LIMITE_POR_MINUTO: 'segredo-minuto-1' }],
    ['LIMITE_POR_MINUTO acima do máximo (601)', { ASSISTENTE_LIMITE_POR_MINUTO: '601' }],
    ['LIMITE_POR_DIA zero', { ASSISTENTE_LIMITE_POR_DIA: '0' }],
    ['minuto maior que o dia (regra cruzada)', { ASSISTENTE_LIMITE_POR_MINUTO: '50', ASSISTENTE_LIMITE_POR_DIA: '10' }],
    ['CONSULTA_MAX_CARACTERES abaixo do mínimo', { ASSISTENTE_CONSULTA_MAX_CARACTERES: '3' }],
    ['SINONIMOS_MAX_POR_GRUPO acima do máximo', { ASSISTENTE_SINONIMOS_MAX_POR_GRUPO: '99' }],
    ['EXPANSAO_MAX_TERMOS texto', { ASSISTENTE_EXPANSAO_MAX_TERMOS: 'muitos' }],
    ['todas inválidas ao mesmo tempo', { ASSISTENTE_LIMITE_POR_MINUTO: 'a', ASSISTENTE_LIMITE_POR_DIA: 'b', ASSISTENTE_CONSULTA_MAX_CARACTERES: 'c', ASSISTENTE_SINONIMOS_MAX_POR_GRUPO: 'd', ASSISTENTE_EXPANSAO_MAX_TERMOS: 'e' }],
  ];
  const comAmbiente = async (vars: Record<string, string>, fn: () => Promise<void>) => {
    const antes = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
    Object.assign(process.env, vars);
    substituirConfiguracaoAssistenteParaTeste(undefined);
    try { await fn(); } finally {
      for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
      substituirConfiguracaoAssistenteParaTeste(undefined);
    }
  };
  const semVolateis = (h: Record<string, unknown>) => { const { date: _d, 'x-request-id': _r, ...resto } = h; return resto; };

  it('professor e aluno: 404 idêntico ao de rota inexistente (status, corpo e cabeçalhos), para cada variável inválida', async () => {
    const quem = [await criar('professor'), await criar('aluno')];
    for (const id of quem) {
      // referências: rota inexistente DENTRO do mesmo roteador (mesma autenticação) e rota inexistente qualquer
      const inexistenteNoRoteador = await post(id, { busca: 'frações' }, '/api/biblioteca/assistente/rota-que-nao-existe');
      const inexistenteGeral = await request(app).post('/api/rota-que-nao-existe').send({ busca: 'frações' });
      expect(inexistenteNoRoteador.status).toBe(404);
      expect(inexistenteNoRoteador.body).toEqual({ success: false, code: 'NOT_FOUND', message: 'Rota não encontrada.' });
      expect(semVolateis(inexistenteNoRoteador.headers)).toEqual(semVolateis(inexistenteGeral.headers));
      for (const [nome, extra] of INVALIDAS) {
        await comAmbiente({ ASSISTENTE_ATIVO: 'false', ...extra }, async () => {
          const r = await post(id, { busca: 'frações' });
          expect(r.status, nome).toBe(404);
          expect(r.body, nome).toEqual(inexistenteNoRoteador.body);
          expect(semVolateis(r.headers), nome).toEqual(semVolateis(inexistenteNoRoteador.headers));
          expect(r.headers['x-request-id'], nome).toBeTruthy(); // o cabeçalho existe nos dois; só o valor muda
          expect(JSON.stringify(r.body) + JSON.stringify(r.headers), nome).not.toMatch(/segredo-minuto-1/);
        });
      }
      expect(await usoDo(id)).toBe(0); // nada foi contado nem auditado
      expect(await linhasDeAuditoria(id)).toEqual([]);
    }
  });

  it('ASSISTENTE_ATIVO ausente (padrão: desligada) com variável inválida também é 404', async () => {
    const u = await criar('aluno');
    const antes = process.env.ASSISTENTE_ATIVO;
    delete process.env.ASSISTENTE_ATIVO;
    try {
      await comAmbiente({ ASSISTENTE_EXPANSAO_MAX_TERMOS: '0' }, async () => { expect((await post(u, { busca: 'frações' })).status).toBe(404); });
    } finally { if (antes !== undefined) process.env.ASSISTENTE_ATIVO = antes; }
  });

  it('flag LIGADA e configuração inválida: 500 genérico e o log lista só os NOMES das variáveis inválidas (a flag, válida, não entra)', async () => {
    const u = await criar('professor');
    for (const [nome, extra, esperadas] of [
      ['uma variável', { ASSISTENTE_EXPANSAO_MAX_TERMOS: 'segredo-exp-9' }, ['ASSISTENTE_EXPANSAO_MAX_TERMOS']],
      ['regra cruzada', { ASSISTENTE_LIMITE_POR_MINUTO: '50', ASSISTENTE_LIMITE_POR_DIA: '10' }, ['ASSISTENTE_LIMITE_POR_MINUTO']],
    ] as const) {
      const registros: unknown[][] = [];
      vi.spyOn(logger, 'error').mockImplementation(((...a: unknown[]) => { registros.push(a); }) as never);
      await comAmbiente({ ASSISTENTE_ATIVO: 'true', ...extra }, async () => {
        const r = await post(u, { busca: 'frações' });
        expect(r.status, nome).toBe(500);
        expect(r.body, nome).toEqual({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
      });
      const com = registros.find((a) => (a[0] as { variaveis?: string[] })?.variaveis);
      expect([...(com![0] as { variaveis: string[] }).variaveis].sort(), nome).toEqual(esperadas);
      expect(JSON.stringify(registros), nome).not.toContain('segredo-exp-9');
      vi.restoreAllMocks();
    }
  });

  it('flag inválida ("sim"): 500 com o nome ASSISTENTE_ATIVO no log, nunca 404 nem o valor', async () => {
    const u = await criar('aluno');
    const registros: unknown[][] = [];
    vi.spyOn(logger, 'error').mockImplementation(((...a: unknown[]) => { registros.push(a); }) as never);
    await comAmbiente({ ASSISTENTE_ATIVO: 'sim' }, async () => { expect((await post(u, { busca: 'frações' })).status).toBe(500); });
    const com = registros.find((a) => (a[0] as { variaveis?: string[] })?.variaveis);
    expect((com![0] as { variaveis: string[] }).variaveis).toEqual(['ASSISTENTE_ATIVO']);
    expect(JSON.stringify(registros)).not.toContain('"sim"');
  });

  it('nenhuma outra rota é afetada: com a configuração do assistente inválida, a busca atual e a listagem da biblioteca respondem como sempre', async () => {
    const u = await criar('professor');
    await comAmbiente({ ASSISTENTE_ATIVO: 'false', ASSISTENTE_LIMITE_POR_MINUTO: 'invalido' }, async () => {
      const pesquisa = await post(u, { busca: 'frações' }, '/api/biblioteca/pesquisa');
      expect(pesquisa.status).toBe(200);
      const lista = await request(app).get('/api/biblioteca/publicacoes').auth(tokens.get(u)!, { type: 'bearer' });
      expect(lista.status).toBe(200);
      const termos = await request(app).get('/api/biblioteca/termos').auth(tokens.get(u)!, { type: 'bearer' });
      expect(termos.status).toBe(200);
    });
  });
});

describe('rota do assistente: isolamento entre usuários', () => {
  it('o limite e a auditoria são por usuário: esgotar o limite de um não afeta o outro', async () => {
    ligar({ limitePorMinuto: 1, limitePorDia: 1000 });
    const p = await criar('professor');
    const a = await criar('aluno');
    await foraDaViradaDoMinuto();
    expect((await post(p, { busca: 'frações' })).status).toBe(200);
    expect((await post(p, { busca: 'frações' })).status).toBe(429);
    expect((await post(a, { busca: 'frações' })).status).toBe(200);
    expect(await usoDo(a)).toBe(2);
    expect((await esperarAuditoria(a, 1)).map((l) => l.resultado)).toEqual(['atendida']);
    expect((await esperarAuditoria(p, 2)).map((l) => l.resultado).sort()).toEqual(['atendida', 'limite_minuto']);
  });
});
