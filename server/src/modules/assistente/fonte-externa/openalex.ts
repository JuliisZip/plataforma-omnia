import { logger } from '../../../shared/logger.js';
import { z } from '../../../shared/validation.js';

// Cliente da OpenAlex (fase 5, fatia 2). É a ÚNICA saída de rede do servidor do Omnia.
//
// O que ele garante (cada item é testado em tests/openalex-cliente.test.ts, com fetch simulado; os testes nunca acessam a rede):
//  - host fixo: só https://api.openalex.org/works. Nenhuma parte da URL vem do usuário: a única entrada variável são os TERMOS já
//    filtrados (termos-permitidos.ts), colocados como valor de um parâmetro de consulta pela própria classe URL;
//  - sem redirecionamento (redirect: 'error'), sem cookies, só GET;
//  - timeout curto (AbortSignal.timeout) que também vale para a leitura do corpo; corpo limitado em bytes (lido em pedaços e cortado);
//  - no máximo 2 chamadas em andamento; cache em memória com validade; circuito aberto depois de falhas; teto diário GLOBAL de chamadas.
//    LIMITAÇÃO: cache, circuito e teto vivem na memória do processo. Reiniciar o serviço (no plano gratuito do Render isso ocorre a cada
//    suspensão por inatividade e a cada deploy) zera os três; com mais de uma instância, cada uma teria o seu. Por isso o teto é conservador;
//  - todos os campos exibidos vêm DIRETO da resposta da fonte (nada é gerado nem completado pelo Omnia). Textos são limpos de tags e de
//    caracteres de controle e de direção; só links https; obras retratadas são EXCLUÍDAS (na consulta e de novo aqui).
// A chave (OPENALEX_API_KEY) é lida só na hora da chamada, enviada no cabeçalho Authorization e nunca registrada em log.

export const HOST_OPENALEX = 'api.openalex.org';
const CAMINHO = '/works';
const CAMPOS = ['id', 'doi', 'title', 'publication_year', 'type', 'is_retracted', 'language', 'authorships', 'primary_location', 'open_access'];
const ITENS_PEDIDOS = 10;
const ITENS_MOSTRADOS = 5;
const MAX_CONCORRENTES = 2;
const FALHAS_PARA_ABRIR = 3;
const ESPERA_PADRAO_S = 60;
const ESPERA_MAXIMA_S = 600;

// Tipos de obra aceitos (valor `type` da OpenAlex; vocabulário oficial em https://help.openalex.org/data/work-types/, 25 valores, lido na
// etapa 553). Os demais (other, paratext, erratum, peer-review, dataset, editorial, letter...) são descartados.
// 'conference-paper' entrou na etapa 553: no piloto (20 consultas em português) vieram 9 trabalhos completos em evento, 8 com DOI, que eram
// descartados. 'other' (3 no piloto) continua fora: não diz o que a obra é.
export const TIPOS_ACEITOS = ['article', 'preprint', 'book', 'book-chapter', 'conference-paper', 'dissertation', 'report', 'review'] as const;
export type TipoDeObra = (typeof TIPOS_ACEITOS)[number];

export interface ReferenciaCientifica {
  titulo: string;
  autores: string[];
  maisAutores: number;
  instituicoes: string[];
  periodico: string | null;
  ano: number | null;
  doi: string | null; // só o identificador (10.xxxx/...), nunca a URL
  link: string; // https: página original da obra ou, se faltar, o link do DOI
  tipo: TipoDeObra;
  preprint: boolean;
  acessoAberto: boolean | null;
  statusAcessoAberto: string | null;
  linkAcessoAberto: string | null;
  idioma: string | null;
}

export type MotivoDeIndisponibilidade =
  | 'circuito_aberto' | 'ocupado' | 'timeout' | 'erro_de_rede' | 'resposta_invalida' | 'resposta_grande' | 'fonte_limitou' | 'erro_http';

export type ResultadoDaFonte =
  | { estado: 'ok'; referencias: ReferenciaCientifica[]; doCache: boolean; omitidas: { retratadas: number; invalidas: number } }
  | { estado: 'sem_resultado'; doCache: boolean; omitidas: { retratadas: number; invalidas: number } }
  | { estado: 'indisponivel'; motivo: MotivoDeIndisponibilidade; httpStatus?: number }
  | { estado: 'limite_diario' };

export interface ConfiguracaoDaFonte {
  timeoutMs: number;
  tetoDiario: number;
  maxBytes?: number;
  validadeCacheMs?: number;
  maxEntradasCache?: number;
}
export interface DependenciasDaFonte {
  fetch?: typeof fetch;
  agora?: () => number;
  chave?: () => string | undefined;
}

// ---------- limpeza e mapeamento (puros, exportados para teste) ----------
const TAGS = /<[^>]*>/g;
// controle C0/C1, largura zero, marcas e isolamentos de direção (podem inverter a ordem visual do texto), espaço de separação de linha
const PERIGOSOS = new RegExp(
  `[${[[0, 31], [127, 159], [0x200b, 0x200f], [0x2028, 0x2029], [0x202a, 0x202e], [0x2060, 0x2069], [0xfeff, 0xfeff]]
    .map(([a, b]) => `${String.fromCharCode(a!)}-${String.fromCharCode(b!)}`)
    .join('')}]`,
  'g',
);
export function limparTexto(valor: unknown, max: number): string | null {
  if (typeof valor !== 'string') return null;
  const t = valor.normalize('NFC').replace(TAGS, ' ').replace(PERIGOSOS, ' ').replace(/\s+/g, ' ').trim();
  if (t === '') return null;
  return [...t].length > max ? `${[...t].slice(0, max - 1).join('')}…` : t;
}

const DOI_URL = /^https:\/\/doi\.org\/(10\.\d{4,9}\/[^\s<>"']{1,200})$/i;
export const doiDe = (valor: unknown): string | null => (typeof valor === 'string' ? (DOI_URL.exec(valor.trim())?.[1] ?? null) : null);
export function linkHttps(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length > 2000) return null;
  try {
    const u = new URL(valor.trim());
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

const texto = z.string().nullish();
const esquemaDaObra = z.object({
  title: texto,
  doi: texto,
  publication_year: z.number().nullish(),
  type: texto,
  is_retracted: z.boolean().nullish(),
  language: texto,
  authorships: z
    .array(z.object({ author: z.object({ display_name: texto }).nullish(), institutions: z.array(z.object({ display_name: texto }).nullish()).nullish() }).nullish())
    .nullish(),
  primary_location: z.object({ landing_page_url: texto, source: z.object({ display_name: texto }).nullish() }).nullish(),
  open_access: z.object({ is_oa: z.boolean().nullish(), oa_status: texto, oa_url: texto }).nullish(),
});
const esquemaDaResposta = z.object({ results: z.array(z.unknown()) });

export function mapearObras(json: unknown): { referencias: ReferenciaCientifica[]; omitidas: { retratadas: number; invalidas: number } } {
  const lista = esquemaDaResposta.parse(json).results;
  const referencias: ReferenciaCientifica[] = [];
  const omitidas = { retratadas: 0, invalidas: 0 };
  for (const bruto of lista) {
    const lido = esquemaDaObra.safeParse(bruto);
    if (!lido.success) {
      omitidas.invalidas++;
      continue;
    }
    const o = lido.data;
    if (o.is_retracted === true) {
      omitidas.retratadas++;
      continue;
    }
    const tipo = (TIPOS_ACEITOS as readonly string[]).includes(o.type ?? '') ? (o.type as TipoDeObra) : null;
    const titulo = limparTexto(o.title, 300);
    const doi = doiDe(o.doi);
    // Só links https (decisão da etapa 554): link http nunca é exibido nem "promovido" a https (poderia não existir). Sem link https
    // nem DOI, a obra é descartada (no piloto 553, cerca de 18 de 200 obras brutas provavelmente caíram aqui; causa não confirmada).
    const link = linkHttps(o.primary_location?.landing_page_url) ?? (doi ? `https://doi.org/${doi}` : null);
    if (!tipo || !titulo || !link) {
      omitidas.invalidas++;
      continue;
    }
    const nomes = (o.authorships ?? []).map((a) => limparTexto(a?.author?.display_name, 120)).filter((n): n is string => n !== null);
    const instituicoes = [
      ...new Set((o.authorships ?? []).flatMap((a) => (a?.institutions ?? []).map((i) => limparTexto(i?.display_name, 160))).filter((n): n is string => n !== null)),
    ].slice(0, 3);
    referencias.push({
      titulo,
      autores: nomes.slice(0, 5),
      maisAutores: Math.max(0, nomes.length - 5),
      instituicoes,
      periodico: limparTexto(o.primary_location?.source?.display_name, 200),
      ano: typeof o.publication_year === 'number' && o.publication_year >= 1000 && o.publication_year <= 2100 ? Math.trunc(o.publication_year) : null,
      doi,
      link,
      tipo,
      preprint: tipo === 'preprint',
      acessoAberto: typeof o.open_access?.is_oa === 'boolean' ? o.open_access.is_oa : null,
      statusAcessoAberto: limparTexto(o.open_access?.oa_status, 30),
      linkAcessoAberto: linkHttps(o.open_access?.oa_url),
      idioma: limparTexto(o.language, 8),
    });
    if (referencias.length >= ITENS_MOSTRADOS) break;
  }
  return { referencias, omitidas };
}

// ---------- URL ----------
// Os termos já vêm filtrados; mesmo assim a função recusa o que não tiver o formato esperado (defesa em profundidade).
const TERMO_VALIDO = /^[\p{L}]{2,30}$/u;
export function montarUrlDaBusca(termos: readonly string[]): URL {
  if (termos.length < 1 || termos.length > 8 || !termos.every((t) => TERMO_VALIDO.test(t))) throw new Error('termos_invalidos');
  const url = new URL(`https://${HOST_OPENALEX}${CAMINHO}`);
  url.searchParams.set('search', termos.join(' '));
  url.searchParams.set('filter', 'language:pt,is_retracted:false');
  url.searchParams.set('per_page', String(ITENS_PEDIDOS));
  url.searchParams.set('select', CAMPOS.join(','));
  if (url.protocol !== 'https:' || url.hostname !== HOST_OPENALEX || url.port !== '' || url.pathname !== CAMINHO) throw new Error('host_invalido');
  return url;
}

// ---------- fonte ----------
class RespostaGrande extends Error {}

export function criarFonteOpenAlex(cfg: ConfiguracaoDaFonte, dep: DependenciasDaFonte = {}) {
  // O fetch é buscado na hora da chamada (e não guardado na criação): o teste pode trocar globalThis.fetch por um espião.
  const buscarHttp: typeof fetch = dep.fetch ?? ((...a) => globalThis.fetch(...a));
  const agora = dep.agora ?? Date.now;
  const chave = dep.chave ?? (() => process.env.OPENALEX_API_KEY);
  const maxBytes = cfg.maxBytes ?? 256 * 1024;
  const validade = cfg.validadeCacheMs ?? 6 * 3600_000;
  const maxEntradas = cfg.maxEntradasCache ?? 200;

  const cache = new Map<string, { ate: number; referencias: ReferenciaCientifica[]; omitidas: { retratadas: number; invalidas: number } }>();
  let falhasSeguidas = 0;
  let abertoAte = 0;
  let emAndamento = 0;
  let dia = '';
  let chamadasNoDia = 0;

  const abrir = (segundos: number) => {
    abertoAte = agora() + Math.min(Math.max(segundos, 1), ESPERA_MAXIMA_S) * 1000;
    falhasSeguidas = 0;
  };
  const falhou = (motivo: MotivoDeIndisponibilidade, httpStatus?: number): ResultadoDaFonte => {
    falhasSeguidas++;
    if (falhasSeguidas >= FALHAS_PARA_ABRIR) abrir(ESPERA_PADRAO_S);
    // O log leva só o motivo e o código HTTP: nunca os termos, a URL ou a chave.
    logger.warn({ evento: 'assistente_externo_falha', motivo, httpStatus: httpStatus ?? null }, 'Falha na fonte externa');
    return { estado: 'indisponivel', motivo, ...(httpStatus !== undefined ? { httpStatus } : {}) };
  };

  async function lerCorpo(res: Response): Promise<unknown> {
    const leitor = res.body?.getReader();
    if (!leitor) throw new Error('sem_corpo');
    const pedacos: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await leitor.cancel().catch(() => undefined);
        throw new RespostaGrande();
      }
      pedacos.push(value);
    }
    return JSON.parse(Buffer.concat(pedacos).toString('utf8'));
  }

  async function buscar(termos: readonly string[]): Promise<ResultadoDaFonte> {
    const url = montarUrlDaBusca(termos);
    const chaveDoCache = termos.join(' ');
    const t = agora();

    const guardado = cache.get(chaveDoCache);
    if (guardado && guardado.ate > t) {
      cache.delete(chaveDoCache);
      cache.set(chaveDoCache, guardado); // renova a posição (o mais antigo sai primeiro)
      return guardado.referencias.length
        ? { estado: 'ok', referencias: guardado.referencias, doCache: true, omitidas: guardado.omitidas }
        : { estado: 'sem_resultado', doCache: true, omitidas: guardado.omitidas };
    }
    if (t < abertoAte) return { estado: 'indisponivel', motivo: 'circuito_aberto' };
    const hoje = new Date(t).toISOString().slice(0, 10); // dia UTC: o orçamento da OpenAlex reinicia à meia-noite UTC
    if (hoje !== dia) {
      dia = hoje;
      chamadasNoDia = 0;
    }
    if (chamadasNoDia >= cfg.tetoDiario) return { estado: 'limite_diario' };
    if (emAndamento >= MAX_CONCORRENTES) return { estado: 'indisponivel', motivo: 'ocupado' };

    chamadasNoDia++;
    emAndamento++;
    try {
      const cabecalhos: Record<string, string> = { accept: 'application/json', 'user-agent': 'omnia-tcc-assistente/1.0' };
      const k = chave()?.trim();
      if (k) cabecalhos.authorization = `Bearer ${k}`;
      let res: Response;
      try {
        res = await buscarHttp(url.toString(), { method: 'GET', redirect: 'error', headers: cabecalhos, signal: AbortSignal.timeout(cfg.timeoutMs) });
      } catch (e) {
        return falhou(e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'erro_de_rede');
      }
      if (res.status === 429) {
        const espera = Number.parseInt(res.headers.get('retry-after') ?? '', 10);
        abrir(Number.isFinite(espera) && espera > 0 ? espera : ESPERA_PADRAO_S);
        await res.body?.cancel().catch(() => undefined);
        logger.warn({ evento: 'assistente_externo_falha', motivo: 'fonte_limitou', httpStatus: 429 }, 'Falha na fonte externa');
        return { estado: 'indisponivel', motivo: 'fonte_limitou', httpStatus: 429 };
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        return falhou('erro_http', res.status);
      }
      if (!(res.headers.get('content-type') ?? '').toLowerCase().includes('json')) {
        await res.body?.cancel().catch(() => undefined);
        return falhou('resposta_invalida');
      }
      let mapeado: ReturnType<typeof mapearObras>;
      try {
        mapeado = mapearObras(await lerCorpo(res));
      } catch (e) {
        if (e instanceof RespostaGrande) return falhou('resposta_grande');
        if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return falhou('timeout');
        return falhou('resposta_invalida');
      }
      falhasSeguidas = 0;
      cache.set(chaveDoCache, { ate: agora() + validade, ...mapeado });
      while (cache.size > maxEntradas) cache.delete(cache.keys().next().value as string);
      return mapeado.referencias.length
        ? { estado: 'ok', referencias: mapeado.referencias, doCache: false, omitidas: mapeado.omitidas }
        : { estado: 'sem_resultado', doCache: false, omitidas: mapeado.omitidas };
    } finally {
      emAndamento--;
    }
  }

  return {
    buscar,
    // Só para teste e diagnóstico (sem termos): estado interno.
    estado: () => ({ circuitoAbertoAteMs: abertoAte, chamadasNoDia, entradasNoCache: cache.size, emAndamento }),
  };
}
export type FonteOpenAlex = ReturnType<typeof criarFonteOpenAlex>;
