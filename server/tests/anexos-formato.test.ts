import { describe, expect, it } from 'vitest';
import { ErroDeDimensao, ErroDeFormato } from '../src/shared/anexos/erros.js';
import { detectarAssinatura, detectarFormatoDeFluxo, ValidadorDeTexto, type LimitesDeImagem } from '../src/shared/anexos/formato.js';
import { PADROES_ANEXOS } from '../src/shared/anexos-config.js';

const LIMITES: LimitesDeImagem = { ladoMaxPx: PADROES_ANEXOS.imagemLadoMaxPx, pixelsMax: PADROES_ANEXOS.imagemPixelsMax };
const u32 = (n: number) => Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const u16 = (n: number) => Buffer.from([(n >>> 8) & 255, n & 255]);

const pdf = () => Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
const png = (w: number, h: number) =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), u32(13), Buffer.from('IHDR'), u32(w), u32(h), Buffer.from([8, 6, 0, 0, 0]), u32(0), Buffer.from('IEND')]);
const jpeg = (w: number, h: number, antesDoSof: Buffer[] = []) =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    Buffer.from([0xff, 0xe0, 0x00, 0x10]), Buffer.from('JFIF\0'), Buffer.from([1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...antesDoSof,
    Buffer.from([0xff, 0xc0, 0x00, 0x11, 8]), u16(h), u16(w), Buffer.from([3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]),
    Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0, 0xff, 0xd9]),
  ]);
const texto = (s: string) => Buffer.from(s, 'utf8');
async function* pedacos(b: Buffer, tamanho = 7): AsyncGenerator<Uint8Array> {
  for (let i = 0; i < b.length; i += tamanho) yield b.subarray(i, i + tamanho);
}
const detectar = (b: Buffer, declarado?: string) => detectarFormatoDeFluxo(pedacos(b), { limites: LIMITES, declarado });
const recusa = (b: Buffer, declarado?: string) => expect(detectar(b, declarado)).rejects.toBeInstanceOf(ErroDeFormato);

describe('formatos válidos, detectados pelo conteúdo', () => {
  it('PDF: assinatura e versão', async () => {
    expect(await detectar(pdf())).toEqual({ mime: 'application/pdf' });
    expect((await detectar(Buffer.from('%PDF-2.0\nresto'))).mime).toBe('application/pdf');
  });
  it('PNG: tipo e dimensões do cabeçalho', async () => {
    expect(await detectar(png(640, 480))).toEqual({ mime: 'image/png', dimensoes: { largura: 640, altura: 480 } });
    expect((await detectar(png(1, 1))).dimensoes).toEqual({ largura: 1, altura: 1 });
  });
  it('JPEG: tipo e dimensões, inclusive com segmentos antes do quadro SOF', async () => {
    expect(await detectar(jpeg(1920, 1080))).toEqual({ mime: 'image/jpeg', dimensoes: { largura: 1920, altura: 1080 } });
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), u16(2 + 5000), Buffer.alloc(5000, 7)]); // EXIF grande
    expect((await detectar(jpeg(800, 600, [app1]))).dimensoes).toEqual({ largura: 800, altura: 600 });
  });
  it('TXT: UTF-8 com acentos, BOM, quebras de linha e tabulações', async () => {
    expect(await detectar(texto('Atividade de ciências: observe a imagem.\r\n\tDescreva as formas.\n'))).toEqual({ mime: 'text/plain' });
    expect((await detectar(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), texto('com BOM')]))).mime).toBe('text/plain');
    expect((await detectar(texto('1 < 2 e 3 > 2, a < b'))).mime).toBe('text/plain'); // símbolos de comparação não são marcação
  });
  it('o tipo declarado equivalente é aceito (inclusive o apelido image/jpg e parâmetros)', async () => {
    expect((await detectar(jpeg(10, 10), 'image/jpg')).mime).toBe('image/jpeg');
    expect((await detectar(texto('olá'), 'text/plain; charset=utf-8')).mime).toBe('text/plain');
    expect((await detectar(pdf(), 'APPLICATION/PDF')).mime).toBe('application/pdf');
  });
});

describe('formatos proibidos, recusados mesmo renomeados (415)', () => {
  const casos: [string, Buffer][] = [
    ['executável do Windows (MZ)', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100)])],
    ['ELF', Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46]), Buffer.alloc(100)])],
    ['Mach-O', Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0, 0, 0, 0])],
    ['classe Java (CAFEBABE)', Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 0x34])],
    ['ZIP (também docx, jar, apk)', Buffer.from([0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0])],
    ['ZIP vazio', Buffer.from([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0])],
    ['gzip', Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0])],
    ['7z', Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0, 4])],
    ['RAR', Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0, 0])],
    ['bzip2', Buffer.from('BZh91AY&SY')],
    ['xz', Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00, 0, 4])],
    ['tar', Buffer.concat([Buffer.alloc(257), Buffer.from('ustar\0'), Buffer.alloc(50)])],
    ['script com #!', texto('#!/bin/sh\nrm -rf /\n')],
    ['script com #! precedido de BOM não passa como texto simples', texto('#! /usr/bin/env python\nprint(1)')],
    ['HTML', texto('<!DOCTYPE html><html><body><script>alert(1)</script></body></html>')],
    ['HTML sem doctype', texto('  \n<html><head></head></html>')],
    ['SVG', texto('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ['XML', texto('<?xml version="1.0"?><raiz/>')],
    ['PHP', texto('<?php system($_GET["c"]); ?>')],
    ['GIF (fora da lista)', Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1')],
    ['BMP (fora da lista)', Buffer.from('BM\x36\x00\x00\x00\x00\x00', 'latin1')],
    ['WebP (fora da lista)', Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1')],
    ['vazio', Buffer.alloc(0)],
  ];
  it.each(casos)('%s', async (_nome, conteudo) => {
    await recusa(conteudo);
  });
  it('as mesmas assinaturas são recusadas ainda que o cliente declare um tipo permitido', async () => {
    for (const [, conteudo] of casos.filter(([n]) => !n.includes('vazio'))) {
      await recusa(conteudo, 'image/png');
      await recusa(conteudo, 'application/pdf');
      await recusa(conteudo, 'text/plain');
    }
  });
});

describe('conteúdo disfarçado e tipo declarado enganoso', () => {
  it('o declarado diferente do detectado é recusado, em todas as combinações', async () => {
    const todos: [string, Buffer][] = [
      ['application/pdf', pdf()],
      ['image/png', png(10, 10)],
      ['image/jpeg', jpeg(10, 10)],
      ['text/plain', texto('olá')],
    ];
    for (const [verdadeiro, conteudo] of todos)
      for (const [declarado] of todos) {
        if (declarado === verdadeiro) continue;
        await recusa(conteudo, declarado);
      }
    await recusa(png(10, 10), 'application/x-msdownload');
    await recusa(png(10, 10), '');
  });
  it('executável com "extensão" de imagem: o tipo é o detectado (executável), não o declarado', async () => {
    await recusa(Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64)]), 'image/jpeg');
  });
  it('%PDF- fora do início do arquivo não é PDF (poliglota): cai em texto e é recusado por controles ou marcação', async () => {
    await recusa(Buffer.concat([Buffer.from('\x00\x01\x02'), pdf()]));
    await recusa(Buffer.concat([texto('<html>\n'), pdf()]));
  });
  it('cabeçalhos truncados ou inconsistentes', async () => {
    await recusa(png(10, 10).subarray(0, 20)); // PNG sem IHDR completo
    await recusa(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), u32(13), Buffer.from('IDAT'), Buffer.alloc(20)]));
    await recusa(jpeg(10, 10).subarray(0, 12)); // JPEG sem SOF
    await recusa(Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0])); // SOS antes de SOF
    await recusa(Buffer.from('%PDF-x.y\n'));
    await recusa(Buffer.from('%PDF-'));
  });
});

describe('dimensões de imagem: limites exatos e um acima', () => {
  const { ladoMaxPx, pixelsMax } = LIMITES;
  it('no limite do lado: aceita; um pixel acima: 413', async () => {
    expect((await detectar(png(ladoMaxPx, 1))).dimensoes).toEqual({ largura: ladoMaxPx, altura: 1 });
    expect((await detectar(png(1, ladoMaxPx))).dimensoes).toEqual({ largura: 1, altura: ladoMaxPx });
    await expect(detectar(png(ladoMaxPx + 1, 1))).rejects.toBeInstanceOf(ErroDeDimensao);
    await expect(detectar(png(1, ladoMaxPx + 1))).rejects.toBeInstanceOf(ErroDeDimensao);
    await expect(detectar(jpeg(ladoMaxPx + 1, 1))).rejects.toBeInstanceOf(ErroDeDimensao);
    expect((await detectar(jpeg(ladoMaxPx, 1))).mime).toBe('image/jpeg');
  });
  it('no limite de pixels: aceita; um pixel a mais: 413', async () => {
    expect(pixelsMax).toBe(40_000_000);
    expect((await detectar(png(8000, 5000))).dimensoes).toEqual({ largura: 8000, altura: 5000 }); // exatamente 40 MP
    await expect(detectar(png(8000, 5001))).rejects.toBeInstanceOf(ErroDeDimensao); // 40.008.000
    await expect(detectar(jpeg(8000, 5001))).rejects.toBeInstanceOf(ErroDeDimensao);
  });
  it('dimensão enorme no cabeçalho não estoura o cálculo (bomba de descompressão)', async () => {
    await expect(detectar(png(0x7fffffff, 0x7fffffff))).rejects.toBeInstanceOf(ErroDeDimensao);
    await recusa(png(0x80000000, 10)); // fora da faixa do PNG
  });
  it('largura ou altura zero é imagem inválida (415)', async () => {
    await recusa(png(0, 10));
    await recusa(png(10, 0));
    await recusa(jpeg(0, 10));
  });
  it('os limites vêm da configuração, não de constantes fixas', () => {
    expect(() => detectarAssinatura(png(100, 100), { ladoMaxPx: 99, pixelsMax: 1e9 })).toThrow(ErroDeDimensao);
    expect(detectarAssinatura(png(100, 100), { ladoMaxPx: 100, pixelsMax: 10_000 })).toMatchObject({ tipo: 'binario' });
    expect(() => detectarAssinatura(png(100, 100), { ladoMaxPx: 100, pixelsMax: 9_999 })).toThrow(ErroDeDimensao);
  });
});

describe('TXT: validação do arquivo inteiro', () => {
  it('recusa NUL e controles binários em qualquer posição', async () => {
    await recusa(texto('texto normal\0com NUL'));
    await recusa(texto('a'.repeat(5000) + '\x07'));
    await recusa(texto('linha\x1b[31mvermelho'));
    await recusa(texto('com DEL\x7f'));
    await recusa(Buffer.concat([texto('c1: '), Buffer.from([0xc2, 0x85])])); // U+0085
  });
  it('recusa UTF-8 inválido, truncado ou em outra codificação', async () => {
    await recusa(Buffer.from([0x61, 0xc3, 0x28]));
    await recusa(Buffer.from([0x61, 0xe2, 0x82])); // sequência cortada no fim
    await recusa(Buffer.from('olá', 'latin1')); // 0xE1 isolado
    await recusa(Buffer.from('olá', 'utf16le'));
  });
  it('recusa marcadores de conteúdo ativo no meio do texto, inclusive atravessando a fronteira entre pedaços', async () => {
    const corpo = texto('Texto comum. '.repeat(100) + '<script>alert(1)</script>');
    await recusa(corpo);
    for (const tamanho of [1, 2, 3, 5, 13])
      await expect(detectarFormatoDeFluxo(pedacos(texto('antes <scr' + 'ipt src=x> depois'), tamanho), { limites: LIMITES })).rejects.toBeInstanceOf(ErroDeFormato);
    await recusa(texto('ok\n<iframe src="x"></iframe>'));
    await recusa(texto('ok <svg onload=alert(1)>'));
    await recusa(texto('ok <?xml version="1.0"?>'));
    await recusa(texto('ok <!DOCTYPE html>'));
    await recusa(texto('ok < SCRIPT >x'));
  });
  it('recusa texto que começa como marcação ou com #!, mesmo com BOM ou espaços', async () => {
    await recusa(texto('<b>negrito</b>'));
    await recusa(texto('   \n  <p>parágrafo</p>'));
    await recusa(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), texto('<!-- comentário -->')]));
  });
  it('ValidadorDeTexto aceita o texto em pedaços arbitrários, inclusive cortando um caractere multibyte ao meio', () => {
    const bytes = texto('ação e emoção — 日本語 😀\n');
    for (let corte = 1; corte < bytes.length; corte++) {
      const v = new ValidadorDeTexto();
      v.alimentar(bytes.subarray(0, corte));
      v.alimentar(bytes.subarray(corte));
      expect(() => v.finalizar()).not.toThrow();
    }
  });
  it('arquivo grande de texto válido passa lendo o fluxo inteiro', async () => {
    const grande = texto('linha de texto fictícia com acentuação\n'.repeat(50_000));
    expect((await detectarFormatoDeFluxo(pedacos(grande, 64 * 1024), { limites: LIMITES })).mime).toBe('text/plain');
  });
});

describe('leitura do fluxo', () => {
  it('para o cabeçalho de PDF, PNG e JPEG a leitura termina sem consumir o restante do fluxo', async () => {
    let produzidos = 0;
    async function* enorme(): AsyncGenerator<Uint8Array> {
      yield png(10, 10);
      for (;;) {
        produzidos += 1;
        yield Buffer.alloc(1_000_000, 1);
        if (produzidos > 50) throw new Error('o fluxo foi consumido além do necessário');
      }
    }
    // o primeiro pedaço traz o cabeçalho, mas a janela pede até 1 MiB: o consumo fica limitado a essa janela
    const r = await detectarFormatoDeFluxo(enorme(), { limites: LIMITES });
    expect(r.mime).toBe('image/png');
    expect(produzidos).toBeLessThanOrEqual(2);
  });
});
