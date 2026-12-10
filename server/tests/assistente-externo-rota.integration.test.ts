import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { substituirConfiguracaoAssistenteParaTeste } from '../src/shared/assistente-config.js';
import { login } from '../src/modules/auth/auth.service.js';
import { reiniciarFonteExternaParaTeste } from '../src/modules/assistente/fonte-externa/externo.service.js';
import { limparValoresPublicadosParaTeste } from '../src/modules/assistente/valores-publicados.js';

// Rota POST /api/biblioteca/assistente/externa (fatia 2). Integração HTTP com PostgreSQL, em série, com FETCH SIMULADO: nenhum teste acessa a
// rede. O espião do fetch é o que prova que a requisição à fonte externa só leva os termos permitidos. Os usuários e as linhas de uso e de
// auditoria criados aqui são removidos no fim (banco descartável terminado em _test). Todos os valores são fictícios.
vi.setConfig({ testTimeout: 90000 });

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Exige banco descartável');

const EXTERNA = '/api/biblioteca/assistente/externa';
const INTERNA = '/api/biblioteca/assistente/pesquisa';
const app = createApp();
const senha = randomUUID();
const usuarios: string[] = [];
const emailsCriados: string[] = [];
const tokens = new Map<string, string>();
let professor = '', aluno = '', psicologo = '', administrador = '';
const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

async function criar(perfil: 'professor' | 'aluno' | 'psicologo' | 'admin'): Promise<string> {
  const id = randomUUID();
  await db.usuario.create({ data: { id, perfil, nome: 'Pessoa fictícia', email: `${id}@example.test`, senhaHash: await bcrypt.hash(senha, 4) } });
  usuarios.push(id);
  tokens.set(id, (await login(`${id}@example.test`, senha)).token);
  return id;
}
const ligar = (extra: Parameters<typeof substituirConfiguracaoAssistenteParaTeste>[0] = {}) =>
  substituirConfiguracaoAssistenteParaTeste({ ativo: true, externoAtivo: true, limitePorMinuto: 100, limitePorDia: 1000, externoTetoDiario: 50, ...extra });
const post = (id: string | null, corpo: unknown, caminho = EXTERNA) => {
  const r = request(app).post(caminho);
  return (id ? r.auth(tokens.get(id)!, { type: 'bearer' }) : r).send(corpo as object);
};
const obra = (titulo = 'Ensino de frações no 6º ano') => ({
  title: titulo, doi: 'https://doi.org/10.1234/exemplo.1', publication_year: 2024, type: 'article', is_retracted: false, language: 'pt',
  authorships: [{ author: { display_name: 'Ana Souza' }, institutions: [{ display_name: 'Universidade Exemplo' }] }],
  primary_location: { landing_page_url: 'https://periodico.exemplo/a/1', source: { display_name: 'Revista de Ensino' } },
  open_access: { is_oa: true, oa_status: 'gold', oa_url: null },
});
const respostaOk = (n = 1) => new Response(JSON.stringify({ results: Array.from({ length: n }, (_, i) => obra(`Obra ${i + 1}`)) }), { status: 200, headers: { 'content-type': 'application/json' } });
let espiao: ReturnType<typeof vi.fn>;
const chamadas = () => espiao.mock.calls.map((c) => ({ url: new URL(String(c[0])), init: c[1] as RequestInit }));

const linhasDeAuditoria = (id: string) =>
  db.$queryRaw<{ papel: string; resultado: string; n_termos: number | null; n_externos: number; n_internos: number }[]>`
    SELECT papel, resultado, n_termos, n_externos, n_internos FROM public.assistente_auditoria WHERE usuario_id = ${id}::uuid ORDER BY ocorrida_em, id`;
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
async function foraDaViradaDoMinuto() {
  const seg = new Date().getSeconds();
  if (seg >= 53) await pausa((61 - seg) * 1000);
}

beforeAll(async () => {
  professor = await criar('professor');
  aluno = await criar('aluno');
  psicologo = await criar('psicologo');
  administrador = await criar('admin');
  limparValoresPublicadosParaTeste();
}, 120000);

beforeEach(() => {
  reiniciarFonteExternaParaTeste();
  espiao = vi.fn(async () => respostaOk());
  vi.stubGlobal('fetch', espiao);
});
afterEach(() => {
  substituirConfiguracaoAssistenteParaTeste(undefined);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM sessoes WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${usuarios}::uuid[])`;
    if (emailsCriados.length) {
      await tx.$executeRaw`DELETE FROM sessoes WHERE usuario_id IN (SELECT id FROM usuarios WHERE email = ANY(${emailsCriados}::text[]))`;
      await tx.$executeRaw`DELETE FROM usuarios WHERE email = ANY(${emailsCriados}::text[])`;
    }
  });
  await db.$disconnect();
}, 120000);

describe('acesso e flags', () => {
  it('sem login: 401', async () => {
    ligar();
    expect((await post(null, { busca: 'frações' })).status).toBe(401);
    expect(espiao).not.toHaveBeenCalled();
  });
  it('flag externa desligada: 404 para professor e aluno, sem rede, sem uso e sem auditoria', async () => {
    ligar({ externoAtivo: false });
    for (const id of [professor, aluno]) expect((await post(id, { busca: 'frações' })).status).toBe(404);
    expect(espiao).not.toHaveBeenCalled();
    expect(await usoDo(professor)).toBe(0);
    expect(await linhasDeAuditoria(professor)).toHaveLength(0);
  });
  it('flag do assistente desligada (mesmo com a externa ligada): 404', async () => {
    ligar({ ativo: false });
    expect((await post(professor, { busca: 'frações' })).status).toBe(404);
    expect(espiao).not.toHaveBeenCalled();
  });
  it('ALUNO não aciona a busca externa: 403, sem rede, sem uso contado e sem auditoria', async () => {
    ligar();
    const r = await post(aluno, { busca: 'frações' });
    expect(r.status).toBe(403);
    expect(r.body).toMatchObject({ success: false, code: 'FORBIDDEN' });
    expect(espiao).not.toHaveBeenCalled();
    expect(await usoDo(aluno)).toBe(0);
    expect(await linhasDeAuditoria(aluno)).toHaveLength(0);
  });
  it('psicólogo e administrador: 403', async () => {
    ligar();
    for (const id of [psicologo, administrador]) expect((await post(id, { busca: 'frações' })).status).toBe(403);
    expect(espiao).not.toHaveBeenCalled();
  });
  it('corpo estrito: campo extra (inclusive "termos"), vazio, só espaços ou acima do tamanho: 400, sem rede e sem auditoria', async () => {
    ligar();
    for (const corpo of [{ busca: 'frações', termos: ['x'] }, { busca: '' }, { busca: '   ' }, { busca: 'a'.repeat(201) }, {}, { busca: 5 }]) {
      expect((await post(professor, corpo)).status, JSON.stringify(corpo).slice(0, 40)).toBe(400);
    }
    expect(espiao).not.toHaveBeenCalled();
    expect(await linhasDeAuditoria(professor)).toHaveLength(0);
  });
});

describe('busca externa do professor', () => {
  it('sucesso: 1 GET ao host fixo só com os termos permitidos; campos vindos da fonte; auditoria atendida', async () => {
    ligar();
    const r = await post(professor, { busca: 'frações e porcentagens' });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toMatchObject({
      estado: 'ok', fonte: 'OpenAlex', termosEnviados: ['fração', 'porcentagem'], naoEnviados: 0, bloqueio: null,
      referencias: [{ titulo: 'Obra 1', autores: ['Ana Souza'], instituicoes: ['Universidade Exemplo'], periodico: 'Revista de Ensino', ano: 2024, doi: '10.1234/exemplo.1', link: 'https://periodico.exemplo/a/1', tipo: 'article', preprint: false, acessoAberto: true }],
    });
    const [c] = chamadas();
    expect(chamadas()).toHaveLength(1);
    expect(c!.url.hostname).toBe('api.openalex.org');
    expect(c!.url.searchParams.get('search')).toBe('fração porcentagem');
    expect(c!.init.method).toBe('GET');
    expect(c!.init.body).toBeUndefined();
    const linhas = await esperarAuditoria(professor, 1);
    expect(linhas[0]).toMatchObject({ papel: 'professor', resultado: 'atendida', n_externos: 1, n_internos: 0, n_termos: 2 });
  });

  it('PRIVACIDADE: o texto livre, nomes, números e palavras fora da lista NUNCA vão na requisição', async () => {
    ligar();
    const r = await post(professor, { busca: 'atividade de frações zzzsegredozzz xyzcolegiozyx 98765' });
    expect(r.status).toBe(200);
    expect(r.body.termosEnviados).toEqual(['atividade', 'fração']);
    expect(r.body.naoEnviados).toBe(2);
    expect(JSON.stringify(r.body)).not.toMatch(/zzzsegredozzz|xyzcolegiozyx|98765/);
    const [c] = chamadas();
    const bruto = JSON.stringify([...chamadas().map((x) => [x.url.toString(), x.init])]);
    expect(c!.url.searchParams.get('search')).toBe('atividade fração');
    expect(bruto).not.toMatch(/zzzsegredozzz|xyzcolegiozyx|98765/);
    for (const [chave] of c!.url.searchParams) expect(['search', 'filter', 'per_page', 'select']).toContain(chave);
    expect(Object.keys(c!.init.headers as object).map((h) => h.toLowerCase())).toEqual(['accept', 'user-agent']);
    // nada do usuário na requisição: nem o id, nem o e-mail
    expect(bruto).not.toContain(professor);
    expect(bruto).not.toContain('example.test');
  });

  it.each([
    ['e-mail', 'frações contato ana@escola.exemplo', 'dados_pessoais'],
    ['telefone', 'frações ligar (11) 91234-5678', 'dados_pessoais'],
    ['CPF', 'frações 529.982.247-25', 'dados_pessoais'],
    ['UUID', 'frações 123e4567-e89b-12d3-a456-426614174000', 'dados_pessoais'],
    ['saúde de uma pessoa', 'meu aluno com TDAH precisa de frações', 'dados_pessoais'],
    ['laudo', 'laudo do aluno e adaptação curricular', 'dados_pessoais'],
    ['medicamento', 'aluno medicado com ritalina leitura', 'dados_pessoais'],
    ['contexto pessoal', 'frações para a minha turma de 6º ano', 'contexto_pessoal'],
    ['turma', 'turma 7A porcentagem', 'contexto_pessoal'],
    ['nome provável', 'atividades de frações para o João', 'nome_provavel'],
    ['nome de escola', 'frações Escola Municipal Machado', 'nome_provavel'],
    ['sem palavras permitidas', 'xyz qwerty', 'termos_insuficientes'],
  ])('bloqueia %s: nenhuma chamada de rede, 200 bloqueada, sem o texto na resposta', async (_nome, busca, motivo) => {
    ligar();
    const r = await post(professor, { busca });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ estado: 'bloqueada', bloqueio: motivo, termosEnviados: [], referencias: [] });
    expect(typeof r.body.orientacao).toBe('string');
    expect(espiao).not.toHaveBeenCalled();
    for (const trecho of ['ana@escola', '91234', '529.982', '123e4567', 'TDAH', 'ritalina', 'João', 'Machado']) expect(JSON.stringify(r.body)).not.toContain(trecho);
  });

  it('fonte indisponível (rede caiu): 200 indisponivel, sem 500; auditoria sem_resultado', async () => {
    ligar();
    espiao.mockImplementation(async () => { throw new TypeError('fetch failed'); });
    const antes = (await linhasDeAuditoria(professor)).length;
    const r = await post(professor, { busca: 'geometria plana' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ estado: 'indisponivel', referencias: [], termosEnviados: ['geometria', 'plana'] });
    const l = await esperarAuditoria(professor, antes + 1);
    expect(l[l.length - 1]).toMatchObject({ resultado: 'sem_resultado', n_externos: 0 });
  });

  it('fonte responde 429: indisponivel, circuito aberto (a segunda busca não chama a rede)', async () => {
    ligar();
    espiao.mockImplementation(async () => new Response('{}', { status: 429, headers: { 'retry-after': '120' } }));
    expect((await post(professor, { busca: 'ciclo da água' })).body.estado).toBe('indisponivel');
    expect((await post(professor, { busca: 'sistema solar' })).body.estado).toBe('indisponivel');
    expect(espiao).toHaveBeenCalledTimes(1);
  });

  it('zero resultados: sem_resultado', async () => {
    ligar();
    espiao.mockImplementation(async () => new Response(JSON.stringify({ results: [] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const r = await post(professor, { busca: 'fotossíntese' });
    expect(r.body).toMatchObject({ estado: 'sem_resultado', referencias: [], termosEnviados: ['fotossíntese'] });
  });

  it('obra retratada nunca aparece; preprint é identificado', async () => {
    ligar();
    espiao.mockImplementation(async () => new Response(JSON.stringify({ results: [{ ...obra('Retratada'), is_retracted: true }, { ...obra('Preprint'), type: 'preprint' }] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const r = await post(professor, { busca: 'gamificação na educação' });
    expect(r.body.referencias.map((x: { titulo: string }) => x.titulo)).toEqual(['Preprint']);
    expect(r.body.referencias[0]).toMatchObject({ tipo: 'preprint', preprint: true });
  });

  it('teto diário GLOBAL: depois dele, limite_externo sem chamar a rede', async () => {
    ligar({ externoTetoDiario: 1 });
    expect((await post(professor, { busca: 'regiões do Brasil' })).body.estado).toBe('ok');
    const r = await post(professor, { busca: 'educação ambiental' });
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe('limite_externo');
    expect(espiao).toHaveBeenCalledTimes(1);
  });

  it('limite por usuário: 429 com Retry-After e a fonte não é chamada', async () => {
    await foraDaViradaDoMinuto();
    const outro = await criar('professor');
    ligar({ limitePorMinuto: 1, limitePorDia: 10 });
    expect((await post(outro, { busca: 'avaliação formativa' })).status).toBe(200);
    const r = await post(outro, { busca: 'adaptação curricular' });
    expect(r.status).toBe(429);
    expect(r.body).toMatchObject({ success: false, code: 'RATE_LIMITED', janela: 'minuto' });
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    expect(espiao).toHaveBeenCalledTimes(1);
    const l = await esperarAuditoria(outro, 2);
    expect(l.map((x) => x.resultado)).toEqual(['atendida', 'limite_minuto']);
  });

  it('o limite de uso conta também a busca bloqueada (como na busca interna)', async () => {
    ligar();
    const outro = await criar('professor');
    await post(outro, { busca: 'frações ana@escola.exemplo' });
    expect(await usoDo(outro)).toBeGreaterThan(0);
  });
});

describe('a busca interna não muda e não usa a rede', () => {
  it('flag externa desligada: a resposta do professor não tem o campo fonteExterna (idêntica à fatia 1)', async () => {
    ligar({ externoAtivo: false });
    const r = await post(professor, { busca: 'frações' }, INTERNA);
    expect(r.status).toBe(200);
    expect('fonteExterna' in r.body).toBe(false);
    expect(espiao).not.toHaveBeenCalled();
  });
  it('flag ligada: o PROFESSOR recebe a prévia dos termos (sem rede); o ALUNO não recebe nada', async () => {
    ligar();
    const p = await post(professor, { busca: 'frações e porcentagens' }, INTERNA);
    expect(p.body.fonteExterna).toEqual({ fonte: 'OpenAlex', disponivel: true, termos: ['fração', 'porcentagem'], naoEnviados: 0, bloqueio: null });
    const a = await post(aluno, { busca: 'frações e porcentagens' }, INTERNA);
    expect(a.status).toBe(200);
    expect('fonteExterna' in a.body).toBe(false);
    expect(espiao).not.toHaveBeenCalled();
  });
  it('a prévia de uma busca com contexto pessoal vem bloqueada e sem termos; a recusada não traz prévia', async () => {
    ligar();
    const b = await post(professor, { busca: 'atividade para minha turma de frações' }, INTERNA);
    expect(b.body.fonteExterna).toMatchObject({ disponivel: false, termos: [], bloqueio: 'contexto_pessoal' });
    const r = await post(professor, { busca: 'frações ana@escola.exemplo' }, INTERNA);
    expect(r.body.estado).toBe('recusada');
    expect('fonteExterna' in r.body).toBe(false);
    expect(espiao).not.toHaveBeenCalled();
  });
  it('o texto da prévia nunca contém palavras fora da lista', async () => {
    ligar();
    const p = await post(professor, { busca: 'frações zzzsegredozzz' }, INTERNA);
    expect(JSON.stringify(p.body.fonteExterna)).not.toContain('zzzsegredozzz');
    expect(p.body.fonteExterna.naoEnviados).toBe(1);
  });
});

describe('cadastro público (bloco A): não cria professor, logo não consome a cota externa', () => {
  it('POST /api/auth/register com perfil professor (ou qualquer outro) é recusado; sem perfil cria ALUNO', async () => {
    for (const perfil of ['professor', 'admin', 'psicologo']) {
      const r = await request(app).post('/api/auth/register').send({ nome: 'Pessoa Fictícia', email: `${randomUUID()}@example.test`, senha: 'senha-fortissima-123', perfil });
      expect(r.status, perfil).toBe(400);
    }
    const email = `${randomUUID()}@example.test`;
    emailsCriados.push(email);
    const ok = await request(app).post('/api/auth/register').send({ nome: 'Pessoa Fictícia', email, senha: 'senha-fortissima-123' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.perfil).toBe('aluno');
    const comAluno = await request(app).post('/api/auth/register').send({ nome: 'Pessoa Fictícia', email: `${randomUUID()}@example.test`, senha: 'senha-fortissima-123', perfil: 'aluno' });
    emailsCriados.push(comAluno.body?.data?.email ?? '');
    expect(comAluno.status).toBe(201);
    // e esse aluno recém-criado não aciona a busca externa
    ligar();
    const entrada = await login(email, 'senha-fortissima-123');
    const r = await request(app).post(EXTERNA).auth(entrada.token, { type: 'bearer' }).send({ busca: 'frações' });
    expect(r.status).toBe(403);
    expect(espiao).not.toHaveBeenCalled();
  });
});
