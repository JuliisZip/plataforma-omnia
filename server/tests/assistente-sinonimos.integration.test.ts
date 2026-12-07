import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import {
  arquivarVersao, carregarVersao, copiarVersao, ErroSinonimos, carregarTermosDaVersao, limparCacheDeSinonimosParaTeste, listarVersoes,
  publicarVersao, validarArquivoSinonimos,
} from '../src/modules/assistente/sinonimos.js';
import { executarComandoSinonimos } from '../src/modules/assistente/sinonimos-cli.js';

// Versões de sinônimos (E5). Integração com PostgreSQL, em série, só com dados do próprio arquivo: os usuários e as versões criados aqui
// são removidos no fim (versões publicadas e arquivadas são imutáveis, então a limpeza usa session_replication_role = replica, como as
// limpezas de teste da fase 4, e só em banco terminado em _test). Os valores são FICTÍCIOS.
vi.setConfig({ testTimeout: 60000 });

const criadas: number[] = [];
const usuarios: string[] = [];
let admin = '';
let emailAdmin = '';
let emailProfessor = '';

async function usuario(perfil: 'admin' | 'professor'): Promise<{ id: string; email: string }> {
  const email = `${randomUUID()}@example.test`;
  const u = await db.usuario.create({ data: { nome: `Teste de sinônimos (${perfil})`, email, senhaHash: 'inutilizavel', perfil } });
  usuarios.push(u.id);
  return { id: u.id, email };
}
async function validado(grupos: string[][]) {
  const r = await validarArquivoSinonimos({ grupos: grupos.map((termos) => ({ termos })) });
  if (!r.ok) throw new Error('arquivo de teste inválido: ' + JSON.stringify(r.problemas));
  return r.arquivo;
}
async function rascunho(grupos: string[][]): Promise<number> {
  const r = await carregarVersao(await validado(grupos), emailAdmin);
  criadas.push(r.numero);
  return r.numero;
}
const estadoDe = async (n: number) => (await db.$queryRaw<{ estado: string }[]>`SELECT estado FROM public.assistente_sinonimo_versoes WHERE numero = ${n}`)[0]?.estado;
async function arquivarSePublicada() {
  const [n] = await publicadas();
  if (n !== undefined) await arquivarVersao(n);
}
const publicadas = async () =>
  (await db.$queryRaw<{ numero: number }[]>`SELECT numero FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada' ORDER BY numero`).map((x) => x.numero);
const termosDe = async (n: number) =>
  (await db.$queryRaw<{ grupo: number; termo: string }[]>`
    SELECT t.grupo, t.termo FROM public.assistente_sinonimo_termos t JOIN public.assistente_sinonimo_versoes v ON v.id = t.versao_id
     WHERE v.numero = ${n} ORDER BY t.grupo, t.termo`).map((x) => `${x.grupo}:${x.termo}`);

beforeAll(async () => {
  const [r] = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
  expect(r?.n, 'o banco de teste não pode ter versão publicada de fora deste arquivo').toBe(0);
  const a = await usuario('admin');
  admin = a.id;
  emailAdmin = a.email;
  emailProfessor = (await usuario('professor')).email;
}, 60000);

afterEach(() => limparCacheDeSinonimosParaTeste());

afterAll(async () => {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? '')) throw new Error('Limpeza com session_replication_role só é permitida em banco terminado em _test.');
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_termos WHERE versao_id IN (SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${criadas}::int[]))`;
    await tx.$executeRaw`DELETE FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${criadas}::int[])`;
  });
  await db.usuario.deleteMany({ where: { id: { in: usuarios } } });
  await db.$disconnect();
}, 60000);

describe('validação do arquivo', () => {
  it('grava o que o BANCO devolve de biblioteca_dobrar_pt: sem acento, minúsculas, espaços juntos e aparados', async () => {
    const r = await validarArquivoSinonimos({ grupos: [{ termos: ['  Fração ', 'FRAÇÕES', 'Parte   do todo'] }, { termos: ['Comparar', 'comparação'] }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.arquivo.grupos).toEqual([['fracao', 'fracoes', 'parte do todo'], ['comparar', 'comparacao']]);
    expect(r.arquivo.totalTermos).toBe(5);
    const [b] = await db.$queryRaw<{ n: string }[]>`SELECT public.biblioteca_dobrar_pt('FRAÇÕES') AS n`;
    expect(r.arquivo.grupos[0]![1]).toBe(b!.n);
  });

  it('cada grupo tem de 2 até o máximo por grupo (8 por padrão)', async () => {
    const um = await validarArquivoSinonimos({ grupos: [{ termos: ['unico'] }] });
    expect(um.ok).toBe(false);
    const nove = await validarArquivoSinonimos({ grupos: [{ termos: Array.from({ length: 9 }, (_, i) => `termo${String.fromCharCode(97 + i)}`) }] });
    expect(nove.ok).toBe(false);
    const oito = await validarArquivoSinonimos({ grupos: [{ termos: Array.from({ length: 8 }, (_, i) => `termo${String.fromCharCode(97 + i)}`) }] });
    expect(oito.ok).toBe(true);
    const tres = await validarArquivoSinonimos({ grupos: [{ termos: ['aa', 'bb', 'cc', 'dd'] }] }, { maxPorGrupo: 3 });
    expect(tres.ok).toBe(false);
  });

  it('um termo em um só grupo, também depois de normalizado (Fração = fracao), e sem repetição no mesmo grupo', async () => {
    const entre = await validarArquivoSinonimos({ grupos: [{ termos: ['fracao', 'parte'] }, { termos: ['Fração', 'metade'] }] });
    expect(entre).toMatchObject({ ok: false });
    if (!entre.ok) expect(entre.problemas[0]).toMatchObject({ grupo: 2 });
    const mesmo = await validarArquivoSinonimos({ grupos: [{ termos: ['fracao', 'FRAÇÃO', 'parte'] }] });
    expect(mesmo.ok).toBe(false);
    const sobra = await validarArquivoSinonimos({ grupos: [{ termos: ['fracao', 'FRAÇÃO'] }] });
    expect(sobra.ok).toBe(false);
  });

  it('tamanho, palavras, conteúdo e caracteres: 2 a 60 caracteres, até 4 palavras, uma letra ou dígito, sem controle nem invisível', async () => {
    const ruins = ['a', 'x'.repeat(61), 'um dois tres quatro cinco', '!!', '...', 'tab\tdentro', 'nulo' + String.fromCharCode(0) + 'dentro', 'zero' + String.fromCharCode(0x200b) + 'largura', String.fromCharCode(0xfeff) + 'bom'];
    // Tabulação e BOM contam como espaço em branco (o JavaScript os trata assim): viram espaço ou são aparados; os demais são recusados.
    const aceitos = ['tab\tdentro', String.fromCharCode(0xfeff) + 'bom'];
    for (const t of ruins) {
      const r = await validarArquivoSinonimos({ grupos: [{ termos: [t, 'ok1'] }] });
      expect(r.ok, JSON.stringify(t)).toBe(aceitos.includes(t));
    }
    const limite = await validarArquivoSinonimos({ grupos: [{ termos: ['x'.repeat(60), 'ab', 'a b c d'] }] });
    expect(limite.ok).toBe(true);
  });

  it('formato: sem grupos, chave extra, termo que não é texto e raiz que não é objeto são recusados', async () => {
    for (const e of [{ grupos: [] }, {}, { grupos: [{ termos: ['a1', 'b1'], extra: 1 }] }, { grupos: [{ termos: ['a1', 2] }] }, { grupos: 'x' }, { grupos: [{ termos: ['a1', 'b1'] }], outro: 1 }, [], null, 'texto', 7])
      expect((await validarArquivoSinonimos(e)).ok, JSON.stringify(e)).toBe(false);
  });
});

describe('carregar, listar e copiar', () => {
  it('carregar cria um RASCUNHO com o próximo número, grupos numerados e quem criou', async () => {
    const n1 = await rascunho([['fração', 'parte do todo'], ['comparar', 'comparação', 'confrontar']]);
    expect(await estadoDe(n1)).toBe('rascunho');
    expect(await termosDe(n1)).toEqual(['1:fracao', '1:parte do todo', '2:comparacao', '2:comparar', '2:confrontar']);
    const [v] = await db.$queryRaw<{ criada_por: string; publicada_em: Date | null; arquivada_em: Date | null }[]>`
      SELECT criada_por, publicada_em, arquivada_em FROM public.assistente_sinonimo_versoes WHERE numero = ${n1}`;
    expect(v).toMatchObject({ criada_por: admin, publicada_em: null, arquivada_em: null });
    const n2 = await rascunho([['leitura', 'ler']]);
    expect(n2).toBeGreaterThan(n1);
  });

  it('--criada-por precisa ser de um administrador ativo; e-mail desconhecido ou de professor não cria versão', async () => {
    const arq = await validado([['aaa1', 'bbb1']]);
    const antes = (await listarVersoes()).length;
    await expect(carregarVersao(arq, `${randomUUID()}@example.test`)).rejects.toThrow(ErroSinonimos);
    await expect(carregarVersao(arq, emailProfessor)).rejects.toThrow(/administrador ativo/);
    expect((await listarVersoes()).length).toBe(antes);
  });

  it('listar mostra número, estado, datas e contagens de grupos e termos', async () => {
    const n = await rascunho([['casa', 'lar'], ['rua', 'via', 'estrada']]);
    const v = (await listarVersoes()).find((x) => x.numero === n)!;
    expect(v).toMatchObject({ estado: 'rascunho', grupos: 2, termos: 5, publicadaEm: null, arquivadaEm: null });
    expect(v.criadaEm).toBeInstanceOf(Date);
  });

  it('copiar cria um rascunho novo com o mesmo conteúdo, de qualquer estado, sem mudar a original', async () => {
    const a = await rascunho([['mar', 'oceano'], ['rio', 'riacho']]);
    await publicarVersao(a);
    const c = await copiarVersao(a, emailAdmin);
    criadas.push(c.numero);
    expect(c).toMatchObject({ deNumero: a, grupos: 2, termos: 4 });
    expect(await estadoDe(c.numero)).toBe('rascunho');
    expect(await termosDe(c.numero)).toEqual(await termosDe(a));
    expect(await estadoDe(a)).toBe('publicada');
    await expect(copiarVersao(999999, emailAdmin)).rejects.toThrow(/não existe/);
    await expect(copiarVersao(a, emailProfessor)).rejects.toThrow(/administrador ativo/);
    await arquivarVersao(a);
  });
});

describe('publicar e arquivar', () => {
  it('PRIMEIRA publicação: arquivar afeta zero linha e publicar afeta uma', async () => {
    expect(await publicadas()).toEqual([]);
    const n = await rascunho([['primeiro', 'inicial']]);
    const r = await publicarVersao(n);
    expect(r).toEqual({ publicada: n, arquivadaAnterior: null, primeiraPublicacao: true });
    expect(await publicadas()).toEqual([n]);
    const [v] = await db.$queryRaw<{ publicada_em: Date | null; arquivada_em: Date | null }[]>`
      SELECT publicada_em, arquivada_em FROM public.assistente_sinonimo_versoes WHERE numero = ${n}`;
    expect(v!.publicada_em).toBeInstanceOf(Date);
    expect(v!.arquivada_em).toBeNull();
  });

  it('segunda publicação: arquiva a anterior (uma linha) e publica a nova (uma linha), na mesma transação; sempre uma só publicada', async () => {
    const [a] = await publicadas();
    const b = await rascunho([['segundo', 'posterior']]);
    const r = await publicarVersao(b);
    expect(r).toEqual({ publicada: b, arquivadaAnterior: a, primeiraPublicacao: false });
    expect(await publicadas()).toEqual([b]);
    expect(await estadoDe(a!)).toBe('arquivada');
    const [t] = await db.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM public.assistente_sinonimo_versoes WHERE numero = ANY(${[a, b]}::int[]) AND arquivada_em IS NOT NULL`;
    expect(t!.n).toBe(1);
  });

  it('desfaz tudo se a publicação falha depois de arquivar a anterior (a anterior continua publicada)', async () => {
    const [atual] = await publicadas();
    const novo = await rascunho([['falha', 'erro']]);
    await db.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION public.zz_teste_falha_publicacao() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha induzida pelo teste'; END; $$`);
    await db.$executeRawUnsafe(`CREATE TRIGGER zz_teste_falha_publicacao BEFORE UPDATE ON public.assistente_sinonimo_versoes
      FOR EACH ROW WHEN (NEW.estado = 'publicada' AND OLD.estado = 'rascunho') EXECUTE FUNCTION public.zz_teste_falha_publicacao()`);
    try {
      await expect(publicarVersao(novo)).rejects.toThrow(/falha induzida/);
    } finally {
      await db.$executeRawUnsafe('DROP TRIGGER zz_teste_falha_publicacao ON public.assistente_sinonimo_versoes');
      await db.$executeRawUnsafe('DROP FUNCTION public.zz_teste_falha_publicacao()');
    }
    expect(await publicadas()).toEqual([atual]);
    expect(await estadoDe(novo)).toBe('rascunho');
    const [a] = await db.$queryRaw<{ arquivada_em: Date | null }[]>`SELECT arquivada_em FROM public.assistente_sinonimo_versoes WHERE numero = ${atual}`;
    expect(a!.arquivada_em).toBeNull();
  });

  it('recusa publicar: versão inexistente, já publicada, arquivada, sem termos ou com grupo de um termo; nada muda', async () => {
    const [atual] = await publicadas();
    await expect(publicarVersao(999999)).rejects.toThrow(/não existe/);
    await expect(publicarVersao(atual!)).rejects.toThrow(/só um rascunho pode ser publicado/);
    const [ant] = (await listarVersoes()).filter((v) => v.estado === 'arquivada' && criadas.includes(v.numero));
    await expect(publicarVersao(ant!.numero)).rejects.toThrow(/arquivada/);

    // rascunho vazio e rascunho com grupo de 1 termo (o banco aceita; a publicação confere)
    const vazio = await db.$queryRaw<{ numero: number }[]>`
      INSERT INTO public.assistente_sinonimo_versoes (numero, criada_por) SELECT COALESCE(MAX(numero), 0) + 1, ${admin}::uuid FROM public.assistente_sinonimo_versoes RETURNING numero`;
    criadas.push(vazio[0]!.numero);
    await expect(publicarVersao(vazio[0]!.numero)).rejects.toThrow(/não tem grupos nem termos/);
    const solto = await rascunho([['dois', 'termos']]);
    await db.$executeRaw`
      DELETE FROM public.assistente_sinonimo_termos WHERE termo = 'termos' AND versao_id = (SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ${solto})`;
    await expect(publicarVersao(solto)).rejects.toThrow(/menos de 2 termos/);

    expect(await publicadas()).toEqual([atual]);
    expect(await estadoDe(solto)).toBe('rascunho');
  });

  it('publicações simultâneas de dois rascunhos terminam com uma só publicada, e a outra fica arquivada', async () => {
    const x = await rascunho([['alfa', 'primeira letra']]);
    const y = await rascunho([['beta', 'segunda letra']]);
    const [antes] = await publicadas();
    const r = await Promise.allSettled([publicarVersao(x), publicarVersao(y)]);
    expect(r.every((p) => p.status === 'fulfilled')).toBe(true);
    const agora = await publicadas();
    expect(agora).toHaveLength(1);
    expect([x, y]).toContain(agora[0]);
    const outro = agora[0] === x ? y : x;
    expect(await estadoDe(outro)).toBe('arquivada');
    expect(await estadoDe(antes!)).toBe('arquivada');
  });

  it('versão publicada ou arquivada é imutável: termos e a própria linha só mudam pelos caminhos permitidos (gatilhos da 13ª migração)', async () => {
    const [pub] = await publicadas();
    const arq = (await listarVersoes()).find((v) => v.estado === 'arquivada' && criadas.includes(v.numero))!.numero;
    for (const n of [pub!, arq]) {
      const [v] = await db.$queryRaw<{ id: string }[]>`SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ${n}`;
      await expect(db.$executeRaw`INSERT INTO public.assistente_sinonimo_termos (versao_id, grupo, termo) VALUES (${v!.id}::uuid, 99, 'intruso')`).rejects.toThrow(/rascunho/);
      await expect(db.$executeRaw`UPDATE public.assistente_sinonimo_termos SET termo = 'mudou' WHERE versao_id = ${v!.id}::uuid`).rejects.toThrow(/rascunho/);
      await expect(db.$executeRaw`DELETE FROM public.assistente_sinonimo_termos WHERE versao_id = ${v!.id}::uuid`).rejects.toThrow(/rascunho/);
      await expect(db.$executeRaw`DELETE FROM public.assistente_sinonimo_versoes WHERE id = ${v!.id}::uuid`).rejects.toThrow(/rascunho/);
    }
    await expect(db.$executeRaw`UPDATE public.assistente_sinonimo_versoes SET estado = 'rascunho' WHERE numero = ${arq}`).rejects.toThrow(/publicada, arquivada/);
    await expect(publicarVersao(arq)).rejects.toThrow(/arquivada/);
  });

  it('arquivar: só a versão publicada; rascunho e arquivada são recusadas; depois a busca fica sem sinônimos', async () => {
    const [pub] = await publicadas();
    const rasc = await rascunho([['pausa', 'intervalo']]);
    await expect(arquivarVersao(rasc)).rejects.toThrow(/em rascunho/);
    await expect(arquivarVersao(999999)).rejects.toThrow(/não existe/);
    expect(await arquivarVersao(pub!)).toEqual({ arquivada: pub });
    expect(await publicadas()).toEqual([]);
    await expect(arquivarVersao(pub!)).rejects.toThrow(/arquivada/);
    // a mesma operação de retorno: copiar a arquivada e publicar a cópia
    const c = await copiarVersao(pub!, emailAdmin);
    criadas.push(c.numero);
    const r = await publicarVersao(c.numero);
    expect(r.primeiraPublicacao).toBe(true);
    await arquivarVersao(c.numero);
  });
});

describe('avisos de radical (não bloqueiam) e e-mail do operador', () => {
  it('dois termos de GRUPOS diferentes com o mesmo radical geram aviso, com os termos e os números dos grupos; o arquivo continua válido', async () => {
    const r = await validarArquivoSinonimos({ grupos: [{ termos: ['fração', 'porção'] }, { termos: ['frações', 'metade'] }, { termos: ['casa', 'lar'] }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.avisos).toHaveLength(1);
    expect(r.avisos[0]).toMatchObject({ tipo: 'entre_grupos', itens: [{ termo: 'fracao', grupo: 1 }, { termo: 'fracoes', grupo: 2 }] });
    expect(r.avisos[0]!.mensagem).toMatch(/GRUPOS diferentes.*"fracao" \(grupo 1\), "fracoes" \(grupo 2\)/);
  });

  it('dois termos do MESMO grupo com o mesmo radical geram aviso de redundância', async () => {
    const r = await validarArquivoSinonimos({ grupos: [{ termos: ['fração', 'frações', 'porção'] }, { termos: ['casa', 'lar'] }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.avisos).toHaveLength(1);
    expect(r.avisos[0]).toMatchObject({ tipo: 'mesmo_grupo', itens: [{ termo: 'fracao', grupo: 1 }, { termo: 'fracoes', grupo: 1 }] });
    expect(r.avisos[0]!.mensagem).toMatch(/MESMO grupo.*redundante/);
  });

  it('sem coincidência de radical (ou com termos só de palavras ignoradas) não há aviso', async () => {
    const r = await validarArquivoSinonimos({ grupos: [{ termos: ['fração', 'porção'] }, { termos: ['casa', 'lar'] }, { termos: ['de', 'para'] }] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.avisos).toEqual([]);
  });

  it('validar e carregar mostram os avisos sem mudar o código de saída (0), e nada de consulta aparece', async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'avisos-'));
    try {
      const caminho = join(pasta, 'a.json');
      await writeFile(caminho, JSON.stringify({ grupos: [{ termos: ['fração', 'porção'] }, { termos: ['frações', 'metade'] }] }), 'utf8');
      const ler = (c: string) => import('node:fs/promises').then((f) => f.readFile(c, 'utf8'));
      const v = await executarComandoSinonimos(['validar', caminho], ler);
      expect(v.codigo).toBe(0);
      expect(v.linhas[0]).toMatch(/Arquivo válido: 2 grupo\(s\), 4 termo\(s\)/);
      expect(v.linhas.slice(1).join('\n')).toMatch(/Aviso \(não bloqueia\): termos de GRUPOS diferentes .*"fracao" \(grupo 1\), "fracoes" \(grupo 2\)/);
      const antes = (await listarVersoes()).length;
      const c = await executarComandoSinonimos(['carregar', caminho, '--criada-por', emailAdmin], ler);
      expect(c.codigo).toBe(0);
      criadas.push(Number(/Versão (\d+) criada em rascunho/.exec(c.linhas[0]!)![1]));
      expect(c.linhas.slice(1).join('\n')).toMatch(/Aviso \(não bloqueia\)/);
      expect((await listarVersoes()).length).toBe(antes + 1);
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  it('--criada-por não diferencia maiúsculas de minúsculas nem espaços nas pontas (como o login: trim e minúsculas)', async () => {
    const arq = await validado([['maiuscula', 'minuscula']]);
    for (const variante of [emailAdmin.toUpperCase(), `  ${emailAdmin}  `, emailAdmin[0]!.toUpperCase() + emailAdmin.slice(1)]) {
      const r = await carregarVersao(arq, variante);
      criadas.push(r.numero);
      const [v] = await db.$queryRaw<{ criada_por: string }[]>`SELECT criada_por FROM public.assistente_sinonimo_versoes WHERE numero = ${r.numero}`;
      expect(v!.criada_por, variante).toBe(admin);
    }
    await expect(carregarVersao(arq, emailProfessor.toUpperCase())).rejects.toThrow(/administrador ativo/);
  });
});

describe('carga dos termos da versão (cache por id, uma só carga)', () => {
  const idDe = async (n: number) => (await db.$queryRaw<{ id: string }[]>`SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ${n}`)[0]!.id;
  const contador = () => {
    const c = { cargas: 0 };
    const cliente = {
      $queryRaw: (...a: unknown[]) => { c.cargas++; return (db.$queryRaw as unknown as (...x: unknown[]) => Promise<unknown>).apply(db, a); },
      $executeRaw: db.$executeRaw.bind(db),
    } as unknown as Parameters<typeof carregarTermosDaVersao>[2];
    return { c, cliente };
  };

  it('10 buscas simultâneas na primeira vez fazem UMA carga; depois a versão vem do cache; a chave de radical junta singular, plural e acento', async () => {
    await arquivarSePublicada();
    limparCacheDeSinonimosParaTeste();
    const n = await rascunho([['fração', 'parte do todo'], ['comparar', 'confrontar', 'comparação']]);
    await publicarVersao(n);
    const id = await idDe(n);
    const { c, cliente } = contador();
    const lidas = await Promise.all(Array.from({ length: 10 }, () => carregarTermosDaVersao(id, n, cliente)));
    expect(c.cargas).toBe(1);
    expect(new Set(lidas).size).toBe(1); // o mesmo objeto para todas
    const lido = lidas[0]!;
    expect(lido).toMatchObject({ versaoId: id, numero: n });
    expect(lido.grupos).toEqual([['fracao', 'parte do todo'], ['comparacao', 'comparar', 'confrontar']]);
    expect(lido.indice.get('confrontar')).toBe(1);
    expect(lido.termosDoGrupo.get(2)).toEqual(['comparacao', 'comparar', 'confrontar']);
    // "comparação" e "comparar" têm o mesmo radical: uma chave, dois termos do mesmo grupo
    expect([...lido.porChave.values()].some((v) => v.length === 2 && v.every((x) => x.grupo === 2))).toBe(true);
    expect(await carregarTermosDaVersao(id, n, cliente)).toBe(lido);
    expect(c.cargas).toBe(1); // depois da primeira vez, nenhuma carga
    await arquivarVersao(n);
  });

  it('se a carga falhar, todas as buscas esperando recebem o erro e NADA é guardado: a próxima tenta de novo e funciona', async () => {
    limparCacheDeSinonimosParaTeste();
    const n = await rascunho([['alfa1', 'alfa2']]);
    await publicarVersao(n);
    const id = await idDe(n);
    const quebrado = { $queryRaw: () => Promise.reject(new Error('falha induzida')), $executeRaw: db.$executeRaw.bind(db) } as unknown as Parameters<typeof carregarTermosDaVersao>[2];
    const resultados = await Promise.allSettled(Array.from({ length: 10 }, () => carregarTermosDaVersao(id, n, quebrado)));
    expect(resultados.every((r) => r.status === 'rejected')).toBe(true);
    const { c, cliente } = contador();
    const lido = await carregarTermosDaVersao(id, n, cliente);
    expect(c.cargas).toBe(1); // não havia nada guardado da tentativa que falhou
    expect(lido.grupos).toEqual([['alfa1', 'alfa2']]);
    await arquivarVersao(n);
  });
});

describe('script de operador', () => {
  let pasta = '';
  beforeAll(async () => { pasta = await mkdtemp(join(tmpdir(), 'sinonimos-')); });
  afterAll(async () => { await rm(pasta, { recursive: true, force: true }); });
  const ler = (c: string) => import('node:fs/promises').then((f) => f.readFile(c, 'utf8'));
  const arquivo = async (nome: string, conteudo: string) => { const c = join(pasta, nome); await writeFile(c, conteudo, 'utf8'); return c; };
  const bom = String.fromCharCode(0xfeff);

  it('validar: imprime contagens e não grava; arquivo com BOM é aceito', async () => {
    const antes = (await listarVersoes()).length;
    const ok = await arquivo('ok.json', bom + JSON.stringify({ grupos: [{ termos: ['Fração', 'parte'] }, { termos: ['ler', 'leitura', 'lição'] }] }));
    const r = await executarComandoSinonimos(['validar', ok], ler);
    expect(r.codigo).toBe(0);
    expect(r.linhas.join('\n')).toMatch(/2 grupo\(s\), 5 termo\(s\)\. Nada foi gravado/);
    expect((await listarVersoes()).length).toBe(antes);
  });

  it('validar arquivo inválido: lista os problemas por grupo, código 1; JSON quebrado e arquivo inexistente também recusam', async () => {
    const ruim = await arquivo('ruim.json', JSON.stringify({ grupos: [{ termos: ['um', 'dois'] }, { termos: ['dois', 'tres'] }, { termos: ['x'.repeat(61), 'ok'] }] }));
    const r = await executarComandoSinonimos(['validar', ruim], ler);
    expect(r.codigo).toBe(1);
    expect(r.linhas.join('\n')).toMatch(/grupo 2: termo "dois": já está no grupo 1/);
    expect(r.linhas.join('\n')).toMatch(/grupo 3/);
    expect((await executarComandoSinonimos(['validar', await arquivo('x.json', '{ quebrado')], ler)).codigo).toBe(1);
    expect((await executarComandoSinonimos(['validar', join(pasta, 'nao-existe.json')], ler)).codigo).toBe(1);
  });

  it('carregar, listar, publicar, copiar e arquivar de ponta a ponta', async () => {
    const ok = await arquivo('carga.json', JSON.stringify({ grupos: [{ termos: ['barco', 'navio'] }] }));
    const c = await executarComandoSinonimos(['carregar', ok, '--criada-por', emailAdmin], ler);
    expect(c.codigo).toBe(0);
    const n = Number(/Versão (\d+) criada em rascunho/.exec(c.linhas[0]!)![1]);
    criadas.push(n);
    const l = await executarComandoSinonimos(['listar'], ler);
    expect(l.linhas.some((x) => x.startsWith(`${n} | rascunho |`))).toBe(true);
    const p = await executarComandoSinonimos(['publicar', String(n)], ler);
    expect(p).toMatchObject({ codigo: 0 });
    expect(p.linhas[0]).toMatch(/publicada/);
    const cp = await executarComandoSinonimos(['copiar', String(n), '--criada-por', emailAdmin], ler);
    expect(cp.codigo).toBe(0);
    criadas.push(Number(/Versão (\d+) criada em rascunho/.exec(cp.linhas[0]!)![1]));
    expect((await executarComandoSinonimos(['arquivar', String(n)], ler)).codigo).toBe(0);
    expect((await executarComandoSinonimos(['arquivar', String(n)], ler)).codigo).toBe(1);
  });

  it('uso incorreto (código 2): comando desconhecido, argumentos faltando, número inválido, --criada-por ausente', async () => {
    for (const a of [[], ['xyz'], ['validar'], ['carregar', 'a.json'], ['carregar', 'a.json', '--criada-por'], ['publicar'], ['publicar', 'abc'], ['publicar', '0'], ['arquivar', '-1'], ['copiar', '3'], ['listar', 'extra']]) {
      const r = await executarComandoSinonimos(a, ler);
      expect(r.codigo, JSON.stringify(a)).toBe(2);
      expect(r.linhas.join('\n')).toMatch(/Uso: npm run assistente:sinonimos/);
    }
  });

  it('falha inesperada: mostra só o nome do tipo do erro, sem a mensagem (que poderia trazer host, usuário ou senha)', async () => {
    const espiao = vi.spyOn(db, '$queryRaw').mockRejectedValue(Object.assign(new Error('connect postgresql://usuario:SEGREDO123@servidor.exemplo:5432/banco falhou'), { name: 'ErroDeConexaoFalso' }));
    try {
      const r = await executarComandoSinonimos(['listar'], ler);
      expect(r.codigo).toBe(2);
      const saida = r.linhas.join('\n');
      expect(saida).toMatch(/Falha inesperada \(ErroDeConexaoFalso\)/);
      for (const proibido of ['SEGREDO123', 'servidor.exemplo', 'postgresql://', 'usuario']) expect(saida).not.toContain(proibido);
    } finally {
      espiao.mockRestore();
    }
  });

  it('o script real (npm run assistente:sinonimos) roda com tsx: listar sai com 0; comando inválido sai com 2; nenhuma saída traz a URL do banco nem o segredo do JWT', () => {
    const tsx = join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
    expect(existsSync(tsx)).toBe(true);
    const senha = decodeURIComponent(new URL(process.env.DATABASE_URL!).password);
    const segredos = [senha, process.env.JWT_SECRET!, process.env.DATABASE_URL!];
    const rodar = (...args: string[]) => spawnSync(process.execPath, [tsx, 'scripts/assistente-sinonimos.ts', ...args], { encoding: 'utf8', env: process.env, cwd: process.cwd(), timeout: 120000 });
    const lista = rodar('listar');
    expect(lista.status).toBe(0);
    expect(lista.stdout).toMatch(/numero \| estado \| criada_em/);
    const invalido = rodar('comando-inexistente');
    expect(invalido.status).toBe(2);
    expect(invalido.stderr).toMatch(/Uso: npm run assistente:sinonimos/);
    for (const saida of [lista.stdout, lista.stderr, invalido.stdout, invalido.stderr]) for (const s of segredos) if (s) expect(saida).not.toContain(s);
  });
});
