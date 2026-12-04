import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readdir, readFile, rm, symlink, writeFile, rename, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErroDeArmazenamento, ErroDeLimite } from '../src/shared/anexos/erros.js';
import { ArmazenamentoEmDisco, exigirArquivoRegular, exigirChave } from '../src/shared/anexos/armazenamento.js';
import { PADROES_ANEXOS } from '../src/shared/anexos-config.js';

// Raiz efêmera e exclusiva desta execução, fora do repositório, removida ao final.
let base: string;
let n = 0;
beforeAll(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'omnia-anexos-armazenamento-'));
});
afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

const novaRaiz = () => path.join(base, `raiz-${++n}`);
const novoArmazenamento = () => ArmazenamentoEmDisco.criar(novaRaiz());
async function* de(b: Buffer, pedaco = 4096): AsyncGenerator<Uint8Array> {
  for (let i = 0; i < b.length; i += pedaco) yield b.subarray(i, i + pedaco);
}
// Fluxo de N bytes sem materializar tudo em memória.
async function* bytes(total: number, pedaco = 1_000_000, registro?: { produzidos: number }): AsyncGenerator<Uint8Array> {
  let restante = total;
  while (restante > 0) {
    const t = Math.min(pedaco, restante);
    restante -= t;
    if (registro) registro.produzidos += t;
    yield Buffer.alloc(t, 0x61);
  }
}
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const codigo = (p: Promise<unknown>) => p.then(() => 'OK', (e) => (e instanceof ErroDeArmazenamento ? e.codigo : (e as Error).constructor.name));
const arquivos = async (raiz: string, sub: string) => (await readdir(path.join(raiz, sub))).sort();
const raizDe = (a: ArmazenamentoEmDisco) => (a as unknown as { raiz: string }).raiz;
const LIMITE = PADROES_ANEXOS.bytesMaxPorArquivo;

describe('criação e estrutura', () => {
  it('cria as quatro subpastas separadas dentro da raiz', async () => {
    const a = await novoArmazenamento();
    expect(await readdir(raizDe(a))).toEqual(['estado', 'finais', 'isolados', 'temporarios']);
  });
  it('recusa raiz relativa, dentro do repositório e a raiz do sistema', async () => {
    await expect(ArmazenamentoEmDisco.criar('relativa/pasta')).rejects.toThrow(/absoluto/);
    await expect(ArmazenamentoEmDisco.criar(path.resolve('anexos-no-repositorio'))).rejects.toThrow(/repositório/);
    await expect(ArmazenamentoEmDisco.criar(path.parse(base).root)).rejects.toThrow();
  });
  it('recusa subpasta substituída por link simbólico (junção no Windows) na criação e depois dela', async () => {
    const raiz = novaRaiz();
    const a = await ArmazenamentoEmDisco.criar(raiz);
    const alvo = path.join(base, 'alvo-externo');
    await mkdir(alvo, { recursive: true });
    await rm(path.join(raiz, 'temporarios'), { recursive: true });
    await symlink(alvo, path.join(raiz, 'temporarios'), 'junction');
    // com a pasta trocada, nenhuma operação segue o link: a gravação é recusada e nada aparece fora da raiz
    expect(await codigo(a.gravarTemporario(randomUUID(), de(Buffer.from('x')), { limiteBytes: 10 }))).toBe('LINK_SIMBOLICO');
    expect(await readdir(alvo)).toEqual([]);
    await expect(ArmazenamentoEmDisco.criar(raiz)).rejects.toMatchObject({ codigo: 'LINK_SIMBOLICO' });
  });
});

describe('chaves físicas', () => {
  const ruins = ['', '..', '../x', '..\\x', 'a/b', 'a\\b', '/etc/passwd', 'C:\\x', 'abc', 'CON', 'nul', randomUUID().toUpperCase(), randomUUID() + '.pdf', randomUUID() + '/', ' ' + randomUUID(), randomUUID() + '\0', randomUUID().replace(/-/g, ''), randomUUID().slice(0, 35), 'a'.repeat(300), '00000000-0000-0000-0000-000000000000', randomUUID() + '\n', '..' + path.sep + randomUUID()];
  it.each(ruins)('recusa a chave %j em todas as operações', async (chave) => {
    const a = await novoArmazenamento();
    const operacoes = [
      a.gravarTemporario(chave, de(Buffer.from('x')), { limiteBytes: 10 }),
      a.promover(chave),
      a.ler(chave),
      a.conferirHash(chave, 'finais', sha(Buffer.from('x'))),
      a.remover(chave),
      a.isolar(chave),
    ];
    for (const op of operacoes) expect(await codigo(op)).toBe('CHAVE_INVALIDA');
  });
  it('travessia de caminho: nada é criado fora da raiz', async () => {
    const raiz = novaRaiz();
    const a = await ArmazenamentoEmDisco.criar(raiz);
    for (const chave of ['../escape', '../../escape', '..\\escape', 'x/../../escape']) await codigo(a.gravarTemporario(chave, de(Buffer.from('x')), { limiteBytes: 10 }));
    expect(await readdir(path.dirname(raiz))).not.toContain('escape');
    expect(await arquivos(raiz, 'temporarios')).toEqual([]);
  });
  it('exigirChave aceita UUID canônico em minúsculas', () => {
    expect(() => exigirChave(randomUUID())).not.toThrow();
  });
});

describe('gravação: limites, fluxo e limpeza', () => {
  it('exatamente no limite (10.000.000 bytes): grava, com bytes e SHA-256 corretos', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    const r = await a.gravarTemporario(chave, bytes(LIMITE), { limiteBytes: LIMITE });
    expect(r).toMatchObject({ chave, bytes: LIMITE });
    expect(r.sha256).toBe(createHash('sha256').update(Buffer.alloc(LIMITE, 0x61)).digest('hex'));
    expect((await stat(path.join(raizDe(a), 'temporarios', chave))).size).toBe(LIMITE);
  });

  it('um byte acima do limite: 413, e nenhum temporário sobra', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    await expect(a.gravarTemporario(chave, bytes(LIMITE + 1), { limiteBytes: LIMITE })).rejects.toBeInstanceOf(ErroDeLimite);
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
    // erro de domínio com status e código públicos
    await expect(a.gravarTemporario(randomUUID(), bytes(LIMITE + 1), { limiteBytes: LIMITE })).rejects.toMatchObject({ status: 413, code: 'ARQUIVO_MUITO_GRANDE' });
  });

  it('limites pequenos e fronteiras de pedaço: N passa, N+1 não, com pedaços de vários tamanhos', async () => {
    const a = await novoArmazenamento();
    for (const pedaco of [1, 7, 100, 4096]) {
      const ok = await a.gravarTemporario(randomUUID(), bytes(100, pedaco), { limiteBytes: 100 });
      expect(ok.bytes).toBe(100);
      await expect(a.gravarTemporario(randomUUID(), bytes(101, pedaco), { limiteBytes: 100 })).rejects.toBeInstanceOf(ErroDeLimite);
    }
  });

  it('envio sem Content-Length (fluxo sem fim): aborta logo depois do limite, sem consumir o resto', async () => {
    const a = await novoArmazenamento();
    const registro = { produzidos: 0 };
    async function* semFim(): AsyncGenerator<Uint8Array> {
      for (;;) {
        registro.produzidos += 64 * 1024;
        yield Buffer.alloc(64 * 1024, 1);
        if (registro.produzidos > 100 * 1024 * 1024) throw new Error('fluxo consumido sem parar');
      }
    }
    await expect(a.gravarTemporario(randomUUID(), semFim(), { limiteBytes: 1_000_000 })).rejects.toBeInstanceOf(ErroDeLimite);
    expect(registro.produzidos).toBeLessThanOrEqual(1_000_000 + 64 * 1024);
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
  });

  it('cancelamento no meio do fluxo: rejeita e apaga o temporário', async () => {
    const a = await novoArmazenamento();
    const controle = new AbortController();
    async function* lento(): AsyncGenerator<Uint8Array> {
      yield Buffer.alloc(1000, 1);
      controle.abort(new Error('cancelado pelo cliente'));
      yield Buffer.alloc(1000, 2);
      yield Buffer.alloc(1000, 3);
    }
    await expect(a.gravarTemporario(randomUUID(), lento(), { limiteBytes: 1_000_000, sinal: controle.signal })).rejects.toThrow('cancelado pelo cliente');
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
  });

  it('sinal já cancelado antes de começar: nada é criado', async () => {
    const a = await novoArmazenamento();
    const controle = new AbortController();
    controle.abort(new Error('antes'));
    await expect(a.gravarTemporario(randomUUID(), de(Buffer.from('x')), { limiteBytes: 10, sinal: controle.signal })).rejects.toThrow('antes');
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
  });

  it('erro do fluxo no meio: o erro é repassado e o temporário é apagado', async () => {
    const a = await novoArmazenamento();
    async function* quebra(): AsyncGenerator<Uint8Array> {
      yield Buffer.alloc(500, 1);
      throw new Error('conexão interrompida');
    }
    await expect(a.gravarTemporario(randomUUID(), quebra(), { limiteBytes: 10_000 })).rejects.toThrow('conexão interrompida');
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
  });

  it('o SHA-256 vem do que foi gravado, pedaço a pedaço', async () => {
    const a = await novoArmazenamento();
    const conteudo = Buffer.from('Conteúdo fictício de teste '.repeat(1000));
    const r = await a.gravarTemporario(randomUUID(), de(conteudo, 333), { limiteBytes: 1_000_000 });
    expect(r.sha256).toBe(sha(conteudo));
  });

  it('limite inválido é erro de programação', async () => {
    const a = await novoArmazenamento();
    await expect(a.gravarTemporario(randomUUID(), de(Buffer.from('x')), { limiteBytes: 0 })).rejects.toBeInstanceOf(RangeError);
    await expect(a.gravarTemporario(randomUUID(), de(Buffer.from('x')), { limiteBytes: 1.5 })).rejects.toBeInstanceOf(RangeError);
  });

  it('dois gravadores simultâneos com a mesma chave: um vence, o outro recebe EM_USO e não apaga o arquivo do vencedor', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    const A = Buffer.from('conteúdo do primeiro gravador '.repeat(200));
    const B = Buffer.from('conteúdo do SEGUNDO gravador '.repeat(200));
    async function* devagar(b: Buffer): AsyncGenerator<Uint8Array> {
      for (let i = 0; i < b.length; i += 500) {
        await new Promise((ok) => setTimeout(ok, 20));
        yield b.subarray(i, i + 500);
      }
    }
    const pA = a.gravarTemporario(chave, devagar(A), { limiteBytes: 1_000_000 });
    await new Promise((ok) => setTimeout(ok, 30));
    const pB = a.gravarTemporario(chave, devagar(B), { limiteBytes: 1_000_000 });
    const [rA, rB] = await Promise.allSettled([pA, pB]);
    expect(rA.status).toBe('fulfilled');
    expect(rB.status).toBe('rejected');
    expect((rB as PromiseRejectedResult).reason).toMatchObject({ codigo: 'EM_USO' });
    const gravado = await readFile(path.join(raizDe(a), 'temporarios', chave));
    expect(sha(gravado)).toBe(sha(A));
    expect((rA as PromiseFulfilledResult<{ sha256: string }>).value.sha256).toBe(sha(A));
  });

  it('gravadores simultâneos com chaves diferentes não se afetam', async () => {
    const a = await novoArmazenamento();
    const conteudos = Array.from({ length: 6 }, (_, i) => Buffer.alloc(50_000 + i, i + 1));
    const chaves = conteudos.map(() => randomUUID());
    const r = await Promise.all(chaves.map((c, i) => a.gravarTemporario(c, de(conteudos[i]!, 3000), { limiteBytes: 1_000_000 })));
    r.forEach((x, i) => expect(x.sha256).toBe(sha(conteudos[i]!)));
    expect((await arquivos(raizDe(a), 'temporarios')).length).toBe(6);
  });
});

describe('promoção, leitura, isolamento e remoção', () => {
  const gravar = async (a: ArmazenamentoEmDisco, conteudo = Buffer.from('arquivo fictício')) => {
    const chave = randomUUID();
    const r = await a.gravarTemporario(chave, de(conteudo), { limiteBytes: 1_000_000 });
    return { ...r, conteudo };
  };

  it('promover move o temporário para a área final, de forma atômica', async () => {
    const a = await novoArmazenamento();
    const g = await gravar(a);
    await a.promover(g.chave);
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
    expect(await arquivos(raizDe(a), 'finais')).toEqual([g.chave]);
    const lido: Buffer[] = [];
    for await (const p of await a.ler(g.chave)) lido.push(p as Buffer);
    expect(Buffer.concat(lido).equals(g.conteudo)).toBe(true);
  });

  it('promover é idempotente, inclusive depois de um temporário sobrar com a mesma chave', async () => {
    const a = await novoArmazenamento();
    const g = await gravar(a);
    await a.promover(g.chave);
    await a.promover(g.chave); // repetição
    expect(await arquivos(raizDe(a), 'finais')).toEqual([g.chave]);
    await a.gravarTemporario(g.chave, de(Buffer.from('arquivo fictício')), { limiteBytes: 1000 }); // sobra de uma queda
    await a.promover(g.chave);
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
    expect(await arquivos(raizDe(a), 'finais')).toEqual([g.chave]);
  });

  it('promoções simultâneas da mesma chave terminam bem, com um só arquivo final', async () => {
    const a = await novoArmazenamento();
    const g = await gravar(a);
    const r = await Promise.allSettled(Array.from({ length: 6 }, () => a.promover(g.chave)));
    expect(r.every((x) => x.status === 'fulfilled')).toBe(true);
    expect(await arquivos(raizDe(a), 'finais')).toEqual([g.chave]);
  });

  it('promover sem temporário nem final: AUSENTE', async () => {
    const a = await novoArmazenamento();
    expect(await codigo(a.promover(randomUUID()))).toBe('AUSENTE');
  });

  it('remover é idempotente e limpa todas as áreas', async () => {
    const a = await novoArmazenamento();
    const g = await gravar(a);
    await a.remover(g.chave); // remove o temporário
    await a.remover(g.chave); // repetição
    await a.remover(randomUUID()); // inexistente
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
    const h = await gravar(a);
    await a.promover(h.chave);
    await a.isolar(h.chave);
    await a.remover(h.chave);
    await a.remover(h.chave);
    for (const sub of ['temporarios', 'finais', 'isolados']) expect(await arquivos(raizDe(a), sub)).toEqual([]);
  });

  it('isolar move o final para a área isolada, é idempotente e a leitura final deixa de existir', async () => {
    const a = await novoArmazenamento();
    const g = await gravar(a);
    await a.promover(g.chave);
    await a.isolar(g.chave);
    await a.isolar(g.chave);
    expect(await arquivos(raizDe(a), 'finais')).toEqual([]);
    expect(await arquivos(raizDe(a), 'isolados')).toEqual([g.chave]);
    expect(await codigo(a.ler(g.chave))).toBe('AUSENTE');
    expect(await codigo(a.ler(g.chave, 'isolados'))).toBe('OK');
    expect(await codigo(a.isolar(randomUUID()))).toBe('AUSENTE');
  });

  it('isolar também aceita um arquivo ainda não promovido (bloqueado antes da promoção) e descarta sobras', async () => {
    const a = await novoArmazenamento();
    const g = await gravar(a);
    await a.isolar(g.chave); // veio direto de temporários
    await a.isolar(g.chave); // repetição
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
    expect(await arquivos(raizDe(a), 'isolados')).toEqual([g.chave]);
    await a.conferirHash(g.chave, 'isolados', g.sha256, g.bytes);
    // sobra de uma queda: um temporário com a mesma chave depois do isolamento é descartado na repetição
    await a.gravarTemporario(g.chave, de(Buffer.from('arquivo fictício')), { limiteBytes: 1000 });
    await a.isolar(g.chave);
    expect(await arquivos(raizDe(a), 'temporarios')).toEqual([]);
    expect(await arquivos(raizDe(a), 'finais')).toEqual([]);
  });

  it('isolações simultâneas da mesma chave terminam bem, com um só arquivo isolado', async () => {
    const a = await novoArmazenamento();
    const g = await gravar(a);
    await a.promover(g.chave);
    const r = await Promise.allSettled(Array.from({ length: 6 }, () => a.isolar(g.chave)));
    expect(r.every((x) => x.status === 'fulfilled')).toBe(true);
    expect(await arquivos(raizDe(a), 'isolados')).toEqual([g.chave]);
  });
  it('ler arquivo inexistente: AUSENTE', async () => {
    const a = await novoArmazenamento();
    expect(await codigo(a.ler(randomUUID()))).toBe('AUSENTE');
  });
});

describe('integridade: releitura com conferência de hash', () => {
  it('hash e tamanho corretos passam', async () => {
    const a = await novoArmazenamento();
    const conteudo = Buffer.from('integridade fictícia '.repeat(500));
    const chave = randomUUID();
    const g = await a.gravarTemporario(chave, de(conteudo), { limiteBytes: 100_000 });
    await a.promover(chave);
    await expect(a.conferirHash(chave, 'finais', g.sha256, g.bytes)).resolves.toBeUndefined();
    await expect(a.conferirHash(chave, 'finais', g.sha256.toUpperCase())).resolves.toBeUndefined();
  });

  it('hash divergente na releitura (arquivo alterado depois da gravação): INTEGRIDADE', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    const g = await a.gravarTemporario(chave, de(Buffer.from('original')), { limiteBytes: 1000 });
    await a.promover(chave);
    await writeFile(path.join(raizDe(a), 'finais', chave), 'adulterado');
    expect(await codigo(a.conferirHash(chave, 'finais', g.sha256))).toBe('INTEGRIDADE');
    expect(await codigo(a.conferirHash(chave, 'finais', sha(Buffer.from('outro conteúdo'))))).toBe('INTEGRIDADE');
  });

  it('um byte trocado ou tamanho diferente também é detectado', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    const original = Buffer.alloc(10_000, 5);
    const g = await a.gravarTemporario(chave, de(original), { limiteBytes: 100_000 });
    await a.promover(chave);
    const trocado = Buffer.from(original);
    trocado[9_999] = 6;
    await writeFile(path.join(raizDe(a), 'finais', chave), trocado);
    expect(await codigo(a.conferirHash(chave, 'finais', g.sha256))).toBe('INTEGRIDADE');
    await writeFile(path.join(raizDe(a), 'finais', chave), original);
    expect(await codigo(a.conferirHash(chave, 'finais', g.sha256, g.bytes))).toBe('OK');
    expect(await codigo(a.conferirHash(chave, 'finais', g.sha256, g.bytes + 1))).toBe('INTEGRIDADE');
  });

  it('SHA-256 esperado malformado é recusado', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    await a.gravarTemporario(chave, de(Buffer.from('x')), { limiteBytes: 10 });
    for (const ruim of ['', 'abc', 'z'.repeat(64), 'a'.repeat(63)]) expect(await codigo(a.conferirHash(chave, 'temporarios', ruim))).toBe('INTEGRIDADE');
  });
});

describe('links simbólicos e arquivos que não são regulares', () => {
  it('a lógica recusa link simbólico e item que não é arquivo (sem precisar criar links no sistema)', () => {
    const falso = (link: boolean, arquivo: boolean) => ({ isSymbolicLink: () => link, isFile: () => arquivo });
    expect(() => exigirArquivoRegular(falso(true, false))).toThrow(expect.objectContaining({ codigo: 'LINK_SIMBOLICO' }));
    expect(() => exigirArquivoRegular(falso(true, true))).toThrow(expect.objectContaining({ codigo: 'LINK_SIMBOLICO' }));
    expect(() => exigirArquivoRegular(falso(false, false))).toThrow(expect.objectContaining({ codigo: 'NAO_REGULAR' }));
    expect(() => exigirArquivoRegular(falso(false, true))).not.toThrow();
  });

  it('um diretório no lugar do arquivo é recusado (NAO_REGULAR)', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    await mkdir(path.join(raizDe(a), 'finais', chave));
    expect(await codigo(a.ler(chave))).toBe('NAO_REGULAR');
    expect(await codigo(a.remover(chave))).toBe('NAO_REGULAR');
  });

  it('link simbólico de arquivo no lugar do final: recusado e o alvo não é lido nem apagado (se o sistema permitir criá-lo)', async (ctx) => {
    const a = await novoArmazenamento();
    const externo = path.join(base, `segredo-${n}.txt`);
    await writeFile(externo, 'conteúdo fora do armazenamento');
    const chave = randomUUID();
    try {
      await symlink(externo, path.join(raizDe(a), 'finais', chave), 'file');
    } catch (e) {
      if (['EPERM', 'EACCES', 'ENOTSUP'].includes((e as NodeJS.ErrnoException).code ?? '')) return ctx.skip(); // sem permissão no Windows: coberto pela lógica acima
      throw e;
    }
    expect(await codigo(a.ler(chave))).toBe('LINK_SIMBOLICO');
    expect(await codigo(a.remover(chave))).toBe('LINK_SIMBOLICO');
    expect(await codigo(a.promover(chave))).toBe('LINK_SIMBOLICO');
    expect(await readFile(externo, 'utf8')).toBe('conteúdo fora do armazenamento');
    // a gravação temporária com "wx" não segue link plantado no lugar do temporário
    const chave2 = randomUUID();
    await symlink(externo, path.join(raizDe(a), 'temporarios', chave2), 'file');
    expect(await codigo(a.gravarTemporario(chave2, de(Buffer.from('invasor')), { limiteBytes: 100 }))).toBe('EM_USO');
    expect(await readFile(externo, 'utf8')).toBe('conteúdo fora do armazenamento');
  });
});

describe('arquivos de estado (escrita atômica)', () => {
  it('grava, relê e substitui sem deixar temporários', async () => {
    const a = await novoArmazenamento();
    expect(await a.lerEstado('scanner-saudavel')).toBeUndefined();
    await a.gravarEstado('scanner-saudavel', '2026-12-05T10:00:00.000Z');
    expect(await a.lerEstado('scanner-saudavel')).toBe('2026-12-05T10:00:00.000Z');
    await a.gravarEstado('scanner-saudavel', '2026-12-05T10:01:00.000Z');
    expect(await a.lerEstado('scanner-saudavel')).toBe('2026-12-05T10:01:00.000Z');
    expect(await arquivos(raizDe(a), 'estado')).toEqual(['scanner-saudavel']);
  });
  it('recusa nomes fora do padrão (sem separadores nem travessia)', async () => {
    const a = await novoArmazenamento();
    for (const nome of ['', '../x', 'a/b', 'a\\b', 'Maiuscula', 'x.tmp', '1abc', 'a'.repeat(65), 'a b']) {
      expect(await codigo(a.gravarEstado(nome, 'x'))).toBe('ESTADO_INVALIDO');
      expect(await codigo(a.lerEstado(nome))).toBe('ESTADO_INVALIDO');
    }
  });
  it('escritas simultâneas terminam com um conteúdo inteiro, nunca misturado', async () => {
    const a = await novoArmazenamento();
    const textos = Array.from({ length: 8 }, (_, i) => String(i).repeat(2000));
    await Promise.all(textos.map((t) => a.gravarEstado('contador', t)));
    expect(textos).toContain(await a.lerEstado('contador'));
    expect(await arquivos(raizDe(a), 'estado')).toEqual(['contador']);
  });
});

describe('o armazenamento nunca usa o nome do arquivo no caminho', () => {
  it('a chave é só o UUID: o que está no disco não depende de nome de exibição', async () => {
    const a = await novoArmazenamento();
    const chave = randomUUID();
    await a.gravarTemporario(chave, de(Buffer.from('x')), { limiteBytes: 10 });
    await a.promover(chave);
    const todos = [...(await arquivos(raizDe(a), 'finais')), ...(await arquivos(raizDe(a), 'temporarios'))];
    expect(todos).toEqual([chave]);
    // uma renomeação externa para um nome "estranho" não é encontrada pelas operações (a chave é a única forma de acesso)
    await rename(path.join(raizDe(a), 'finais', chave), path.join(raizDe(a), 'finais', 'relatorio.pdf'));
    expect(await codigo(a.ler(chave))).toBe('AUSENTE');
  });
});
