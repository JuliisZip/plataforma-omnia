import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '../../shared/database.js';
import { configuracaoAssistente } from '../../shared/assistente-config.js';
import { dobrarLexemas, tsqueryDoTexto } from './chave-radical.js';

// Versões de sinônimos do assistente de pesquisa (fase 5, fatia 1, plano seção 6). Sem rota HTTP e sem tela: quem usa este módulo é o
// script de operador (scripts/assistente-sinonimos.ts, via sinonimos-cli.ts) e, para LER a versão publicada, a busca (E6).
//
// Regras que o módulo aplica antes de gravar (o banco continua sendo a barreira final: CHECKs, gatilhos e índice único parcial da 13ª
// migração):
//  - cada grupo tem de 2 até ASSISTENTE_SINONIMOS_MAX_POR_GRUPO termos; um termo em um só grupo (também depois de normalizado);
//  - o texto gravado é o que o BANCO devolve de public.biblioteca_dobrar_pt (nada de normalização de acento em JavaScript): a
//    restrição CHECK exige exatamente isso; antes, só se juntam os espaços e se aparam as pontas;
//  - cada termo normalizado tem de 2 a 60 caracteres, até 4 palavras, ao menos uma letra ou dígito e nenhum caractere de controle ou
//    invisível; ao menos um grupo; no máximo MAX_GRUPOS grupos e MAX_TERMOS termos por arquivo;
//  - publicar: arquivar a publicada anterior afeta NO MÁXIMO uma linha (zero na primeira publicação) e publicar a nova afeta EXATAMENTE
//    uma, na MESMA transação e nessa ordem; qualquer outro número desfaz tudo;
//  - uma versão publicada ou arquivada é imutável (quem garante são os gatilhos); para "voltar" copia-se uma versão em um rascunho novo.
// Nenhuma mensagem deste módulo traz texto de consulta de usuário, URL de banco ou credencial.

export const MAX_GRUPOS = 2000;
export const MAX_TERMOS = 20000;
export const MAX_PALAVRAS_DO_TERMO = 4;

export class ErroSinonimos extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErroSinonimos';
  }
}

export interface ProblemaDoArquivo {
  grupo: number | null; // posição do grupo no arquivo, começando em 1; null quando o problema é do arquivo todo
  mensagem: string;
}

export interface ArquivoValidado {
  grupos: string[][]; // termos JÁ normalizados pelo banco, na ordem do arquivo
  totalTermos: number;
}

export type ResultadoValidacao = { ok: true; arquivo: ArquivoValidado; avisos: AvisoDoArquivo[] } | { ok: false; problemas: ProblemaDoArquivo[] };

type Cliente = Pick<typeof db, '$queryRaw' | '$executeRaw'>;

const esquemaDoArquivo = (maxPorGrupo: number) =>
  z
    .object({ grupos: z.array(z.object({ termos: z.array(z.string()).min(2).max(maxPorGrupo) }).strict()).min(1).max(MAX_GRUPOS) })
    .strict();

const juntarEspacos = (t: string): string => t.normalize('NFC').replace(/\s+/g, ' ').trim();

async function normalizarNoBanco(cliente: Cliente, termos: string[]): Promise<string[]> {
  if (!termos.length) return [];
  const linhas = await cliente.$queryRaw<{ n: string }[]>`
    SELECT public.biblioteca_dobrar_pt(u.t) AS n
      FROM unnest(${termos}::text[]) WITH ORDINALITY AS u(t, ord)
     ORDER BY u.ord`;
  return linhas.map((l) => l.n);
}

// Valida o conteúdo de um arquivo já lido e convertido de JSON. Não grava nada. Lê do banco só a normalização dos termos.
export async function validarArquivoSinonimos(
  entrada: unknown,
  opcoes: { maxPorGrupo?: number; cliente?: Cliente } = {},
): Promise<ResultadoValidacao> {
  const maxPorGrupo = opcoes.maxPorGrupo ?? configuracaoAssistente().sinonimosMaxPorGrupo;
  const cliente = opcoes.cliente ?? db;
  const lido = esquemaDoArquivo(maxPorGrupo).safeParse(entrada);
  if (!lido.success) {
    const problemas = lido.error.issues.slice(0, 20).map((i): ProblemaDoArquivo => {
      const g = i.path[0] === 'grupos' && typeof i.path[1] === 'number' ? i.path[1] + 1 : null;
      const campo = i.path.slice(g === null ? 0 : 2).join('.') || 'arquivo';
      return { grupo: g, mensagem: `formato inválido em "${campo}" (${i.message})` };
    });
    return { ok: false, problemas };
  }
  const brutos = lido.data.grupos.map((g) => g.termos.map(juntarEspacos));
  const total = brutos.reduce((s, g) => s + g.length, 0);
  if (total > MAX_TERMOS) return { ok: false, problemas: [{ grupo: null, mensagem: `o arquivo tem ${total} termos; o máximo é ${MAX_TERMOS}` }] };

  // Termos com caractere de controle ou invisível (inclusive NUL, que o PostgreSQL não aceita em texto) não vão ao banco; são recusados abaixo.
  const proibido = (t: string): boolean => /[\p{Cc}\p{Cf}]/u.test(t);
  const planos = await normalizarNoBanco(cliente, brutos.flat().map((t) => (proibido(t) ? 'x' : t)));
  const problemas: ProblemaDoArquivo[] = [];
  const onde = new Map<string, number>(); // termo normalizado -> grupo (1-based) em que apareceu
  const grupos: string[][] = [];
  let k = 0;
  brutos.forEach((termos, gi) => {
    const normalizados: string[] = [];
    for (let i = 0; i < termos.length; i++) {
      const original = termos[i]!;
      const n = juntarEspacos(planos[k++]!);
      const nGrupo = gi + 1;
      const falha = (mensagem: string) => problemas.push({ grupo: nGrupo, mensagem: `termo "${original}": ${mensagem}` });
      if (proibido(original)) { falha('contém caractere de controle ou invisível'); continue; }
      if ([...n].length < 2 || [...n].length > 60) { falha('precisa ter de 2 a 60 caracteres'); continue; }
      if (n.split(' ').length > MAX_PALAVRAS_DO_TERMO) { falha(`precisa ter no máximo ${MAX_PALAVRAS_DO_TERMO} palavras`); continue; }
      if (!/[\p{L}\p{N}]/u.test(n)) { falha('precisa ter ao menos uma letra ou um dígito'); continue; }
      const antes = onde.get(n);
      if (antes !== undefined) {
        falha(antes === nGrupo ? 'repetido no mesmo grupo (depois de normalizado)' : `já está no grupo ${antes} (um termo só pode estar em um grupo)`);
        continue;
      }
      onde.set(n, nGrupo);
      normalizados.push(n);
    }
    if (normalizados.length < 2 && !problemas.some((p) => p.grupo === gi + 1)) problemas.push({ grupo: gi + 1, mensagem: 'o grupo precisa de ao menos 2 termos diferentes' });
    grupos.push(normalizados);
  });
  if (problemas.length) return { ok: false, problemas };
  return { ok: true, arquivo: { grupos, totalTermos: total }, avisos: await avisosDoArquivo(cliente, grupos) };
}

// AVISOS do arquivo (não bloqueiam): termos que o reconhecimento por radical trata como o MESMO termo digitado. Dois termos com a mesma chave
// de radical (por exemplo, "fração" e "frações") em grupos diferentes fazem uma consulta acionar os dois grupos; no mesmo grupo, um deles é
// redundante. A chave é a da busca (chave-radical.ts), calculada pelo banco. Os textos são os termos do arquivo do operador, nunca consulta.
export interface AvisoDoArquivo {
  tipo: 'entre_grupos' | 'mesmo_grupo';
  itens: { termo: string; grupo: number }[]; // termos normalizados e o número do grupo (a partir de 1)
  mensagem: string;
}

async function avisosDoArquivo(cliente: Cliente, grupos: string[][]): Promise<AvisoDoArquivo[]> {
  const itens = grupos.flatMap((g, i) => g.map((termo) => ({ termo, grupo: i + 1 })));
  if (!itens.length) return [];
  const linhas = await cliente.$queryRaw<{ chave: string }[]>`
    SELECT CASE WHEN numnode(x.tq) > 0 THEN ${dobrarLexemas(Prisma.sql`x.tq`)} ELSE '' END AS chave
      FROM unnest(${itens.map((i) => i.termo)}::text[]) WITH ORDINALITY AS u(t, ord)
      CROSS JOIN LATERAL (SELECT ${tsqueryDoTexto(Prisma.sql`u.t`)} AS tq) x
     ORDER BY u.ord`;
  const porChave = new Map<string, { termo: string; grupo: number }[]>();
  linhas.forEach((l, i) => { if (l.chave) (porChave.get(l.chave) ?? porChave.set(l.chave, []).get(l.chave)!).push(itens[i]!); });
  const avisos: AvisoDoArquivo[] = [];
  const lista = (v: { termo: string; grupo: number }[]) => v.map((x) => `"${x.termo}" (grupo ${x.grupo})`).join(', ');
  for (const v of porChave.values()) {
    if (v.length < 2) continue;
    if (new Set(v.map((x) => x.grupo)).size > 1)
      avisos.push({ tipo: 'entre_grupos', itens: v, mensagem: `termos de GRUPOS diferentes têm o mesmo radical e acionam os dois grupos juntos: ${lista(v)}` });
    for (const g of new Set(v.map((x) => x.grupo))) {
      const doGrupo = v.filter((x) => x.grupo === g);
      if (doGrupo.length > 1) avisos.push({ tipo: 'mesmo_grupo', itens: doGrupo, mensagem: `termos do MESMO grupo têm o mesmo radical (um deles é redundante): ${lista(doGrupo)}` });
    }
  }
  return avisos;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Operações sobre versões

export interface ResumoDaVersao {
  numero: number;
  estado: 'rascunho' | 'publicada' | 'arquivada';
  criadaEm: Date;
  publicadaEm: Date | null;
  arquivadaEm: Date | null;
  grupos: number;
  termos: number;
}

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

// Serializa as operações de escrita sobre as versões (carregar, copiar, publicar, arquivar). Leituras da busca não são bloqueadas.
const travarVersoes = (tx: Tx) => tx.$executeRaw`LOCK TABLE public.assistente_sinonimo_versoes IN SHARE ROW EXCLUSIVE MODE`;

// O login normaliza o e-mail com trim e minúsculas (auth.routes.ts), e os e-mails são gravados assim: --criada-por faz o mesmo.
async function idDoOperador(tx: Tx, email: string): Promise<string> {
  const achados = await tx.$queryRaw<{ id: string; perfil: string; ativo: boolean }[]>`
    SELECT id, perfil::text AS perfil, ativo FROM public.usuarios WHERE email = ${email.trim().toLowerCase()}`;
  const u = achados[0];
  if (!u) throw new ErroSinonimos('Não existe usuário com o e-mail informado em --criada-por.');
  if (u.perfil !== 'admin' || !u.ativo) throw new ErroSinonimos('O e-mail informado em --criada-por precisa ser de um administrador ativo.');
  return u.id;
}

async function criarRascunho(tx: Tx, criadaPor: string): Promise<{ id: string; numero: number }> {
  const [proximo] = await tx.$queryRaw<{ n: number }[]>`SELECT COALESCE(MAX(numero), 0)::int + 1 AS n FROM public.assistente_sinonimo_versoes`;
  const [v] = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO public.assistente_sinonimo_versoes (numero, criada_por) VALUES (${proximo!.n}, ${criadaPor}::uuid) RETURNING id`;
  return { id: v!.id, numero: proximo!.n };
}

// Cria uma versão em RASCUNHO com o próximo número e insere os termos, tudo numa transação.
export async function carregarVersao(arquivo: ArquivoValidado, emailDoAdmin: string): Promise<{ numero: number; grupos: number; termos: number }> {
  return db.$transaction(async (tx) => {
    const criadaPor = await idDoOperador(tx, emailDoAdmin);
    await travarVersoes(tx);
    const v = await criarRascunho(tx, criadaPor);
    const grupo: number[] = [];
    const termo: string[] = [];
    arquivo.grupos.forEach((g, gi) => g.forEach((t) => { grupo.push(gi + 1); termo.push(t); }));
    await tx.$executeRaw`
      INSERT INTO public.assistente_sinonimo_termos (versao_id, grupo, termo)
      SELECT ${v.id}::uuid, x.g, x.t FROM unnest(${grupo}::int[], ${termo}::text[]) AS x(g, t)`;
    return { numero: v.numero, grupos: arquivo.grupos.length, termos: termo.length };
  }, { maxWait: 15000, timeout: 60000 });
}

// Cria um rascunho novo com o conteúdo de uma versão em qualquer estado (é assim que se faz um retorno).
export async function copiarVersao(numero: number, emailDoAdmin: string): Promise<{ numero: number; deNumero: number; grupos: number; termos: number }> {
  return db.$transaction(async (tx) => {
    const criadaPor = await idDoOperador(tx, emailDoAdmin);
    await travarVersoes(tx);
    const [origem] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM public.assistente_sinonimo_versoes WHERE numero = ${numero}`;
    if (!origem) throw new ErroSinonimos(`A versão ${numero} não existe.`);
    const v = await criarRascunho(tx, criadaPor);
    await tx.$executeRaw`
      INSERT INTO public.assistente_sinonimo_termos (versao_id, grupo, termo)
      SELECT ${v.id}::uuid, grupo, termo FROM public.assistente_sinonimo_termos WHERE versao_id = ${origem.id}::uuid`;
    const [c] = await tx.$queryRaw<{ g: number; t: number }[]>`
      SELECT count(DISTINCT grupo)::int AS g, count(*)::int AS t FROM public.assistente_sinonimo_termos WHERE versao_id = ${v.id}::uuid`;
    return { numero: v.numero, deNumero: numero, grupos: c!.g, termos: c!.t };
  }, { maxWait: 15000, timeout: 60000 });
}

export async function listarVersoes(cliente: Cliente = db): Promise<ResumoDaVersao[]> {
  const linhas = await cliente.$queryRaw<
    { numero: number; estado: ResumoDaVersao['estado']; criada_em: Date; publicada_em: Date | null; arquivada_em: Date | null; grupos: number; termos: number }[]
  >`
    SELECT v.numero, v.estado, v.criada_em, v.publicada_em, v.arquivada_em,
           count(DISTINCT t.grupo)::int AS grupos, count(t.id)::int AS termos
      FROM public.assistente_sinonimo_versoes v
      LEFT JOIN public.assistente_sinonimo_termos t ON t.versao_id = v.id
     GROUP BY v.id ORDER BY v.numero`;
  return linhas.map((l) => ({ numero: l.numero, estado: l.estado, criadaEm: l.criada_em, publicadaEm: l.publicada_em, arquivadaEm: l.arquivada_em, grupos: l.grupos, termos: l.termos }));
}

// Publica a versão em rascunho. Arquivar a publicada atual afeta no máximo uma linha (zero na primeira publicação); publicar afeta exatamente
// uma. Tudo na mesma transação: qualquer outro número, ou qualquer erro, desfaz tudo.
export async function publicarVersao(numero: number): Promise<{ publicada: number; arquivadaAnterior: number | null; primeiraPublicacao: boolean }> {
  return db.$transaction(async (tx) => {
    await travarVersoes(tx);
    const [v] = await tx.$queryRaw<{ id: string; estado: string }[]>`SELECT id, estado FROM public.assistente_sinonimo_versoes WHERE numero = ${numero}`;
    if (!v) throw new ErroSinonimos(`A versão ${numero} não existe.`);
    if (v.estado !== 'rascunho') throw new ErroSinonimos(`A versão ${numero} está ${v.estado === 'publicada' ? 'publicada' : 'arquivada'}; só um rascunho pode ser publicado.`);
    const grupos = await tx.$queryRaw<{ grupo: number; n: number }[]>`
      SELECT grupo, count(*)::int AS n FROM public.assistente_sinonimo_termos WHERE versao_id = ${v.id}::uuid GROUP BY grupo`;
    if (!grupos.length) throw new ErroSinonimos(`A versão ${numero} não tem grupos nem termos.`);
    if (grupos.some((g) => g.n < 2)) throw new ErroSinonimos(`A versão ${numero} tem grupo com menos de 2 termos.`);

    const [anterior] = await tx.$queryRaw<{ numero: number }[]>`SELECT numero FROM public.assistente_sinonimo_versoes WHERE estado = 'publicada'`;
    const arquivadas = await tx.$executeRaw`
      UPDATE public.assistente_sinonimo_versoes SET estado = 'arquivada', arquivada_em = now() WHERE estado = 'publicada'`;
    if (arquivadas > 1) throw new ErroSinonimos(`Havia ${arquivadas} versões publicadas; no máximo uma é esperada. Nada foi alterado.`);
    const publicadas = await tx.$executeRaw`
      UPDATE public.assistente_sinonimo_versoes SET estado = 'publicada', publicada_em = now() WHERE id = ${v.id}::uuid AND estado = 'rascunho'`;
    if (publicadas !== 1) throw new ErroSinonimos(`A publicação da versão ${numero} afetou ${publicadas} linhas (esperado: exatamente 1). Nada foi alterado.`);
    return { publicada: numero, arquivadaAnterior: arquivadas === 1 ? (anterior?.numero ?? null) : null, primeiraPublicacao: arquivadas === 0 };
  }, { maxWait: 15000, timeout: 60000 });
}

// Arquiva a versão publicada sem substituir (a busca volta a funcionar sem sinônimos).
export async function arquivarVersao(numero: number): Promise<{ arquivada: number }> {
  return db.$transaction(async (tx) => {
    await travarVersoes(tx);
    const [v] = await tx.$queryRaw<{ estado: string }[]>`SELECT estado FROM public.assistente_sinonimo_versoes WHERE numero = ${numero}`;
    if (!v) throw new ErroSinonimos(`A versão ${numero} não existe.`);
    if (v.estado !== 'publicada') throw new ErroSinonimos(`A versão ${numero} está ${v.estado === 'rascunho' ? 'em rascunho' : 'arquivada'}; só a versão publicada pode ser arquivada.`);
    const n = await tx.$executeRaw`
      UPDATE public.assistente_sinonimo_versoes SET estado = 'arquivada', arquivada_em = now() WHERE numero = ${numero} AND estado = 'publicada'`;
    if (n !== 1) throw new ErroSinonimos(`O arquivamento da versão ${numero} afetou ${n} linhas (esperado: exatamente 1). Nada foi alterado.`);
    return { arquivada: numero };
  }, { maxWait: 15000, timeout: 60000 });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Leitura da versão publicada (usada pela busca, E6b)

export interface TermoDaVersao {
  grupo: number; // número do grupo como foi carregado (1, 2, ...)
  termo: string; // normalizado (biblioteca_dobrar_pt)
}

export interface SinonimosPublicados {
  versaoId: string;
  numero: number;
  // grupos[i] = termos (normalizados) do i-ésimo grupo, em ordem de número; indice: termo normalizado -> posição do grupo em `grupos`
  grupos: readonly (readonly string[])[];
  indice: ReadonlyMap<string, number>;
  // Termos por NÚMERO de grupo (ordenados) e termos por CHAVE DE RADICAL (E6b): a chave é a mesma da tsquery das alternativas
  // (chave-radical.ts), calculada pelo banco uma vez por versão. Termo sem chave (só palavras ignoradas) não entra em porChave.
  termosDoGrupo: ReadonlyMap<number, readonly string[]>;
  porChave: ReadonlyMap<string, readonly TermoDaVersao[]>;
}

// Cache por id da versão: os termos de uma versão publicada ou arquivada não mudam. Guarda poucas versões (a publicada e algumas recentes).
const cachePorVersao = new Map<string, SinonimosPublicados>();
const CACHE_MAXIMO = 8;
export const limparCacheDeSinonimosParaTeste = (): void => cachePorVersao.clear();

// Carga em andamento por id da versão: várias buscas simultâneas na primeira vez esperam a MESMA carga (uma só instrução). Se a carga falhar,
// nada é guardado (nem a promessa, nem resultado) e a próxima busca tenta de novo.
const cargaEmAndamento = new Map<string, Promise<SinonimosPublicados>>();

// Carrega (ou devolve do cache) os termos de uma versão com as chaves de radical. Uma instrução, só na primeira vez de cada versão;
// o cálculo das chaves (phraseto_tsquery de cada termo) é o custo medido na E6b e por isso fica fora do caminho de cada busca.
export function carregarTermosDaVersao(versaoId: string, numero: number, cliente: Cliente = db): Promise<SinonimosPublicados> {
  const guardado = cachePorVersao.get(versaoId);
  if (guardado) return Promise.resolve(guardado);
  const andamento = cargaEmAndamento.get(versaoId);
  if (andamento) return andamento;
  const promessa = lerTermosDaVersao(versaoId, numero, cliente)
    .then((lido) => {
      if (cachePorVersao.size >= CACHE_MAXIMO) cachePorVersao.delete(cachePorVersao.keys().next().value!);
      cachePorVersao.set(versaoId, lido);
      return lido;
    })
    .finally(() => cargaEmAndamento.delete(versaoId));
  cargaEmAndamento.set(versaoId, promessa);
  return promessa;
}

async function lerTermosDaVersao(versaoId: string, numero: number, cliente: Cliente): Promise<SinonimosPublicados> {
  const linhas = await cliente.$queryRaw<{ grupo: number; termo: string; chave: string }[]>`
    SELECT t.grupo, t.termo, CASE WHEN numnode(x.tq) > 0 THEN ${dobrarLexemas(Prisma.sql`x.tq`)} ELSE '' END AS chave
      FROM public.assistente_sinonimo_termos t
      CROSS JOIN LATERAL (SELECT ${tsqueryDoTexto(Prisma.sql`t.termo`)} AS tq) x
     WHERE t.versao_id = ${versaoId}::uuid
     ORDER BY t.grupo, t.termo`;
  const termosDoGrupo = new Map<number, string[]>();
  const porChave = new Map<string, TermoDaVersao[]>();
  for (const l of linhas) {
    (termosDoGrupo.get(l.grupo) ?? termosDoGrupo.set(l.grupo, []).get(l.grupo)!).push(l.termo);
    if (l.chave) (porChave.get(l.chave) ?? porChave.set(l.chave, []).get(l.chave)!).push({ grupo: l.grupo, termo: l.termo });
  }
  const numeros = [...termosDoGrupo.keys()].sort((x, y) => x - y);
  const grupos = numeros.map((g) => termosDoGrupo.get(g)!);
  const indice = new Map<string, number>();
  grupos.forEach((g, i) => g.forEach((tt) => indice.set(tt, i)));
  return { versaoId, numero, grupos, indice, termosDoGrupo, porChave };
}
