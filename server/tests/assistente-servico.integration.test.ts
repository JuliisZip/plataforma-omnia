import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { substituirConfiguracaoAssistenteParaTeste } from '../src/shared/assistente-config.js';
import { z } from '../src/shared/validation.js';
import { pesquisar } from '../src/modules/biblioteca/pesquisa.js';
import {
  ErroDeLimiteDoAssistente, FalhaDoAssistente, pesquisarComAssistente, registrarAuditoria, type EntradaDoAssistente, type PapelDoAssistente,
} from '../src/modules/assistente/assistente.service.js';
import { arquivarVersao, carregarVersao, publicarVersao, validarArquivoSinonimos } from '../src/modules/assistente/sinonimos.js';
import { limparValoresPublicadosParaTeste } from '../src/modules/assistente/valores-publicados.js';

// Orquestrador do assistente (E7a). Integração com PostgreSQL, em série, só com dados do próprio arquivo, para os DOIS papéis. Escolas,
// usuários, publicações, versões de sinônimos, linhas de uso e de auditoria criados aqui são removidos no fim (limpeza com
// session_replication_role = replica, só em banco terminado em _test). Textos e valores são fictícios.
vi.setConfig({ testTimeout: 90000 });

const ESCOLA = randomUUID(), ESCOLA2 = randomUUID(), PUBLICADOR = randomUUID(), PUBLICADOR2 = randomUUID(), VINCULO = randomUUID(), VINCULO2 = randomUUID();
const ADMIN_EMAIL = `${randomUUID()}@example.test`;
const usuarios: string[] = [PUBLICADOR, PUBLICADOR2];
const versoes: number[] = [];
const minhas = new Map<string, string>(); // id -> título
let admin = '';

const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;
const contexto = { campos, ativo };
type Linha = { id: string; titulo: string };
const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const meus = (internos: unknown[]) => (internos as Linha[]).filter((x) => minhas.has(x.id)).map((x) => x.titulo).sort();

async function usuario(perfil: PapelDoAssistente): Promise<string> {
  const u = await db.usuario.create({ data: { nome: `Teste do assistente (${perfil})`, email: `${randomUUID()}@example.test`, senhaHash: 'inutilizavel', perfil } });
  usuarios.push(u.id);
  return u.id;
}
async function publicacao(titulo: string, disciplina = 'Matemática', nivel = '6º ano', escola = ESCOLA, vinculo = VINCULO): Promise<string> {
  const id = randomUUID();
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`
      INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
      VALUES (${id}::uuid,${escola}::uuid,gen_random_uuid(),${vinculo}::uuid,gen_random_uuid(),1,'Teste','Escola de teste','1','termos',false,${titulo},'',${disciplina},${nivel},'{}','{}')`;
  });
  minhas.set(id, titulo);
  return id;
}
async function versao(grupos: string[][], publicar = true): Promise<number> {
  const r = await validarArquivoSinonimos({ grupos: grupos.map((termos) => ({ termos })) });
  if (!r.ok) throw new Error('arquivo de teste inválido: ' + JSON.stringify(r.problemas));
  const c = await carregarVersao(r.arquivo, ADMIN_EMAIL);
  versoes.push(c.numero);
  if (publicar) await publicarVersao(c.numero);
  return c.numero;
}
async function arquivarSePublicada() {
  const [v] = await db.$queryRaw<{ numero: number }[]>`SELECT numero FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
  if (v) await arquivarVersao(v.numero);
}
const entrada = (usuarioId: string, papel: PapelDoAssistente, busca: string, mais: Partial<EntradaDoAssistente> = {}): EntradaDoAssistente => ({
  usuarioId, papel, escola: ESCOLA, busca, ...mais,
});
const linhasDeAuditoria = (usuarioId: string) =>
  db.$queryRaw<{ id: string; papel: string; resultado: string; tamanho_consulta: number | null; n_termos: number | null; duracao_ms: number | null; n_internos: number; n_externos: number; versao_sinonimos_id: string | null }[]>`
    SELECT id, papel, resultado, tamanho_consulta, n_termos, duracao_ms, n_internos, n_externos, versao_sinonimos_id
      FROM public.assistente_auditoria WHERE usuario_id = ${usuarioId}::uuid ORDER BY ocorrida_em, id`;
// A rota grava a auditoria DEPOIS de res.json(): o teste espera a linha aparecer, com prazo, em vez de lê-la logo em seguida.
async function esperarAuditoria(usuarioId: string, quantas: number, prazoMs = 8000) {
  const fim = Date.now() + prazoMs;
  for (;;) {
    const l = await linhasDeAuditoria(usuarioId);
    if (l.length >= quantas) return l;
    if (Date.now() > fim) throw new Error(`a linha de auditoria não apareceu em ${prazoMs} ms (há ${l.length} de ${quantas})`);
    await pausa(50);
  }
}
const usoDo = async (usuarioId: string) =>
  (await db.$queryRaw<{ c: number }[]>`SELECT COALESCE(sum(contagem), 0)::int AS c FROM public.assistente_uso WHERE usuario_id = ${usuarioId}::uuid`)[0]!.c;
const assinatura = (r: { estado: string; internos: unknown[]; externos: unknown[] }) =>
  JSON.stringify([r.estado, (r.internos as { id: string }[]).map((x) => x.id), (r.externos as { url: string }[]).map((x) => x.url)]);

beforeAll(async () => {
  const [p] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
  expect(p?.n, 'o banco de teste não pode ter versão publicada de fora deste arquivo').toBe(0);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    for (const [e, u, v] of [[ESCOLA, PUBLICADOR, VINCULO], [ESCOLA2, PUBLICADOR2, VINCULO2]] as const) {
      await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${e}::uuid, 'Escola de teste do assistente')`;
      await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${u}::uuid, 'Professor publicador', ${`${randomUUID()}@example.test`}, 'inutilizavel', 'professor', now())`;
      await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${v}::uuid, ${e}::uuid, ${u}::uuid, 'professor', now() - interval '1 day', 'teste')`;
    }
  });
  admin = (await db.usuario.create({ data: { nome: 'Admin de teste do assistente', email: ADMIN_EMAIL, senhaHash: 'inutilizavel', perfil: 'admin' } })).id;
  usuarios.push(admin);
  for (const t of ['Frações equivalentes na reta', 'Comparar frações com desenhos', 'Sobre uma porção de arroz']) await publicacao(t);
  await publicacao('Ordem de frações negativas', 'Matemática', '7º ano');
  await publicacao('Leitura de poemas rimados', 'Língua Portuguesa', '7º ano');
  await publicacao('Material da escola suspensa', 'Matemática', '6º ano', ESCOLA2, VINCULO2);
  limparValoresPublicadosParaTeste();
}, 120000);

afterEach(() => substituirConfiguracaoAssistenteParaTeste(undefined));

afterAll(async () => {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? '')) throw new Error('Limpeza com session_replication_role só é permitida em banco terminado em _test.');
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_termos WHERE versao_id IN (SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${versoes}::int[]))`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${versoes}::int[])`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ANY(${[ESCOLA, ESCOLA2]}::uuid[])`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ANY(${[ESCOLA, ESCOLA2]}::uuid[])`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ANY(${[ESCOLA, ESCOLA2]}::uuid[])`;
  });
  await db.$disconnect();
}, 120000);

describe.each(['professor', 'aluno'] as const)('assistente: papel %s', (papel) => {
  it('recusa por categoria sem repetir o trecho: 200 recusada, orientação só com a categoria, conta no limite e gera a auditoria certa', async () => {
    const u = await usuario(papel);
    const casos: [string, string, string][] = [
      ['email', 'meu e-mail é joao.silva@escola.exemplo, atividade de frações', 'joao.silva@escola.exemplo'],
      ['uuid', 'o código 123e4567-e89b-12d3-a456-426614174000 da turma', '123e4567-e89b-12d3-a456-426614174000'],
      ['cpf', 'cpf 529.982.247-25 do responsável', '529.982.247-25'],
      ['telefone', 'ligar para (11) 912345678 sobre frações', '912345678'],
    ];
    for (const [categoria, texto, trecho] of casos) {
      const { resposta, auditoria } = await pesquisarComAssistente(entrada(u, papel, texto), contexto);
      expect(resposta.estado).toBe('recusada');
      expect(resposta.internos).toEqual([]);
      expect(resposta.externos).toEqual([]);
      expect(resposta.assistente.dadosPessoais.recusa?.categoria).toBe(categoria);
      expect(resposta.assistente.textoUsado).toBe('');
      const serializado = JSON.stringify({ resposta, auditoria });
      expect(serializado).not.toContain(trecho);
      expect(serializado).not.toContain(texto);
      expect(auditoria).toMatchObject({ resultado: 'recusada_dado_pessoal', papel, usuarioId: u, nInternos: 0, nExternos: 0, versaoSinonimosId: null });
      expect(auditoria.tamanhoConsulta).toBe([...texto].length);
    }
    expect(await usoDo(u)).toBe(casos.length * 2); // minuto + dia: a recusa conta no limite
  });

  it('limite do minuto: restante diminui; a recusa também conta; na tentativa seguinte ao limite vem o 429 com Retry-After e a auditoria limite_minuto', async () => {
    substituirConfiguracaoAssistenteParaTeste({ limitePorMinuto: 3, limitePorDia: 100 });
    const u = await usuario(papel);
    const agora = new Date('2026-12-07T15:30:20.500Z');
    const a = await pesquisarComAssistente(entrada(u, papel, 'frações equivalentes'), contexto, { agora });
    expect(a.resposta.assistente.limite.minuto).toMatchObject({ limite: 3, restante: 2 });
    expect(a.resposta.assistente.limite.dia).toMatchObject({ limite: 100, restante: 99 });
    const b = await pesquisarComAssistente(entrada(u, papel, 'escreva para x@y.exemplo'), contexto, { agora }); // recusada, mas conta
    expect(b.resposta.estado).toBe('recusada');
    expect(b.resposta.assistente.limite.minuto.restante).toBe(1);
    await pesquisarComAssistente(entrada(u, papel, 'poemas rimados'), contexto, { agora });
    const erro = await pesquisarComAssistente(entrada(u, papel, 'frações'), contexto, { agora }).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroDeLimiteDoAssistente);
    expect(erro).toMatchObject({ status: 429, code: 'RATE_LIMITED', janela: 'minuto', retryAfter: 40, extras: { janela: 'minuto', retryAfter: 40 } });
    expect(erro.message).toMatch(/limite de buscas por minuto.*40 segundos/);
    expect(erro.auditoria).toMatchObject({ resultado: 'limite_minuto', papel, usuarioId: u, nInternos: 0 });
  });

  it('o 429 tem precedência sobre a recusa: no limite, uma consulta com e-mail devolve 429, não a mensagem de recusa', async () => {
    substituirConfiguracaoAssistenteParaTeste({ limitePorMinuto: 1, limitePorDia: 100 });
    const u = await usuario(papel);
    const agora = new Date('2026-12-07T15:30:20.500Z');
    await pesquisarComAssistente(entrada(u, papel, 'frações'), contexto, { agora });
    const erro = await pesquisarComAssistente(entrada(u, papel, 'fale com ana@escola.exemplo'), contexto, { agora }).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroDeLimiteDoAssistente);
    expect(JSON.stringify(erro.auditoria)).not.toContain('ana@');
  });

  it('limite do dia: minutos diferentes não estouram o minuto; a quarta consulta do dia recebe 429 "dia" (auditoria limite_dia) e o Retry-After vai até a meia-noite de São Paulo', async () => {
    substituirConfiguracaoAssistenteParaTeste({ limitePorMinuto: 5, limitePorDia: 3 });
    const u = await usuario(papel);
    const base = Date.parse('2026-12-07T15:00:20.500Z');
    for (let i = 0; i < 3; i++) await pesquisarComAssistente(entrada(u, papel, 'frações'), contexto, { agora: new Date(base + i * 60_000) });
    const erro = await pesquisarComAssistente(entrada(u, papel, 'frações'), contexto, { agora: new Date(base + 3 * 60_000) }).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroDeLimiteDoAssistente);
    expect(erro).toMatchObject({ status: 429, janela: 'dia' });
    expect(erro.retryAfter).toBe(11 * 3600 + 56 * 60 + 40); // 15:03:20,5 UTC = 12:03:20,5 em SP; faltam 11h56m39,5s -> 11h56m40s
    expect(erro.auditoria.resultado).toBe('limite_dia');
  });

  it('inferência: disciplina e nível saem do texto e viram filtro; o filtro explícito vence; semFiltrosInferidos desliga; só filtro não sobra tema', async () => {
    const u = await usuario(papel);
    const a = await pesquisarComAssistente(entrada(u, papel, 'frações do 6º ano de matemática'), contexto);
    expect(a.resposta.assistente.filtrosInferidos).toEqual({ disciplina: 'Matemática', nivel: '6º ano' });
    expect(a.resposta.assistente.textoUsado).toBe('frações'); // 5.36: as palavras de ligação soltas nas pontas saem (antes: 'frações do de')
    expect(a.resposta.estado).toBe('interno');
    expect(meus(a.resposta.internos)).toEqual(['Comparar frações com desenhos', 'Frações equivalentes na reta']);
    expect(meus(a.resposta.internos)).not.toContain('Ordem de frações negativas'); // 7º ano

    const explicita = await pesquisarComAssistente(entrada(u, papel, 'frações do 6º ano', { disciplina: 'Língua Portuguesa' }), contexto);
    expect(explicita.resposta.assistente.filtrosInferidos.disciplina).toBeNull(); // o explícito vence: nada é inferido para a disciplina
    expect(explicita.resposta.assistente.filtrosInferidos.nivel).toBe('6º ano');
    expect(meus(explicita.resposta.internos)).toEqual([]); // nenhuma de Língua Portuguesa no 6º ano

    const sem = await pesquisarComAssistente(entrada(u, papel, 'frações do 6º ano de matemática', { semFiltrosInferidos: ['nivel'] }), contexto);
    expect(sem.resposta.assistente.filtrosInferidos).toEqual({ disciplina: 'Matemática', nivel: null });
    expect(meus(sem.resposta.internos)).toContain('Ordem de frações negativas'); // sem o filtro de nível, a de 7º ano volta

    const soFiltros = await pesquisarComAssistente(entrada(u, papel, 'matemática 6º ano'), contexto);
    expect(soFiltros.resposta.estado).toBe('reformular');
    expect(soFiltros.resposta.assistente.filtrosInferidos).toEqual({ disciplina: 'Matemática', nivel: '6º ano' });
    expect(soFiltros.auditoria).toMatchObject({ resultado: 'sem_resultado', nTermos: 0 });
  });

  it('sinônimos: o termo digitado aciona o grupo da versão publicada (por radical) e a resposta traz versão, termos acrescentados e se truncou', async () => {
    await arquivarSePublicada();
    const u = await usuario(papel);
    const antes = await pesquisarComAssistente(entrada(u, papel, 'porções'), contexto);
    expect(antes.resposta.assistente.sinonimos).toEqual({ versao: null, termosAcrescentados: 0, truncado: false });
    const v = await versao([['fração', 'porção']]);
    const r = await pesquisarComAssistente(entrada(u, papel, 'Frações'), contexto);
    expect(r.resposta.assistente.sinonimos).toEqual({ versao: v, termosAcrescentados: 1, truncado: false });
    expect(meus(r.resposta.internos)).toContain('Sobre uma porção de arroz'); // recuperada pelo sinônimo
    expect(r.auditoria.versaoSinonimosId).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.auditoria).toMatchObject({ resultado: 'atendida', nTermos: 1 });
    await arquivarVersao(v);
  });

  it('lista vazia: o resultado é o de pesquisar() (mesmo estado, mesma ordem de internos e externos)', async () => {
    await arquivarSePublicada();
    const u = await usuario(papel);
    for (const t of ['frações equivalentes', 'poemas rimados', 'ordem de frações', 'reta', 'palavra zzqqxx inexistente', 'atividades', 'FRAÇÕES']) {
      const velho = await pesquisar(t, undefined, undefined, 1, false, u, ESCOLA, campos, ativo);
      const novo = await pesquisarComAssistente(entrada(u, papel, t), contexto);
      expect(assinatura(novo.resposta), t).toBe(assinatura(velho));
      expect(novo.resposta.assistente.sinonimos.versao).toBeNull();
    }
  });

  it('visibilidade: publicação retirada e escola suspensa continuam bloqueadas', async () => {
    const u = await usuario(papel);
    const id = await publicacao('Pigmento retirado hoje');
    expect(meus((await pesquisarComAssistente(entrada(u, papel, 'pigmento retirado'), contexto)).resposta.internos)).toEqual(['Pigmento retirado hoje']);
    await db.$executeRaw`UPDATE biblioteca_publicacoes SET retirada_em = now() WHERE id = ${id}::uuid`;
    expect(meus((await pesquisarComAssistente(entrada(u, papel, 'pigmento retirado'), contexto)).resposta.internos)).toEqual([]);

    expect(meus((await pesquisarComAssistente(entrada(u, papel, 'escola suspensa'), contexto)).resposta.internos)).toEqual(['Material da escola suspensa']);
    await db.$executeRaw`UPDATE instituicoes SET ativa = false, encerrada_em = now() WHERE id = ${ESCOLA2}::uuid`;
    limparValoresPublicadosParaTeste();
    expect(meus((await pesquisarComAssistente(entrada(u, papel, 'escola suspensa'), contexto)).resposta.internos)).toEqual([]);
    await db.$executeRaw`UPDATE instituicoes SET ativa = true, encerrada_em = NULL WHERE id = ${ESCOLA2}::uuid`;
    limparValoresPublicadosParaTeste();
  });

  it('auditoria: uma linha por consulta, gravada DEPOIS da resposta (o teste espera a linha), só com números e papel, sem texto livre', async () => {
    const u = await usuario(papel);
    const texto = 'frações equivalentes na reta';
    const { resposta, auditoria } = await pesquisarComAssistente(entrada(u, papel, texto), contexto);
    expect(await linhasDeAuditoria(u)).toHaveLength(0); // o serviço não grava: quem grava é a rota, depois de res.json
    setTimeout(() => void registrarAuditoria(auditoria), 200); // como a rota: depois de enviar, sem esperar
    const [linha] = await esperarAuditoria(u, 1);
    expect(linha).toMatchObject({ papel, resultado: 'atendida', tamanho_consulta: [...texto].length, n_termos: auditoria.nTermos, n_internos: resposta.internos.length, n_externos: 0, versao_sinonimos_id: null });
    expect(linha!.duracao_ms).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(linha)).not.toContain('frações');
    expect(JSON.stringify(auditoria)).not.toContain('equivalentes');
  });

  it('auditoria `erro`: falha depois do limite vira FalhaDoAssistente com mensagem fixa e linha só com papel, usuário, tamanho e duração', async () => {
    const u = await usuario(papel);
    limparValoresPublicadosParaTeste();
    const texto = 'consulta com texto reconhecível xyzzy';
    const erro = await pesquisarComAssistente(entrada(u, papel, texto), { campos, ativo: Prisma.sql`p.coluna_que_nao_existe = 1` }).catch((e) => e);
    expect(erro).toBeInstanceOf(FalhaDoAssistente);
    expect(erro.message).toBe('Falha no assistente de pesquisa');
    expect(erro.auditoria).toMatchObject({ resultado: 'erro', papel, usuarioId: u, nTermos: null, nInternos: 0, nExternos: 0, versaoSinonimosId: null });
    expect(erro.auditoria.tamanhoConsulta).toBe([...texto].length);
    expect(JSON.stringify(erro.auditoria)).not.toContain('xyzzy');
    expect(erro.message).not.toContain('xyzzy');
    void registrarAuditoria(erro.auditoria);
    const [linha] = await esperarAuditoria(u, 1);
    expect(linha).toMatchObject({ resultado: 'erro', papel, n_termos: null });
    limparValoresPublicadosParaTeste();
  });

  it('validação: tamanho acima do máximo e formato inválido dão erro de validação ANTES do filtro e do limite (nada é contado nem auditado)', async () => {
    substituirConfiguracaoAssistenteParaTeste({ consultaMaxCaracteres: 50 });
    const u = await usuario(papel);
    const longa = 'frações '.repeat(7) + ' contato joao@escola.exemplo'; // acima de 50 e com um e-mail: a validação vem antes da recusa
    for (const corpo of [longa, '', '   ']) {
      const erro = await pesquisarComAssistente(entrada(u, papel, corpo), contexto).catch((e) => e);
      expect(erro, JSON.stringify(corpo)).toBeInstanceOf(z.ZodError);
    }
    expect(await pesquisarComAssistente(entrada(u, papel, 'x'.repeat(50)), contexto).then((r) => r.resposta.estado)).not.toBe('recusada');
    for (const mais of [{ pagina: 0 }, { pagina: 10001 }, { pagina: 1.5 }, { disciplina: 'd'.repeat(101) }, { nivel: 'n'.repeat(81) }, { semFiltrosInferidos: ['x' as never] }, { semFiltrosInferidos: ['disciplina', 'nivel', 'nivel'] as never }])
      expect(await pesquisarComAssistente(entrada(u, papel, 'frações', mais), contexto).catch((e) => e), JSON.stringify(mais)).toBeInstanceOf(z.ZodError);
    expect(await usoDo(u)).toBe(2); // só a consulta válida de 50 caracteres contou (minuto + dia)
    expect(await linhasDeAuditoria(u)).toHaveLength(0);
  });

  it('aviso de nome próprio: avisa para "João", não avisa para disciplina, nível nem acento diferente; o texto buscado não muda', async () => {
    const u = await usuario(papel);
    const aviso = async (t: string) => (await pesquisarComAssistente(entrada(u, papel, t), contexto)).resposta.assistente.dadosPessoais.avisoNomeProvavel;
    expect(await aviso('atividades de frações para o João')).toBe(true);
    expect(await aviso('atividades de Matemática')).toBe(false);
    expect(await aviso('poemas de Língua Portuguesa')).toBe(false);
    expect(await aviso('poemas de Lingua Portuguesa')).toBe(false); // sem acento: a comparação usa a forma dobrada pelo banco
    expect(await aviso('frações no 6º Ano do Ensino Médio')).toBe(false); // palavras de nível
    const r = await pesquisarComAssistente(entrada(u, papel, 'frações para o João'), contexto);
    expect(r.resposta.assistente.textoUsado).toBe('frações para o João'); // o aviso não altera nem remove o texto
    expect(JSON.stringify(r.resposta.assistente.dadosPessoais)).not.toContain('João');
  });

  it('termos não encontrados: só o que nenhuma publicação ativa contém; um sinônimo achado tira a unidade da lista', async () => {
    await arquivarSePublicada();
    const u = await usuario(papel);
    const a = await pesquisarComAssistente(entrada(u, papel, 'frações zzqqxx'), contexto);
    expect(a.resposta.assistente.termosNaoEncontrados).toEqual(['zzqqxx']);
    const v = await versao([['bicicleta', 'porção']]);
    const b = await pesquisarComAssistente(entrada(u, papel, 'bicicleta'), contexto); // "porção" existe em publicação: a unidade foi achada
    expect(b.resposta.assistente.termosNaoEncontrados).toEqual([]);
    await arquivarVersao(v);
    const c = await pesquisarComAssistente(entrada(u, papel, 'bicicleta'), contexto); // sem o sinônimo, "bicicleta" não existe
    expect(c.resposta.assistente.termosNaoEncontrados).toEqual(['bicicleta']);
    const muitos = await pesquisarComAssistente(entrada(u, papel, 'frações ' + Array.from({ length: 15 }, (_, i) => `qqzz${String.fromCharCode(97 + i)}x`).join(' ')), contexto);
    expect(muitos.resposta.assistente.termosNaoEncontrados).toHaveLength(12); // limite de 12 itens
    expect(muitos.resposta.assistente.termosNaoEncontrados).not.toContain('frações');
  });
});

describe.each(['professor', 'aluno'] as const)('assistente: contorno do filtro inferido, papel %s', (papel) => {
  it('filtro inferido ERRADO esvazia a busca interna: repete sem ele, devolve interno com filtrosRelaxados e conta UMA consulta e UMA auditoria', async () => {
    const u = await usuario(papel);
    // "6º ano" é inferido, mas o poema é do 7º ano: com o filtro a busca interna dá zero.
    const r = await pesquisarComAssistente(entrada(u, papel, 'poemas rimados do 6º ano'), contexto);
    expect(r.resposta.estado).toBe('interno');
    expect(r.resposta.assistente.filtrosRelaxados).toBe(true);
    expect(r.resposta.assistente.filtrosInferidos).toEqual({ disciplina: null, nivel: '6º ano' }); // o que foi deduzido continua visível
    expect(meus(r.resposta.internos)).toEqual(['Leitura de poemas rimados']);
    expect(r.resposta.externos).toEqual([]);
    expect(await usoDo(u)).toBe(2); // um incremento no minuto e um no dia: o contorno não conta de novo
    expect(r.auditoria).toMatchObject({ resultado: 'atendida', nInternos: 1, nExternos: 0, papel, usuarioId: u });
    void registrarAuditoria(r.auditoria);
    expect(await esperarAuditoria(u, 1)).toHaveLength(1);
    await pausa(300);
    expect(await linhasDeAuditoria(u)).toHaveLength(1); // uma linha só
  });

  it('filtro inferido que acha resultado NÃO é relaxado; sem filtro inferido nada muda', async () => {
    const u = await usuario(papel);
    const a = await pesquisarComAssistente(entrada(u, papel, 'frações do 6º ano'), contexto);
    expect(a.resposta.assistente.filtrosRelaxados).toBe(false);
    expect(meus(a.resposta.internos)).not.toContain('Ordem de frações negativas'); // o filtro do 6º ano continua valendo
    const b = await pesquisarComAssistente(entrada(u, papel, 'frações equivalentes'), contexto);
    expect(b.resposta.assistente.filtrosRelaxados).toBe(false);
    expect(b.resposta.assistente.filtrosInferidos).toEqual({ disciplina: null, nivel: null });
    const velho = await pesquisar('frações equivalentes', undefined, undefined, 1, false, u, ESCOLA, campos, ativo);
    expect(assinatura(b.resposta)).toBe(assinatura(velho));
  });

  it('filtro EXPLÍCITO nunca é relaxado: com o nível explícito errado o resultado continua vazio e filtrosRelaxados é falso', async () => {
    const u = await usuario(papel);
    const r = await pesquisarComAssistente(entrada(u, papel, 'poemas rimados', { nivel: '6º ano' }), contexto);
    expect(r.resposta.assistente.filtrosRelaxados).toBe(false);
    expect(meus(r.resposta.internos)).toEqual([]);
    expect(r.resposta.estado === 'vazio' || r.resposta.estado === 'externo').toBe(true);
  });

  it('com filtro explícito E inferido: só o inferido é relaxado; o explícito continua aplicado', async () => {
    const u = await usuario(papel);
    // disciplina inferida (Matemática) está errada; o nível explícito (7º ano) está certo: relaxar o inferido acha o poema do 7º ano
    const certo = await pesquisarComAssistente(entrada(u, papel, 'poemas rimados de matemática', { nivel: '7º ano' }), contexto);
    expect(certo.resposta.assistente).toMatchObject({ filtrosRelaxados: true, filtrosInferidos: { disciplina: 'Matemática', nivel: null } });
    expect(meus(certo.resposta.internos)).toEqual(['Leitura de poemas rimados']);
    // nível explícito errado (6º ano): mesmo relaxando o inferido, o explícito esvazia: nada de relaxar, nada de poema
    const errado = await pesquisarComAssistente(entrada(u, papel, 'poemas rimados de língua portuguesa', { nivel: '6º ano' }), contexto);
    expect(errado.resposta.assistente.filtrosRelaxados).toBe(false);
    expect(errado.resposta.assistente.filtrosInferidos.disciplina).toBe('Língua Portuguesa');
    expect(meus(errado.resposta.internos)).toEqual([]);
  });

  it('se a busca sem os filtros inferidos também esvazia, segue o fluxo normal (catálogo externo ou vazio) e não marca relaxado', async () => {
    const u = await usuario(papel);
    const r = await pesquisarComAssistente(entrada(u, papel, 'zzqqxx do 6º ano'), contexto);
    expect(r.resposta.assistente.filtrosRelaxados).toBe(false);
    expect(['vazio', 'externo']).toContain(r.resposta.estado);
    expect(r.resposta.internos).toEqual([]);
    expect(await usoDo(u)).toBe(2);
  });
});

describe('assistente: isolamento entre usuários', () => {
  it('o limite e a auditoria são por usuário: esgotar o limite do professor não afeta o aluno', async () => {
    substituirConfiguracaoAssistenteParaTeste({ limitePorMinuto: 2, limitePorDia: 100 });
    const p = await usuario('professor');
    const a = await usuario('aluno');
    const agora = new Date('2026-12-07T15:30:20.500Z');
    await pesquisarComAssistente(entrada(p, 'professor', 'frações'), contexto, { agora });
    await pesquisarComAssistente(entrada(p, 'professor', 'frações'), contexto, { agora });
    expect(await pesquisarComAssistente(entrada(p, 'professor', 'frações'), contexto, { agora }).catch((e) => e)).toBeInstanceOf(ErroDeLimiteDoAssistente);
    const doAluno = await pesquisarComAssistente(entrada(a, 'aluno', 'frações'), contexto, { agora });
    expect(doAluno.resposta.assistente.limite.minuto).toMatchObject({ limite: 2, restante: 1 });
    expect(await usoDo(a)).toBe(2);
    void registrarAuditoria(doAluno.auditoria);
    const linhasDoAluno = await esperarAuditoria(a, 1);
    expect(linhasDoAluno).toHaveLength(1);
    expect(await linhasDeAuditoria(p)).toHaveLength(0);
  });

  it('o esquema da auditoria não tem coluna de texto livre: só papel e resultado (com valores fixos), números, ids e data', async () => {
    const cols = await db.$queryRaw<{ column_name: string; data_type: string }[]>`
      SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'assistente_auditoria' ORDER BY column_name`;
    const texto = cols.filter((c) => c.data_type === 'text').map((c) => c.column_name).sort();
    expect(texto).toEqual(['papel', 'resultado']);
    expect(cols.map((c) => c.column_name).sort()).toEqual(['duracao_ms', 'id', 'n_externos', 'n_internos', 'n_termos', 'ocorrida_em', 'papel', 'resultado', 'tamanho_consulta', 'usuario_id', 'versao_sinonimos_id']);
  });

  it('psicólogo e administrador: o serviço recusa papel fora de professor e aluno (a rota também os bloqueia com 403)', async () => {
    const u = await usuario('professor');
    const erro = await pesquisarComAssistente({ usuarioId: u, papel: 'psicologo' as never, escola: ESCOLA, busca: 'frações' }, contexto).catch((e) => e);
    expect(erro).toMatchObject({ status: 403 });
    expect(await usoDo(u)).toBe(0);
  });
});
