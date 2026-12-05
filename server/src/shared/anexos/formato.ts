import { ErroDeDimensao, ErroDeFormato } from './erros.js';

// Detecção de formato por conteúdo (nunca pelo tipo declarado ou pela extensão). Permitidos: PDF, PNG, JPEG e TXT.
// PDF só tem verificação de assinatura; a verificação estrutural é decisão pendente. PNG e JPEG têm as dimensões lidas do
// cabeçalho, sem decodificar a imagem. Funções puras sobre bytes, mais um consumidor de fluxo.
export type MimeDetectado = 'application/pdf' | 'image/png' | 'image/jpeg' | 'text/plain';
export interface Dimensoes {
  largura: number;
  altura: number;
}
export interface FormatoDetectado {
  mime: MimeDetectado;
  dimensoes?: Dimensoes;
}
export interface LimitesDeImagem {
  ladoMaxPx: number;
  pixelsMax: number;
}

// Janela de cabeçalho lida para procurar assinatura e dimensões (JPEG com perfis ICC grandes tem o quadro SOF mais adiante).
export const JANELA_CABECALHO = 1_048_576;

const ba = (...b: number[]) => b;
// Formatos proibidos reconhecidos pela assinatura (mensagem genérica ao cliente; a lista é só para recusar cedo).
const PROIBIDOS: { nome: string; assinatura: number[]; deslocamento?: number }[] = [
  { nome: 'executável do Windows', assinatura: ba(0x4d, 0x5a) },
  { nome: 'executável ELF', assinatura: ba(0x7f, 0x45, 0x4c, 0x46) },
  { nome: 'executável Mach-O', assinatura: ba(0xfe, 0xed, 0xfa, 0xce) },
  { nome: 'executável Mach-O', assinatura: ba(0xfe, 0xed, 0xfa, 0xcf) },
  { nome: 'executável Mach-O', assinatura: ba(0xce, 0xfa, 0xed, 0xfe) },
  { nome: 'executável Mach-O', assinatura: ba(0xcf, 0xfa, 0xed, 0xfe) },
  { nome: 'classe Java ou binário universal', assinatura: ba(0xca, 0xfe, 0xba, 0xbe) },
  { nome: 'ZIP', assinatura: ba(0x50, 0x4b, 0x03, 0x04) },
  { nome: 'ZIP', assinatura: ba(0x50, 0x4b, 0x05, 0x06) },
  { nome: 'ZIP', assinatura: ba(0x50, 0x4b, 0x07, 0x08) },
  { nome: 'gzip', assinatura: ba(0x1f, 0x8b) },
  { nome: '7z', assinatura: ba(0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c) },
  { nome: 'RAR', assinatura: ba(0x52, 0x61, 0x72, 0x21, 0x1a, 0x07) },
  { nome: 'bzip2', assinatura: ba(0x42, 0x5a, 0x68) },
  { nome: 'xz', assinatura: ba(0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00) },
  { nome: 'zstd', assinatura: ba(0x28, 0xb5, 0x2f, 0xfd) },
  { nome: 'CAB', assinatura: ba(0x4d, 0x53, 0x43, 0x46) },
  { nome: 'tar', assinatura: ba(0x75, 0x73, 0x74, 0x61, 0x72), deslocamento: 257 },
  { nome: 'script com #!', assinatura: ba(0x23, 0x21) },
];
const PNG_ASSINATURA = ba(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

const comecaCom = (b: Uint8Array, a: number[], deslocamento = 0) => b.length >= deslocamento + a.length && a.every((x, i) => b[deslocamento + i] === x);
const u16 = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!;
const u32 = (b: Uint8Array, i: number) => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;

function conferirDimensoes(largura: number, altura: number, limites: LimitesDeImagem): Dimensoes {
  if (!Number.isInteger(largura) || !Number.isInteger(altura) || largura < 1 || altura < 1) throw new ErroDeFormato('Imagem com dimensões inválidas.');
  if (largura > limites.ladoMaxPx || altura > limites.ladoMaxPx) throw new ErroDeDimensao();
  if (BigInt(largura) * BigInt(altura) > BigInt(limites.pixelsMax)) throw new ErroDeDimensao();
  return { largura, altura };
}

function dimensoesDoPng(b: Uint8Array): Dimensoes {
  // assinatura (8) + comprimento do quadro (4, deve ser 13) + "IHDR" (4) + largura (4) + altura (4)
  if (b.length < 24 || u32(b, 8) !== 13 || !comecaCom(b, ba(0x49, 0x48, 0x44, 0x52), 12)) throw new ErroDeFormato('Imagem PNG inválida.');
  const largura = u32(b, 16);
  const altura = u32(b, 20);
  if (largura > 0x7fffffff || altura > 0x7fffffff) throw new ErroDeFormato('Imagem PNG inválida.');
  return { largura, altura };
}

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
function dimensoesDoJpeg(b: Uint8Array): Dimensoes {
  let pos = 2; // depois de FF D8
  while (pos + 4 <= b.length) {
    if (b[pos] !== 0xff) throw new ErroDeFormato('Imagem JPEG inválida.');
    while (b[pos] === 0xff && pos + 1 < b.length && b[pos + 1] === 0xff) pos += 1; // preenchimento
    const marcador = b[pos + 1]!;
    if (marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd8)) {
      pos += 2;
      continue;
    }
    if (marcador === 0xd9 || marcador === 0xda) throw new ErroDeFormato('Imagem JPEG inválida.'); // fim ou dados antes do quadro SOF
    if (SOF.has(marcador)) {
      if (pos + 9 > b.length) break;
      return { altura: u16(b, pos + 5), largura: u16(b, pos + 7) };
    }
    const comprimento = u16(b, pos + 2);
    if (comprimento < 2) throw new ErroDeFormato('Imagem JPEG inválida.');
    pos += 2 + comprimento;
  }
  throw new ErroDeFormato('Não foi possível ler o cabeçalho da imagem JPEG.');
}

export type Assinatura = { tipo: 'binario'; formato: FormatoDetectado } | { tipo: 'texto' };

// Reconhece o formato pelos primeiros bytes. Devolve 'texto' quando nenhuma assinatura conhecida casa (o TXT ainda precisa
// passar pelo ValidadorDeTexto sobre o arquivo inteiro). Lança ErroDeFormato (415) ou ErroDeDimensao (413).
export function detectarAssinatura(inicio: Uint8Array, limites: LimitesDeImagem): Assinatura {
  if (inicio.length === 0) throw new ErroDeFormato('O arquivo está vazio.');
  for (const p of PROIBIDOS) if (comecaCom(inicio, p.assinatura, p.deslocamento)) throw new ErroDeFormato();
  if (comecaCom(inicio, ba(0x25, 0x50, 0x44, 0x46, 0x2d))) {
    // "%PDF-" e a versão (1.x ou 2.x) logo no início do arquivo
    if (inicio.length < 8 || !/^[12]\.\d/.test(String.fromCharCode(...inicio.subarray(5, 8)))) throw new ErroDeFormato();
    return { tipo: 'binario', formato: { mime: 'application/pdf' } };
  }
  if (comecaCom(inicio, PNG_ASSINATURA)) {
    const d = dimensoesDoPng(inicio);
    return { tipo: 'binario', formato: { mime: 'image/png', dimensoes: conferirDimensoes(d.largura, d.altura, limites) } };
  }
  if (comecaCom(inicio, ba(0xff, 0xd8, 0xff))) {
    const d = dimensoesDoJpeg(inicio);
    return { tipo: 'binario', formato: { mime: 'image/jpeg', dimensoes: conferirDimensoes(d.largura, d.altura, limites) } };
  }
  return { tipo: 'texto' };
}

// Marcadores de conteúdo ativo ou de formatos proibidos dentro de um texto: HTML, SVG, XML, PHP e scripts.
const MARCADORES = /<\s*\/?\s*(script|html|head|body|svg|iframe|object|embed|style|link|meta|form)\b|<\?(xml|php)|<!doctype/iu;
// Controles binários: NUL e os demais C0 (exceto tabulação, LF e CR), DEL e os controles C1.
const CONTROLES_BINARIOS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u;
const JANELA_DE_MARCADOR = 32;
const TAMANHO_DO_PREFIXO = 512;

// Valida um TXT em fluxo: UTF-8 válido (sem NUL nem controles binários), sem marcadores de conteúdo ativo (inclusive quando
// o marcador atravessa a fronteira entre dois pedaços) e sem começar com "#!" ou com uma marca "<".
export class ValidadorDeTexto {
  private readonly decodificador = new TextDecoder('utf-8', { fatal: true });
  private cauda = '';
  private prefixo = '';
  private prefixoVerificado = false;

  alimentar(pedaco: Uint8Array): void {
    let texto: string;
    try {
      texto = this.decodificador.decode(pedaco, { stream: true });
    } catch {
      throw new ErroDeFormato('O texto não é UTF-8 válido.');
    }
    this.examinar(texto);
  }

  finalizar(): void {
    try {
      this.examinar(this.decodificador.decode());
    } catch (e) {
      if (e instanceof ErroDeFormato) throw e;
      throw new ErroDeFormato('O texto não é UTF-8 válido.');
    }
    this.verificarPrefixo();
  }

  private examinar(texto: string): void {
    if (CONTROLES_BINARIOS.test(texto)) throw new ErroDeFormato('O texto contém caracteres de controle não permitidos.');
    if (!this.prefixoVerificado) {
      this.prefixo += texto;
      if (this.prefixo.length >= TAMANHO_DO_PREFIXO) this.verificarPrefixo();
    }
    const janela = this.cauda + texto;
    if (MARCADORES.test(janela)) throw new ErroDeFormato();
    this.cauda = janela.slice(-JANELA_DE_MARCADOR);
  }

  private verificarPrefixo(): void {
    if (this.prefixoVerificado) return;
    this.prefixoVerificado = true;
    const p = this.prefixo.trimStart();
    if (p.startsWith('#!') || /^<[a-z!?/]/iu.test(p)) throw new ErroDeFormato();
  }
}

// "image/jpg" e "image/pjpeg" são apelidos usados por alguns clientes para image/jpeg.
function normalizarMime(m: string): string {
  const base = m.split(';')[0]!.trim().toLowerCase();
  return base === 'image/jpg' || base === 'image/pjpeg' ? 'image/jpeg' : base;
}

export interface OpcoesDeDeteccao {
  limites: LimitesDeImagem;
  // Tipo informado pelo cliente. Só é comparado: se diferir do detectado, o arquivo é recusado.
  declarado?: string | undefined;
}

// Detecta e valida o formato lendo o fluxo: os PDF, PNG e JPEG só precisam do cabeçalho (a leitura para ali); o TXT é lido por
// inteiro. O tipo devolvido é sempre o detectado.
export async function detectarFormatoDeFluxo(fluxo: AsyncIterable<Uint8Array>, opcoes: OpcoesDeDeteccao): Promise<FormatoDetectado> {
  const iterador = fluxo[Symbol.asyncIterator]();
  const lidos: Uint8Array[] = [];
  let total = 0;
  let fim = false;
  try {
    while (total < JANELA_CABECALHO) {
      const r = await iterador.next();
      if (r.done) {
        fim = true;
        break;
      }
      lidos.push(r.value);
      total += r.value.length;
    }
    const cabecalho = Buffer.concat(lidos).subarray(0, JANELA_CABECALHO);
    const assinatura = detectarAssinatura(cabecalho, opcoes.limites);
    let detectado: FormatoDetectado;
    if (assinatura.tipo === 'binario') detectado = assinatura.formato;
    else {
      const validador = new ValidadorDeTexto();
      for (const p of lidos) validador.alimentar(p);
      while (!fim) {
        const r = await iterador.next();
        if (r.done) fim = true;
        else validador.alimentar(r.value);
      }
      validador.finalizar();
      detectado = { mime: 'text/plain' };
    }
    if (opcoes.declarado !== undefined && normalizarMime(opcoes.declarado) !== detectado.mime)
      throw new ErroDeFormato('O tipo informado não corresponde ao conteúdo do arquivo.');
    return detectado;
  } finally {
    if (!fim) await iterador.return?.();
  }
}
