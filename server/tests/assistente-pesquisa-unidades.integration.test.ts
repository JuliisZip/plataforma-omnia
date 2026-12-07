import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { configuracaoAssistente } from '../src/shared/assistente-config.js';
import { pesquisar } from '../src/modules/biblioteca/pesquisa.js';
import { pesquisarPorUnidades, type OpcoesDaPesquisaPorUnidades } from '../src/modules/assistente/pesquisa-unidades.js';
import { arquivarVersao, carregarVersao, publicarVersao, validarArquivoSinonimos } from '../src/modules/assistente/sinonimos.js';

// pesquisarPorUnidades() (E6). Integração com PostgreSQL, em série, só com dados do próprio arquivo: a escola, o professor e as publicações
// criados aqui (títulos fictícios) e as versões de sinônimos publicadas por estes testes são removidos no fim (limpeza com
// session_replication_role = replica, só em banco terminado em _test). Os resultados são sempre conferidos sobre as publicações DESTE arquivo.
vi.setConfig({ testTimeout: 90000 });

const ESCOLA = randomUUID();
const PROF = randomUUID();
const VINCULO = randomUUID();
const ADMIN_EMAIL = `${randomUUID()}@example.test`;
const minhas = new Map<string, string>(); // id -> título
const idDe = new Map<string, string>(); // título -> id
const versoes: number[] = [];
let admin = '';

const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;

type Linha = { id: string; titulo: string; cobertura?: number };
const buscar = (texto: string, opc: OpcoesDaPesquisaPorUnidades = {}, disciplina?: string, nivel?: string, pagina = 1) =>
  pesquisarPorUnidades(texto, disciplina, nivel, pagina, false, PROF, ESCOLA, campos, ativo, opc);
const meus = (r: { internos: unknown[] }): Linha[] => (r.internos as Linha[]).filter((x) => minhas.has(x.id));
const titulos = (r: { internos: unknown[] }): string[] => meus(r).map((x) => x.titulo).sort();

async function publicacao(titulo: string, disciplina = 'Matemática', nivel = '6º ano'): Promise<string> {
  const id = randomUUID();
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`
      INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
      VALUES (${id}::uuid,${ESCOLA}::uuid,gen_random_uuid(),${VINCULO}::uuid,gen_random_uuid(),1,'Teste','Escola de teste','1','termos',false,${titulo},'',${disciplina},${nivel},'{}','{}')`;
  });
  minhas.set(id, titulo);
  idDe.set(titulo, id);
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
const publicadaAgora = async () =>
  (await db.$queryRaw<{ numero: number }[]>`SELECT numero FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`)[0]?.numero;
async function arquivarSePublicada() {
  const n = await publicadaAgora();
  if (n !== undefined) await arquivarVersao(n);
}
const assinatura = (r: { estado: string; internos: unknown[]; externos: unknown[] }) =>
  JSON.stringify([r.estado, (r.internos as { id: string }[]).map((x) => x.id), (r.externos as { url: string }[]).map((x) => x.url)]);

beforeAll(async () => {
  const [p] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
  expect(p?.n, 'o banco de teste não pode ter versão publicada de fora deste arquivo').toBe(0);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${ESCOLA}::uuid, 'Escola de teste das unidades')`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PROF}::uuid, 'Professor de teste', ${`${randomUUID()}@example.test`}, 'inutilizavel', 'professor', now())`;
    await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULO}::uuid, ${ESCOLA}::uuid, ${PROF}::uuid, 'professor', now() - interval '1 day', 'teste')`;
  });
  admin = (await db.usuario.create({ data: { nome: 'Admin de teste das unidades', email: ADMIN_EMAIL, senhaHash: 'inutilizavel', perfil: 'admin' } })).id;

  // Publicações das quatro formas (com e sem acento, singular e plural) de "fração" e de "comparar"/"comparação".
  for (const t of ['Frações no dia a dia', 'Uma fração de pizza', 'Fracoes e desenhos', 'Fracao de um inteiro']) await publicacao(t);
  for (const t of ['Comparar quantidades', 'Comparação de quantidades', 'Comparacao de medidas', 'Comparações de formas']) await publicacao(t);
  // Alvos das buscas por sinônimo e publicações de apoio.
  for (const t of ['Divisão em partes iguais com barras', 'Entender a parte do todo', 'Parte de um todo', 'Todo e parte', 'Partes do todo', 'Metade de um bolo']) await publicacao(t);
  for (const t of ['Medidas equivalentes', 'Um pedaço do bolo', 'Pedaço metade e terço', 'Reta e pedaço']) await publicacao(t);
  for (const t of ['Ordem aaah', 'Ordem bbbf', 'Ordem bbbh']) await publicacao(t);
  await publicacao('Leitura de poemas', 'Língua Portuguesa', '7º ano');
  for (const t of ['Sobre uma porção de arroz', 'Roteiro semanal da turma', 'Medir o contorno com barbante']) await publicacao(t);
}, 120000);

afterAll(async () => {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? '')) throw new Error('Limpeza com session_replication_role só é permitida em banco terminado em _test.');
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_termos WHERE versao_id IN (SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${versoes}::int[]))`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${versoes}::int[])`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ${PROF}::uuid`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ${ESCOLA}::uuid`;
  });
  await db.usuario.deleteMany({ where: { id: admin } });
  await db.$disconnect();
}, 120000);

describe('sem versão publicada: idêntica a pesquisar()', () => {
  it('estado, ordem dos internos e dos externos iguais, com filtros, página, acento, genéricas e consulta vazia', async () => {
    expect(await publicadaAgora()).toBeUndefined();
    const consultas: [string, string?, string?, number?][] = [
      ['fração'], ['Fracoes'], ['FRAÇÕES NO DIA A DIA'], ['comparação de quantidades'], ['comparacao'], ['comparar frações'],
      ['atividades'], ['exercícios materiais'], [''], ['   '], ['de a o'], ['parte do todo'], ['poemas', 'Língua Portuguesa'],
      ['poemas', 'Língua Portuguesa', '7º ano'], ['poemas', 'Matemática'], ['fração', undefined, '6º ano'], ['fração', undefined, undefined, 2],
      ['palavra que ninguém escreveu zzzqq'], ['reta numérica'], ['frações equivalentes'], ['ordenar frações'],
    ];
    for (const [texto, d, n, pag] of consultas) {
      const velho = await pesquisar(texto, d, n, pag ?? 1, false, PROF, ESCOLA, campos, ativo);
      const novo = await buscar(texto, {}, d, n, pag ?? 1);
      expect(assinatura(novo), JSON.stringify([texto, d, n, pag])).toBe(assinatura(velho));
    }
  });

  it('sem versão publicada o resumo dos sinônimos é nulo e as unidades são os lexemas (uma por lexema distinto)', async () => {
    const r = await buscar('frações equivalentes na reta');
    expect(r.sinonimos).toBeNull();
    expect(r.unidades).toBe(3); // fraç, equival, ret ("na" é palavra vazia)
    expect((await buscar('fração fração fração')).unidades).toBe(1);
    expect((await buscar('atividades')).estado).toBe('reformular');
    expect((await buscar('atividades')).unidades).toBe(0);
  });
});

describe('o termo de sinônimo casa com e sem acento e no plural, nos dois sentidos (pares da 12ª migração)', () => {
  const formasDeFracao = ['fração', 'fracao', 'frações', 'fracoes'];
  const publicacoesDeFracao = ['Frações no dia a dia', 'Uma fração de pizza', 'Fracoes e desenhos', 'Fracao de um inteiro'];
  it.each(formasDeFracao)('fração/fracoes: o termo "%s" cadastrado encontra as quatro formas escritas nas publicações', async (forma) => {
    await arquivarSePublicada();
    await versao([[forma, 'divisão em partes iguais']]);
    const r = await buscar('divisão em partes iguais');
    expect(r.sinonimos).toMatchObject({ unidadesDeSinonimo: 1, acrescentados: 1, truncado: false });
    expect(r.unidades).toBe(1);
    const achados = titulos(r);
    for (const t of publicacoesDeFracao) expect(achados, `termo ${forma}`).toContain(t);
    // sem a expansão (lista vazia) nenhuma das quatro aparece: quem as recupera é o sinônimo
    const literal = titulos(await buscar('divisão em partes iguais', { sinonimos: false }));
    for (const t of publicacoesDeFracao) expect(literal).not.toContain(t);
    expect(literal).toContain('Divisão em partes iguais com barras');
  });

  const formasDeComparar = ['comparar', 'comparação', 'comparacao', 'comparações', 'comparacoes'];
  const publicacoesDeComparar = ['Comparar quantidades', 'Comparação de quantidades', 'Comparacao de medidas', 'Comparações de formas'];
  it.each(formasDeComparar)('comparar/comparação: o termo "%s" cadastrado encontra as quatro formas escritas nas publicações', async (forma) => {
    await arquivarSePublicada();
    await versao([[forma, 'ver quem tem mais']]);
    const achados = titulos(await buscar('ver quem tem mais'));
    for (const t of publicacoesDeComparar) expect(achados, `termo ${forma}`).toContain(t);
  });

  it('o sentido contrário: a consulta digitada com ou sem acento e em qualquer caixa reconhece o termo e recupera a publicação do outro termo do grupo', async () => {
    await arquivarSePublicada();
    await versao([['fração', 'divisão em partes iguais']]);
    for (const digitado of ['fração', 'fracao', 'FRAÇÃO', 'Fracao', 'fração']) {
      const r = await buscar(digitado);
      expect(r.sinonimos, digitado).toMatchObject({ unidadesDeSinonimo: 1 });
      expect(titulos(r), digitado).toContain('Divisão em partes iguais com barras');
    }
    // desde a E6b o termo digitado é reconhecido por radical: "frações" (plural) também aciona o grupo cadastrado como "fracao"
    expect((await buscar('frações')).sinonimos).toMatchObject({ unidadesDeSinonimo: 1 });
  });

  it('termo composto: a frase do grupo casa só quando as palavras estão na ordem e com a mesma distância (plural e acento tolerados)', async () => {
    await arquivarSePublicada();
    await versao([['metade', 'parte do todo']]);
    const achados = titulos(await buscar('metade'));
    expect(achados).toContain('Entender a parte do todo');
    expect(achados).toContain('Partes do todo'); // plural
    expect(achados).toContain('Metade de um bolo'); // o próprio termo digitado
    expect(achados).not.toContain('Parte de um todo'); // palavras a outra distância
    expect(achados).not.toContain('Todo e parte'); // ordem trocada
    // o sentido contrário: a frase digitada (uma unidade só) recupera a publicação do termo "metade"
    const r = await buscar('Parte do TODO');
    expect(r.unidades).toBe(1);
    expect(r.sinonimos).toMatchObject({ unidadesDeSinonimo: 1, acrescentados: 1 });
    expect(titulos(r)).toContain('Metade de um bolo');
  });
});

describe('cobertura por unidade: sinônimo não infla nem dilui', () => {
  const grupo = ['fração', 'pedaço', 'metade', 'terço', 'quarto', 'décimo'];

  it('recupera o que a consulta literal não acha, sem diluir a cobertura do termo original (0,5 continua 0,5)', async () => {
    await arquivarSePublicada();
    await versao([grupo]);
    const com = (await buscar('fração equivalente', { incluirCobertura: true })) as unknown as { internos: Linha[]; unidades: number; sinonimos: { acrescentados: number } };
    const sem = (await buscar('fração equivalente', { sinonimos: false, incluirCobertura: true })) as unknown as { internos: Linha[]; unidades: number };
    const cobre = (r: { internos: Linha[] }, t: string) => r.internos.find((x) => x.titulo === t)?.cobertura;
    // duas unidades (fração com 5 sinônimos; equivalente): o denominador é 2, e não 7
    expect(com.unidades).toBe(2);
    expect(com.sinonimos.acrescentados).toBe(5);
    expect(cobre(com, 'Medidas equivalentes')).toBe(0.5);
    expect(cobre(sem, 'Medidas equivalentes')).toBe(0.5); // a publicação que a literal já achava continua com a mesma cobertura
    // recuperadas só pela expansão
    expect(cobre(com, 'Um pedaço do bolo')).toBe(0.5);
    expect(cobre(sem, 'Um pedaço do bolo')).toBeUndefined();
    expect(cobre(sem, 'Pedaço metade e terço')).toBeUndefined();
    // três sinônimos do mesmo grupo na mesma publicação valem UMA unidade: 0,5 e não 1,5
    expect(cobre(com, 'Pedaço metade e terço')).toBe(0.5);
  });

  it('sinônimo não infla: três sinônimos do mesmo grupo não bastam quando faltam as outras unidades (1/3 < 0,5)', async () => {
    const r = (await buscar('fração equivalente reta', { incluirCobertura: true })) as unknown as { internos: Linha[]; unidades: number };
    expect(r.unidades).toBe(3);
    const achados = r.internos.filter((x) => minhas.has(x.id)).map((x) => x.titulo);
    expect(achados).not.toContain('Pedaço metade e terço'); // 3 sinônimos, 1 unidade de 3
    expect(achados).not.toContain('Medidas equivalentes'); // 1 unidade de 3
    expect(achados).toContain('Reta e pedaço'); // reta + um sinônimo = 2 de 3
    expect(r.internos.find((x) => x.titulo === 'Reta e pedaço')!.cobertura).toBeCloseTo(2 / 3, 10);
    // sem a expansão, "Reta e pedaço" fica de fora (só "reta": 1 de 3)
    expect(titulos(await buscar('fração equivalente reta', { sinonimos: false }))).not.toContain('Reta e pedaço');
  });
});

describe('E6b: o termo digitado é reconhecido por radical (acento, plural, caixa)', () => {
  const grupo = ['fração', 'porção'];
  const variantes = ['fração', 'frações', 'fracao', 'fracoes', 'FRAÇÕES', 'porção', 'porções', 'porcao'];
  it.each(variantes)('com o grupo ["fração","porção"]: "%s" aciona o grupo e recupera a publicação do outro termo', async (digitado) => {
    await arquivarSePublicada();
    await versao([grupo]);
    const r = await buscar(digitado);
    expect(r.sinonimos, digitado).toMatchObject({ unidadesDeSinonimo: 1, acrescentados: 1, truncado: false });
    expect(r.unidades).toBe(1);
    const achados = titulos(r);
    const famíliaDeFracao = /^fra/i.test(digitado.normalize('NFD').replace(/\p{M}/gu, ''));
    // quem digita uma forma de "fração" recupera "porção" pelo sinônimo, e vice-versa
    expect(achados, digitado).toContain(famíliaDeFracao ? 'Sobre uma porção de arroz' : 'Fracao de um inteiro');
    // sem a expansão, a publicação do OUTRO termo não aparece (a recuperação é do sinônimo)
    expect(titulos(await buscar(digitado, { sinonimos: false })), digitado).not.toContain(famíliaDeFracao ? 'Sobre uma porção de arroz' : 'Fracao de um inteiro');
  });

  it('o sentido inverso: grupo cadastrado no plural, consulta no singular (e o contrário) também aciona', async () => {
    await arquivarSePublicada();
    await versao([['frações', 'porções']]);
    for (const digitado of ['fração', 'fracao', 'porção', 'porcao', 'FRAÇÕES'])
      expect((await buscar(digitado)).sinonimos, digitado).toMatchObject({ unidadesDeSinonimo: 1, acrescentados: 1 });
    expect(titulos(await buscar('porcao'))).toContain('Fracao de um inteiro');
    await arquivarSePublicada();
    await versao([['fração', 'porção']]);
    expect((await buscar('porções')).sinonimos).toMatchObject({ unidadesDeSinonimo: 1 });
  });

  it('termo composto: "listas de verificações" aciona "lista de verificação" (plural, acento e caixa), como uma unidade só', async () => {
    await arquivarSePublicada();
    await versao([['lista de verificação', 'roteiro']]);
    for (const digitado of ['listas de verificações', 'lista de verificação', 'LISTA DE VERIFICACAO', 'Listas de Verificacoes']) {
      const r = await buscar(digitado);
      expect(r.sinonimos, digitado).toMatchObject({ unidadesDeSinonimo: 1, acrescentados: 1 });
      expect(r.unidades, digitado).toBe(1);
      expect(titulos(r), digitado).toContain('Roteiro semanal da turma');
    }
    // só uma parte da frase não aciona o termo composto
    expect((await buscar('lista')).sinonimos).toMatchObject({ unidadesDeSinonimo: 0 });
    expect((await buscar('verificações')).sinonimos).toMatchObject({ unidadesDeSinonimo: 0 });
  });

  it('uma palavra sem relação não aciona; uma frase só de palavras ignoradas tem chave vazia e também não', async () => {
    await arquivarSePublicada();
    await versao([['fração', 'porção']]);
    expect((await buscar('bicicleta')).sinonimos).toMatchObject({ unidadesDeSinonimo: 0, acrescentados: 0 });
    expect((await buscar('fração de bicicleta')).sinonimos).toMatchObject({ unidadesDeSinonimo: 1 });
    const so = await buscar('de a o');
    expect(so.estado).toBe('reformular');
    expect(so.sinonimos).toMatchObject({ unidadesDeSinonimo: 0 });
    // palavras de significado próximo mas radical diferente não acionam (o radical é o do stemmer, não um dicionário)
    expect((await buscar('pedaço')).sinonimos).toMatchObject({ unidadesDeSinonimo: 0 });
  });

  it('um termo digitado que bate com termos de dois grupos (mesmo radical) expande os dois, uma unidade só', async () => {
    await arquivarSePublicada();
    await versao([['fração', 'metade'], ['frações', 'pedaço']]);
    const r = await buscar('fração');
    expect(r.unidades).toBe(1);
    expect(r.sinonimos).toMatchObject({ unidadesDeSinonimo: 1, acrescentados: 3, truncado: false });
    const achados = titulos(r);
    expect(achados).toContain('Metade de um bolo');
    expect(achados).toContain('Um pedaço do bolo');
  });

  it('os termos compostos continuam exigindo a mesma distância entre as palavras (a chave carrega a posição)', async () => {
    await arquivarSePublicada();
    await versao([['parte do todo', 'metade']]);
    // "parte do todo" (distância 2) aciona; "parte de um todo" (distância 3) tem outra chave e não aciona
    expect((await buscar('partes do todo')).sinonimos).toMatchObject({ unidadesDeSinonimo: 1 });
    expect((await buscar('parte de um todo')).sinonimos).toMatchObject({ unidadesDeSinonimo: 0 });
  });
});

describe('tetos, versão e visibilidade', () => {
  const g = (p: string) => ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x) => `${p}${x}`); // 8 termos por grupo (o máximo)

  it('a expansão é cortada em 12 termos acrescentados por consulta (padrão) e o resumo diz que truncou; com teto maior não corta', async () => {
    await arquivarSePublicada();
    await versao([g('aaa'), g('bbb')]);
    // o grupo A leva 7 (aaab..aaah) e o B leva 5 (bbbb..bbbf): 12 no total; bbbg e bbbh ficam de fora
    const r = await buscar('aaaa bbba');
    expect(r.unidades).toBe(2);
    expect(r.sinonimos).toMatchObject({ unidadesDeSinonimo: 2, acrescentados: 12, truncado: true });
    expect(titulos(r)).toContain('Ordem aaah');
    expect(titulos(r)).toContain('Ordem bbbf');
    expect(titulos(r)).not.toContain('Ordem bbbh');
    const igual = await buscar('aaaa bbba', { expansaoMax: 12 });
    expect(assinatura(igual)).toBe(assinatura(r));
    const folgado = await buscar('aaaa bbba', { expansaoMax: 100 });
    expect(folgado.sinonimos).toMatchObject({ acrescentados: 14, truncado: false });
    expect(titulos(folgado)).toContain('Ordem bbbh');
    // o teto só corta o que se acrescenta: o número de unidades (o denominador da cobertura) não muda
    expect(folgado.unidades).toBe(2);
    const zero = await buscar('aaaa bbba', { expansaoMax: 0 });
    expect(zero.sinonimos).toMatchObject({ acrescentados: 0, truncado: true });
    expect(zero.unidades).toBe(2);
    expect(titulos(zero)).not.toContain('Ordem aaah');
  });

  it('um nível: o termo digitado traz só os termos do SEU grupo, nunca os de outro', async () => {
    const r = await buscar('aaaa');
    expect(r.sinonimos).toMatchObject({ unidadesDeSinonimo: 1, acrescentados: 7 });
    expect(titulos(r)).toContain('Ordem aaah');
    expect(titulos(r)).not.toContain('Ordem bbbf');
  });

  it('os filtros de disciplina e nível continuam valendo com a expansão', async () => {
    await arquivarSePublicada();
    await versao([['metade', 'pedaço']]);
    expect(titulos(await buscar('metade'))).toContain('Um pedaço do bolo');
    expect(titulos(await buscar('metade', {}, 'Língua Portuguesa'))).toEqual([]);
    expect(titulos(await buscar('metade', {}, 'Matemática', '7º ano'))).toEqual([]);
    expect(titulos(await buscar('metade', {}, 'Matemática', '6º ano'))).toContain('Um pedaço do bolo');
  });

  it('só palavras genéricas continuam em "reformular", com versão publicada, e sem resumo de sinônimos', async () => {
    const r = await buscar('atividades de matemática'.replace(' de matemática', ''));
    expect(r).toMatchObject({ estado: 'reformular', unidades: 0, sinonimos: null });
  });

  it('a busca usa a versão publicada de cada momento: arquivada não vale e a nova substitui a anterior (sem cache velho)', async () => {
    await arquivarSePublicada();
    await publicacao('Pigmento natural');
    await publicacao('Corante vegetal');
    const v1 = await versao([['tinta', 'pigmento']]);
    const a = await buscar('tinta');
    expect(titulos(a)).toContain('Pigmento natural');
    expect(a.sinonimos).toMatchObject({ numero: v1 });
    await arquivarVersao(v1);
    const b = await buscar('tinta');
    expect(titulos(b)).not.toContain('Pigmento natural');
    expect(b.sinonimos).toBeNull();
    const v2 = await versao([['tinta', 'corante']]);
    const c = await buscar('tinta');
    expect(titulos(c)).toContain('Corante vegetal');
    expect(titulos(c)).not.toContain('Pigmento natural');
    expect(c.sinonimos).toMatchObject({ numero: v2 });
  });

  it('publicação retirada não volta pela expansão', async () => {
    const id = await publicacao('Pigmento retirado');
    expect(titulos(await buscar('tinta'))).not.toContain('Pigmento retirado'); // v2 só tem "corante"
    await arquivarSePublicada();
    await versao([['tinta', 'pigmento']]);
    expect(titulos(await buscar('tinta'))).toContain('Pigmento retirado');
    await db.$executeRaw`UPDATE biblioteca_publicacoes SET retirada_em = now() WHERE id = ${id}::uuid`;
    expect(titulos(await buscar('tinta'))).not.toContain('Pigmento retirado');
    await arquivarSePublicada();
  });
});
