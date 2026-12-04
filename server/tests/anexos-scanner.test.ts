import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ErroDeScannerIndisponivel, MARCADOR_DE_DEMONSTRACAO, ScannerDemonstracao } from '../src/shared/anexos/scanner.js';
import { criarScanner, lerConfiguracaoDoWorker } from '../src/worker/config.js';
import { ScannerControlavel } from './scanner.controlavel.js';

async function* de(...partes: (string | Buffer)[]): AsyncGenerator<Uint8Array> {
  for (const p of partes) yield typeof p === 'string' ? Buffer.from(p) : p;
}

describe('ScannerDemonstracao (não é antivírus: só reconhece o marcador de texto)', () => {
  const s = new ScannerDemonstracao();
  it('o marcador é o combinado', () => expect(MARCADOR_DE_DEMONSTRACAO).toBe('OMNIA-TESTE-INFECTADO'));
  it('conteúdo com o marcador é infectado, em qualquer posição', async () => {
    expect((await s.verificarArquivo(de(MARCADOR_DE_DEMONSTRACAO))).veredito).toBe('infectado');
    expect((await s.verificarArquivo(de('texto antes ' + MARCADOR_DE_DEMONSTRACAO + ' depois'))).veredito).toBe('infectado');
    expect((await s.verificarArquivo(de(Buffer.concat([Buffer.alloc(5000, 1), Buffer.from(MARCADOR_DE_DEMONSTRACAO)])))).veredito).toBe('infectado');
  });
  it('encontra o marcador partido entre pedaços do fluxo, byte a byte inclusive', async () => {
    const m = MARCADOR_DE_DEMONSTRACAO;
    for (let corte = 1; corte < m.length; corte++) expect((await s.verificarArquivo(de('xx' + m.slice(0, corte), m.slice(corte) + 'yy'))).veredito).toBe('infectado');
    expect((await s.verificarArquivo(de(...[...m].map((c) => c)))).veredito).toBe('infectado');
  });
  it('conteúdo sem o marcador é limpo, inclusive marcador incompleto ou em outra caixa', async () => {
    expect((await s.verificarArquivo(de('texto comum'))).veredito).toBe('limpo');
    expect((await s.verificarArquivo(de(''))).veredito).toBe('limpo');
    expect((await s.verificarArquivo(de('OMNIA-TESTE-INFECTAD'))).veredito).toBe('limpo');
    expect((await s.verificarArquivo(de(MARCADOR_DE_DEMONSTRACAO.toLowerCase()))).veredito).toBe('limpo');
  });
  it('a saúde é sempre ok e o cancelamento interrompe a leitura', async () => {
    expect(await s.verificarSaude()).toBe(true);
    const c = new AbortController();
    c.abort(new Error('tempo'));
    await expect(s.verificarArquivo(de('abc'), { sinal: c.signal })).rejects.toThrow('tempo');
  });
  it('nenhum arquivo EICAR é escrito pelo repositório: a assinatura EICAR não aparece nos testes nem no código do servidor', () => {
    // A assinatura é montada em partes para este teste não conter a própria sequência completa.
    const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$' + 'EICAR' + '-STANDARD-ANTIVIRUS-TEST-FILE!';
    const raiz = path.resolve(__dirname, '..');
    const achados: string[] = [];
    const varrer = (dir: string) => {
      for (const nome of readdirSync(dir)) {
        if (nome === 'node_modules' || nome === 'dist') continue;
        const p = path.join(dir, nome);
        if (statSync(p).isDirectory()) varrer(p);
        else if (/\.(ts|json|md|txt)$/.test(nome) && readFileSync(p, 'utf8').includes(eicar)) achados.push(p);
      }
    };
    varrer(path.join(raiz, 'src'));
    varrer(path.join(raiz, 'tests'));
    expect(achados).toEqual([]);
  });
});

describe('ScannerControlavel (de teste)', () => {
  it('responde limpo, infectado e indisponível, e conta as chamadas', async () => {
    const s = new ScannerControlavel();
    expect((await s.verificarArquivo(de('a'))).veredito).toBe('limpo');
    s.modo = 'infectado';
    expect((await s.verificarArquivo(de('a'))).veredito).toBe('infectado');
    s.modo = 'indisponivel';
    await expect(s.verificarArquivo(de('a'))).rejects.toBeInstanceOf(ErroDeScannerIndisponivel);
    s.saudavel = false;
    expect(await s.verificarSaude()).toBe(false);
    expect(s.verificacoes).toBe(3);
  });
  it('lento: espera até liberar, até o tempo ou até cancelar', async () => {
    const s = new ScannerControlavel();
    s.modo = 'lento';
    const espera = new Promise<void>((ok) => (s.aoComecarEspera = ok));
    const p = s.verificarArquivo(de('a'));
    await espera;
    s.liberar();
    expect((await p).veredito).toBe('limpo');
    s.esperaMs = 20;
    expect((await s.verificarArquivo(de('a'))).veredito).toBe('limpo');
    s.esperaMs = undefined;
    const c = new AbortController();
    const espera2 = new Promise<void>((ok) => (s.aoComecarEspera = ok));
    const q = s.verificarArquivo(de('a'), { sinal: c.signal });
    await espera2;
    c.abort(new Error('cancelado'));
    await expect(q).rejects.toThrow('cancelado');
  });
});

describe('configuração do worker e escolha do scanner', () => {
  it('sem ANEXOS_SCANNER o worker não inicia (falha fechada)', () => {
    expect(() => lerConfiguracaoDoWorker({})).toThrow(/ANEXOS_SCANNER/);
    expect(() => lerConfiguracaoDoWorker({ ANEXOS_SCANNER: '' })).toThrow(/ANEXOS_SCANNER/);
    expect(() => lerConfiguracaoDoWorker({ ANEXOS_SCANNER: 'clamav' })).toThrow();
  });
  it('padrões e limites', () => {
    expect(lerConfiguracaoDoWorker({ ANEXOS_SCANNER: 'demonstracao' })).toEqual({
      scanner: 'demonstracao', intervaloMs: 5000, timeoutDoScannerMs: 60000, recuoBaseMs: 5000, recuoMaxMs: 300000,
    });
    expect(() => lerConfiguracaoDoWorker({ ANEXOS_SCANNER: 'demonstracao', ANEXOS_SCANNER_TIMEOUT_MS: '10' })).toThrow();
    expect(() => lerConfiguracaoDoWorker({ ANEXOS_SCANNER: 'demonstracao', ANEXOS_WORKER_RECUO_BASE_MS: '9000', ANEXOS_WORKER_RECUO_MAX_MS: '8000' })).toThrow();
  });
  it('a cada criação registra, em aviso, que é substituto de demonstração', () => {
    const warn = vi.fn();
    const s = criarScanner('demonstracao', { warn });
    expect(s).toBeInstanceOf(ScannerDemonstracao);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![1])).toMatch(/DEMONSTRAÇÃO.*não é antivírus/);
    criarScanner('demonstracao', { warn });
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
