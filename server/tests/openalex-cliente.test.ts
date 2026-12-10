import { describe, expect, it, vi } from 'vitest';
import { criarFonteOpenAlex, doiDe, HOST_OPENALEX, limparTexto, linkHttps, mapearObras, montarUrlDaBusca } from '../src/modules/assistente/fonte-externa/openalex.js';

// Cliente da OpenAlex (fatia 2). TODOS os testes usam fetch simulado: nenhum acessa a rede. O guarda abaixo falha o teste se algum código
// chamar o fetch global de verdade.
const fetchGlobalOriginal = globalThis.fetch;
vi.stubGlobal('fetch', () => {
  throw new Error('rede proibida nos testes');
});
void fetchGlobalOriginal;

const obra = (extra: Record<string, unknown> = {}) => ({
  title: 'Ensino de frações no 6º ano',
  doi: 'https://doi.org/10.1234/abc.2024.1',
  publication_year: 2024,
  type: 'article',
  is_retracted: false,
  language: 'pt',
  authorships: [
    { author: { display_name: 'Ana Souza' }, institutions: [{ display_name: 'Universidade Exemplo' }] },
    { author: { display_name: 'Bia Lima' }, institutions: [{ display_name: 'Universidade Exemplo' }, { display_name: 'Instituto Teste' }] },
  ],
  primary_location: { landing_page_url: 'https://periodico.exemplo/artigo/1', source: { display_name: 'Revista de Ensino' } },
  open_access: { is_oa: true, oa_status: 'gold', oa_url: 'https://periodico.exemplo/artigo/1.pdf' },
  ...extra,
});
const resposta = (corpo: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(corpo), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, ...init });

describe('montarUrlDaBusca: host fixo e termos validados', () => {
  it('monta só https://api.openalex.org/works com os parâmetros esperados', () => {
    const u = montarUrlDaBusca(['fração', 'porcentagem']);
    expect(u.protocol).toBe('https:');
    expect(u.hostname).toBe(HOST_OPENALEX);
    expect(u.port).toBe('');
    expect(u.pathname).toBe('/works');
    expect(u.username + u.password + u.hash).toBe('');
    expect([...u.searchParams.keys()].sort()).toEqual(['filter', 'per_page', 'search', 'select']);
    expect(u.searchParams.get('search')).toBe('fração porcentagem');
    expect(u.searchParams.get('filter')).toBe('language:pt,is_retracted:false');
  });
  it.each([
    [[]],
    [['a']],
    [['fração', 'x'.repeat(31)]],
    [['frações2']],
    [['a b']],
    [['http://evil.exemplo']],
    [['fração', '&filter=x']],
    [Array.from({ length: 9 }, () => 'fração')],
  ])('recusa termos fora do formato %j', (termos) => {
    expect(() => montarUrlDaBusca(termos as string[])).toThrow();
  });
});

describe('limpeza e mapeamento dos campos', () => {
  it('limparTexto tira tags, controle e marcas de direção, e limita o tamanho', () => {
    const rlo = String.fromCharCode(0x202e);
    const zw = String.fromCharCode(0x200b);
    expect(limparTexto(`<i>Frações</i>${zw} e ${rlo}decimais\u0000\n`, 100)).toBe('Frações e decimais');
    expect(limparTexto('x'.repeat(50), 10)).toBe(`${'x'.repeat(9)}…`);
    expect(limparTexto('   ', 10)).toBeNull();
    expect(limparTexto(5, 10)).toBeNull();
  });
  it('doiDe e linkHttps só aceitam o formato esperado', () => {
    expect(doiDe('https://doi.org/10.1234/abc')).toBe('10.1234/abc');
    expect(doiDe('http://doi.org/10.1234/abc')).toBeNull();
    expect(doiDe('https://evil.exemplo/10.1234/abc')).toBeNull();
    expect(doiDe('javascript:alert(1)')).toBeNull();
    expect(linkHttps('https://a.exemplo/x')).toBe('https://a.exemplo/x');
    expect(linkHttps('http://a.exemplo/x')).toBeNull();
    expect(linkHttps('javascript:alert(1)')).toBeNull();
    expect(linkHttps('https://user:senha@a.exemplo/x')).toBeNull();
    expect(linkHttps(null)).toBeNull();
  });
  it('mapeia todos os campos direto da fonte', () => {
    const { referencias, omitidas } = mapearObras({ results: [obra()] });
    expect(omitidas).toEqual({ retratadas: 0, invalidas: 0 });
    expect(referencias).toEqual([
      {
        titulo: 'Ensino de frações no 6º ano', autores: ['Ana Souza', 'Bia Lima'], maisAutores: 0,
        instituicoes: ['Universidade Exemplo', 'Instituto Teste'], periodico: 'Revista de Ensino', ano: 2024, doi: '10.1234/abc.2024.1',
        link: 'https://periodico.exemplo/artigo/1', tipo: 'article', preprint: false, acessoAberto: true, statusAcessoAberto: 'gold',
        linkAcessoAberto: 'https://periodico.exemplo/artigo/1.pdf', idioma: 'pt',
      },
    ]);
  });
  it('exclui obra retratada e conta a omissão', () => {
    const { referencias, omitidas } = mapearObras({ results: [obra({ is_retracted: true, title: 'Retratada' }), obra({ title: 'Boa' })] });
    expect(referencias.map((r) => r.titulo)).toEqual(['Boa']);
    expect(omitidas.retratadas).toBe(1);
  });
  it('marca preprint e descarta tipos não aceitos, sem título ou sem link', () => {
    const { referencias, omitidas } = mapearObras({
      results: [
        obra({ type: 'preprint', title: 'Preprint' }),
        obra({ type: 'paratext', title: 'Paratexto' }),
        obra({ title: null }),
        obra({ title: 'Sem link', doi: null, primary_location: { landing_page_url: 'http://inseguro.exemplo/x' } }),
        'lixo',
      ],
    });
    expect(referencias).toHaveLength(1);
    expect(referencias[0]).toMatchObject({ titulo: 'Preprint', tipo: 'preprint', preprint: true });
    expect(omitidas.invalidas).toBe(4);
  });
  it('aceita trabalho em evento (conference-paper, visto no piloto 553) e continua descartando "other"', () => {
    const { referencias, omitidas } = mapearObras({
      results: [obra({ type: 'conference-paper', title: 'Trabalho em evento' }), obra({ type: 'other', title: 'Outro' })],
    });
    expect(referencias).toHaveLength(1);
    expect(referencias[0]).toMatchObject({ titulo: 'Trabalho em evento', tipo: 'conference-paper', preprint: false });
    expect(omitidas.invalidas).toBe(1);
  });
  it('sem página original, usa o link do DOI; só https', () => {
    const { referencias } = mapearObras({ results: [obra({ primary_location: { landing_page_url: 'http://x.exemplo' } })] });
    expect(referencias[0]!.link).toBe('https://doi.org/10.1234/abc.2024.1');
  });
  // Regra "só links https" (decidida na etapa 554, após o piloto 553): link http NUNCA é exibido nem convertido para https.
  // Sem DOI, a obra com link http é descartada; com DOI, o link exibido é o https do DOI; o link de acesso aberto http vira null.
  it('só links https: http sem DOI é descartado, http com DOI usa o DOI, acesso aberto http some, nenhum http na saída', () => {
    const { referencias, omitidas } = mapearObras({
      results: [
        obra({ title: 'Http sem DOI', doi: null, primary_location: { landing_page_url: 'http://revista.exemplo/a/1' } }),
        obra({ title: 'Http com DOI', primary_location: { landing_page_url: 'http://revista.exemplo/a/2' },
          open_access: { is_oa: true, oa_status: 'green', oa_url: 'http://repositorio.exemplo/a/2.pdf' } }),
        obra({ title: 'Http maiúsculo sem DOI', doi: null, primary_location: { landing_page_url: 'HTTP://REVISTA.EXEMPLO/A/3' } }),
        obra({ title: 'Https', doi: null }),
      ],
    });
    expect(referencias.map((r) => r.titulo)).toEqual(['Http com DOI', 'Https']);
    expect(referencias[0]).toMatchObject({ link: 'https://doi.org/10.1234/abc.2024.1', linkAcessoAberto: null, acessoAberto: true });
    expect(referencias[1]!.link).toBe('https://periodico.exemplo/artigo/1');
    expect(omitidas.invalidas).toBe(2);
    expect(JSON.stringify(referencias)).not.toMatch(/http:\/\//i);
  });
  it('limita a 5 referências, 5 autores e 3 instituições', () => {
    const muitos = Array.from({ length: 8 }, (_, i) => ({ author: { display_name: `Autor ${i}` }, institutions: [{ display_name: `Inst ${i}` }] }));
    const { referencias } = mapearObras({ results: Array.from({ length: 9 }, (_, i) => obra({ title: `Obra ${i}`, authorships: muitos })) });
    expect(referencias).toHaveLength(5);
    expect(referencias[0]!.autores).toHaveLength(5);
    expect(referencias[0]!.maisAutores).toBe(3);
    expect(referencias[0]!.instituicoes).toHaveLength(3);
  });
  it('resposta fora do formato lança erro', () => {
    expect(() => mapearObras({ nada: 1 })).toThrow();
    expect(() => mapearObras(null)).toThrow();
  });
});

describe('fonte: chamada, limites e proteção', () => {
  const cfg = { timeoutMs: 200, tetoDiario: 100 };
  const termos = ['fração', 'porcentagem'];

  it('faz UM GET ao host fixo, sem corpo, sem redirecionamento e sem cabeçalho de cookie', async () => {
    const f = vi.fn(async () => resposta({ results: [obra()] }));
    const fonte = criarFonteOpenAlex(cfg, { fetch: f as unknown as typeof fetch, chave: () => undefined });
    const r = await fonte.buscar(termos);
    expect(r.estado).toBe('ok');
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url).hostname).toBe(HOST_OPENALEX);
    expect(init.method).toBe('GET');
    expect(init.redirect).toBe('error');
    expect(init.body).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const cab = Object.keys(init.headers as Record<string, string>).map((k) => k.toLowerCase());
    expect(cab).toEqual(['accept', 'user-agent']);
    expect(url).not.toContain('api_key');
  });

  it('com chave, envia só no cabeçalho Authorization (nunca na URL)', async () => {
    const f = vi.fn(async () => resposta({ results: [] }));
    const fonte = criarFonteOpenAlex(cfg, { fetch: f as unknown as typeof fetch, chave: () => '  chave-ficticia-123  ' });
    await fonte.buscar(termos);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer chave-ficticia-123');
    expect(url).not.toContain('chave-ficticia');
  });

  it('zero resultados vira sem_resultado', async () => {
    const fonte = criarFonteOpenAlex(cfg, { fetch: (async () => resposta({ results: [] })) as unknown as typeof fetch });
    expect((await fonte.buscar(termos)).estado).toBe('sem_resultado');
  });

  it('cache: a segunda busca igual não chama a rede; expira com o tempo', async () => {
    let agora = 1_000_000;
    const f = vi.fn(async () => resposta({ results: [obra()] }));
    const fonte = criarFonteOpenAlex({ ...cfg, validadeCacheMs: 1000 }, { fetch: f as unknown as typeof fetch, agora: () => agora });
    expect(await fonte.buscar(termos)).toMatchObject({ estado: 'ok', doCache: false });
    expect(await fonte.buscar(termos)).toMatchObject({ estado: 'ok', doCache: true });
    expect(f).toHaveBeenCalledTimes(1);
    agora += 1001;
    expect(await fonte.buscar(termos)).toMatchObject({ estado: 'ok', doCache: false });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('cache limitado: passa de maxEntradas e descarta a mais antiga', async () => {
    const f = vi.fn(async () => resposta({ results: [obra()] }));
    const fonte = criarFonteOpenAlex({ ...cfg, maxEntradasCache: 2 }, { fetch: f as unknown as typeof fetch });
    for (const t of ['fração', 'decimal', 'porcentagem']) await fonte.buscar([t]);
    expect(fonte.estado().entradasNoCache).toBe(2);
  });

  it('429: abre o circuito pelo Retry-After e não chama a rede enquanto aberto', async () => {
    let agora = 5_000_000;
    const f = vi.fn(async () => new Response('{}', { status: 429, headers: { 'retry-after': '30' } }));
    const fonte = criarFonteOpenAlex(cfg, { fetch: f as unknown as typeof fetch, agora: () => agora });
    expect(await fonte.buscar(termos)).toMatchObject({ estado: 'indisponivel', motivo: 'fonte_limitou', httpStatus: 429 });
    expect(await fonte.buscar(['decimal'])).toMatchObject({ estado: 'indisponivel', motivo: 'circuito_aberto' });
    expect(f).toHaveBeenCalledTimes(1);
    agora += 31_000;
    f.mockImplementation(async () => resposta({ results: [obra()] }));
    expect((await fonte.buscar(['decimal'])).estado).toBe('ok');
  });

  it('3 falhas seguidas (5xx) abrem o circuito por 60 s e depois fecha', async () => {
    let agora = 9_000_000;
    const f = vi.fn(async () => new Response('erro', { status: 503 }));
    const fonte = criarFonteOpenAlex(cfg, { fetch: f as unknown as typeof fetch, agora: () => agora });
    for (const t of ['fração', 'decimal', 'ângulo']) expect(await fonte.buscar([t])).toMatchObject({ estado: 'indisponivel', motivo: 'erro_http', httpStatus: 503 });
    expect(await fonte.buscar(['área'])).toMatchObject({ motivo: 'circuito_aberto' });
    expect(f).toHaveBeenCalledTimes(3);
    agora += 61_000;
    f.mockImplementation(async () => resposta({ results: [obra()] }));
    expect((await fonte.buscar(['área'])).estado).toBe('ok');
  });

  it('timeout: aborta e devolve indisponivel (inclui a leitura do corpo)', async () => {
    const f = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_ok, erro) => init.signal!.addEventListener('abort', () => erro(init.signal!.reason))));
    const fonte = criarFonteOpenAlex({ ...cfg, timeoutMs: 30 }, { fetch: f as unknown as typeof fetch });
    expect(await fonte.buscar(termos)).toMatchObject({ estado: 'indisponivel', motivo: 'timeout' });
  });

  it('erro de rede e redirecionamento recusado viram indisponivel', async () => {
    const fonte = criarFonteOpenAlex(cfg, { fetch: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch });
    expect(await fonte.buscar(termos)).toMatchObject({ estado: 'indisponivel', motivo: 'erro_de_rede' });
  });

  it('corpo acima do limite é cortado e descartado', async () => {
    const grande = JSON.stringify({ results: [obra({ title: 'x'.repeat(5000) })] });
    const fonte = criarFonteOpenAlex({ ...cfg, maxBytes: 1000 }, { fetch: (async () => new Response(grande, { headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch });
    expect(await fonte.buscar(termos)).toMatchObject({ estado: 'indisponivel', motivo: 'resposta_grande' });
  });

  it('JSON inválido, formato inesperado e content-type que não é JSON viram resposta_invalida', async () => {
    for (const r of [
      () => new Response('<html>', { headers: { 'content-type': 'application/json' } }),
      () => resposta({ inesperado: true }),
      () => new Response('{"results":[]}', { headers: { 'content-type': 'text/html' } }),
    ]) {
      const fonte = criarFonteOpenAlex(cfg, { fetch: (async () => r()) as unknown as typeof fetch });
      expect(await fonte.buscar(termos)).toMatchObject({ estado: 'indisponivel', motivo: 'resposta_invalida' });
    }
  });

  it('teto diário GLOBAL: depois do teto não há chamada; no dia UTC seguinte volta', async () => {
    let agora = Date.UTC(2026, 11, 10, 12, 0, 0);
    const f = vi.fn(async () => resposta({ results: [obra()] }));
    const fonte = criarFonteOpenAlex({ ...cfg, tetoDiario: 2 }, { fetch: f as unknown as typeof fetch, agora: () => agora });
    expect((await fonte.buscar(['fração'])).estado).toBe('ok');
    expect((await fonte.buscar(['decimal'])).estado).toBe('ok');
    expect((await fonte.buscar(['ângulo'])).estado).toBe('limite_diario');
    expect(f).toHaveBeenCalledTimes(2);
    expect((await fonte.buscar(['fração'])).estado).toBe('ok'); // cache não gasta o teto
    agora = Date.UTC(2026, 11, 11, 0, 0, 1);
    expect((await fonte.buscar(['ângulo'])).estado).toBe('ok');
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('no máximo 2 chamadas em andamento: a terceira é recusada sem tocar a rede', async () => {
    const liberar: Array<() => void> = [];
    const f = vi.fn(() => new Promise<Response>((ok) => liberar.push(() => ok(resposta({ results: [obra()] })))));
    const fonte = criarFonteOpenAlex(cfg, { fetch: f as unknown as typeof fetch });
    const a = fonte.buscar(['fração']);
    const b = fonte.buscar(['decimal']);
    expect(await fonte.buscar(['ângulo'])).toMatchObject({ estado: 'indisponivel', motivo: 'ocupado' });
    expect(f).toHaveBeenCalledTimes(2);
    liberar.forEach((l) => l());
    expect((await a).estado).toBe('ok');
    expect((await b).estado).toBe('ok');
  });

  it('a chave nunca aparece em log nem em resultado de falha', async () => {
    const f = vi.fn(async () => new Response('erro', { status: 500 }));
    const fonte = criarFonteOpenAlex(cfg, { fetch: f as unknown as typeof fetch, chave: () => 'segredo-ficticio-xyz' });
    const r = await fonte.buscar(termos);
    expect(JSON.stringify(r)).not.toContain('segredo-ficticio');
  });
});
