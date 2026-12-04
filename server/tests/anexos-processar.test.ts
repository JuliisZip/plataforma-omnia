import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, describe, expect, it } from 'vitest';
import { ArmazenamentoEmDisco } from '../src/shared/anexos/armazenamento.js';
import { MARCADOR_DE_DEMONSTRACAO, ScannerDemonstracao } from '../src/shared/anexos/scanner.js';
import { processarObjeto, type ResultadoDoProcessamento } from '../src/worker/processar.js';
import { ScannerControlavel } from './scanner.controlavel.js';

// Processamento fora de transação (item 4), sobre uma raiz de armazenamento efêmera e exclusiva. Não usa banco.
const raizes: string[] = [];
afterAll(async () => {
  for (const r of raizes) await rm(r, { recursive: true, force: true });
});
async function armazenamentoNovo() {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'omnia-proc-'));
  raizes.push(raiz);
  return { raiz, arm: await ArmazenamentoEmDisco.criar(raiz) };
}
const LIMITES = { ladoMaxPx: 8192, pixelsMax: 40_000_000 };
const u32 = (n: number) => Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const png = (w: number, h: number) =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), u32(13), Buffer.from('IHDR'), u32(w), u32(h), Buffer.from([8, 6, 0, 0, 0]), u32(0), Buffer.from('IEND')]);
const pdf = () => Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const nomes = async (raiz: string, sub: string) => readdir(path.join(raiz, sub));

async function preparar(conteudo: Buffer, mime = 'text/plain') {
  const ctx = await armazenamentoNovo();
  const id = randomUUID();
  await ctx.arm.gravarTemporario(id, Readable.from([conteudo]), { limiteBytes: 10_000_000 });
  return { ...ctx, objeto: { id, mime, bytes: conteudo.length, sha256Hex: sha(conteudo) } };
}
const deps = (arm: ArmazenamentoEmDisco, scanner = new ScannerDemonstracao() as ScannerControlavel | ScannerDemonstracao, timeoutDoScannerMs = 60_000) => ({
  armazenamento: arm,
  scanner,
  limitesDeImagem: LIMITES,
  timeoutDoScannerMs,
});

describe('arquivos bons são liberáveis e promovidos', () => {
  it.each([
    ['TXT', Buffer.from('Texto de teste, com acentuação: ação.\n'), 'text/plain'],
    ['PDF', pdf(), 'application/pdf'],
    ['PNG', png(640, 480), 'image/png'],
  ])('%s', async (_n, conteudo, mime) => {
    const { raiz, arm, objeto } = await preparar(conteudo, mime);
    expect(await processarObjeto(deps(arm), objeto)).toEqual({ tipo: 'liberavel' });
    expect(await nomes(raiz, 'temporarios')).toEqual([]);
    expect(await nomes(raiz, 'finais')).toEqual([objeto.id]);
    await arm.conferirHash(objeto.id, 'finais', objeto.sha256Hex, objeto.bytes);
  });

  it('a promoção é idempotente: depois de uma queda entre promover e concluir, o reprocessamento segue do arquivo final', async () => {
    const { raiz, arm, objeto } = await preparar(Buffer.from('conteúdo fictício'));
    expect(await processarObjeto(deps(arm), objeto)).toEqual({ tipo: 'liberavel' });
    expect(await processarObjeto(deps(arm), objeto)).toEqual({ tipo: 'liberavel' }); // temporário já não existe
    expect(await nomes(raiz, 'finais')).toEqual([objeto.id]);
  });
});

describe('veredito do scanner', () => {
  it('infectado: bloquear por malware, sem promover', async () => {
    const { raiz, arm, objeto } = await preparar(Buffer.from('texto ' + MARCADOR_DE_DEMONSTRACAO + ' fim'));
    expect(await processarObjeto(deps(arm), objeto)).toEqual({ tipo: 'bloquear', motivo: 'malware' });
    expect(await nomes(raiz, 'finais')).toEqual([]);
    expect(await nomes(raiz, 'temporarios')).toEqual([objeto.id]); // o isolamento é efeito posterior ao commit
  });

  it('indisponível: não promove, não decide e não consome nada', async () => {
    const { raiz, arm, objeto } = await preparar(Buffer.from('texto'));
    const s = new ScannerControlavel();
    s.modo = 'indisponivel';
    expect(await processarObjeto(deps(arm, s), objeto)).toEqual({ tipo: 'scanner_indisponivel' });
    expect(await nomes(raiz, 'finais')).toEqual([]);
    expect(await nomes(raiz, 'temporarios')).toEqual([objeto.id]);
  });

  it('lento além do limite: tempo esgotado conta como erro do arquivo e o scanner é cancelado', async () => {
    const { arm, objeto } = await preparar(Buffer.from('texto'));
    const s = new ScannerControlavel();
    s.modo = 'lento';
    const t0 = Date.now();
    expect(await processarObjeto(deps(arm, s, 150), objeto)).toEqual({ tipo: 'erro_do_arquivo', codigo: 'SCANNER_TEMPO_ESGOTADO' });
    expect(Date.now() - t0).toBeLessThan(5000);
    s.liberar();
  });

  it('o scanner limpo e rápido passa dentro do limite', async () => {
    const { arm, objeto } = await preparar(Buffer.from('texto'));
    const s = new ScannerControlavel();
    s.modo = 'lento';
    s.esperaMs = 20;
    expect(await processarObjeto(deps(arm, s, 5000), objeto)).toEqual({ tipo: 'liberavel' });
  });
});

describe('formato inválido: bloquear por formato_invalido', () => {
  const casos: [string, Buffer, string][] = [
    ['HTML em .txt', Buffer.from('<!DOCTYPE html><html><body><script>1</script></body></html>'), 'text/plain'],
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), 'text/plain'],
    ['script com #!', Buffer.from('#!/bin/sh\necho oi\n'), 'text/plain'],
    ['executável MZ', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 1)]), 'application/pdf'],
    ['compactado ZIP', Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100, 2)]), 'text/plain'],
    ['binário com NUL como texto', Buffer.from([0x61, 0x00, 0x62, 0x63]), 'text/plain'],
    ['PNG declarado como TXT (tipo declarado diferente do detectado)', png(10, 10), 'text/plain'],
    ['TXT declarado como PDF', Buffer.from('apenas texto'), 'application/pdf'],
    ['PNG acima do limite de dimensões', png(8193, 10), 'image/png'],
    ['PNG com milhões de pixels demais', png(8000, 8000), 'image/png'],
  ];
  it.each(casos)('%s', async (_n, conteudo, mime) => {
    const { raiz, arm, objeto } = await preparar(conteudo, mime);
    expect(await processarObjeto(deps(arm), objeto)).toEqual({ tipo: 'bloquear', motivo: 'formato_invalido' });
    expect(await nomes(raiz, 'finais')).toEqual([]);
  });
});

describe('integridade e arquivo ausente', () => {
  it('tamanho divergente do banco: bloquear por inspecao_falhou', async () => {
    const { arm, objeto } = await preparar(Buffer.from('conteúdo fictício'));
    expect(await processarObjeto(deps(arm), { ...objeto, bytes: objeto.bytes + 1 })).toEqual({ tipo: 'bloquear', motivo: 'inspecao_falhou' });
    expect(await processarObjeto(deps(arm), { ...objeto, bytes: objeto.bytes - 1 })).toEqual({ tipo: 'bloquear', motivo: 'inspecao_falhou' });
  });

  it('hash divergente do banco: bloquear por inspecao_falhou', async () => {
    const { arm, objeto } = await preparar(Buffer.from('conteúdo fictício'));
    expect(await processarObjeto(deps(arm), { ...objeto, sha256Hex: sha(Buffer.from('outro')) })).toEqual({ tipo: 'bloquear', motivo: 'inspecao_falhou' });
  });

  it('arquivo adulterado no disco com o mesmo tamanho: bloquear por inspecao_falhou', async () => {
    const { raiz, arm, objeto } = await preparar(Buffer.from('conteúdo fictício'));
    const adulterado = Buffer.alloc(objeto.bytes, 0x41);
    await writeFile(path.join(raiz, 'temporarios', objeto.id), adulterado);
    expect(await processarObjeto(deps(arm), objeto)).toEqual({ tipo: 'bloquear', motivo: 'inspecao_falhou' });
  });

  it('sem arquivo nenhum: erro do arquivo (conta tentativa), sem bloquear', async () => {
    const { arm, objeto } = await preparar(Buffer.from('texto'));
    await arm.remover(objeto.id);
    expect(await processarObjeto(deps(arm), objeto)).toEqual({ tipo: 'erro_do_arquivo', codigo: 'AUSENTE' });
  });

  it('chave inválida: erro do arquivo, sem tocar fora da raiz', async () => {
    const { arm, objeto } = await preparar(Buffer.from('texto'));
    const r = await processarObjeto(deps(arm), { ...objeto, id: '../fora' });
    expect(r).toEqual({ tipo: 'erro_do_arquivo', codigo: 'CHAVE_INVALIDA' });
  });

  it('nenhum resultado traz caminho da raiz, nome ou conteúdo', async () => {
    const segredo = 'CONTEUDO-SECRETO-FICTICIO';
    const { raiz, arm, objeto } = await preparar(Buffer.from(segredo + ' ' + MARCADOR_DE_DEMONSTRACAO));
    const rs: ResultadoDoProcessamento[] = [
      await processarObjeto(deps(arm), objeto),
      await processarObjeto(deps(arm), { ...objeto, id: randomUUID() }),
    ];
    const texto = JSON.stringify(rs);
    expect(texto).not.toContain(raiz);
    expect(texto).not.toContain(segredo);
  });
});
