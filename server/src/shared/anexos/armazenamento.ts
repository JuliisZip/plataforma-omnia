import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, type Stats } from 'node:fs';
import { lstat, mkdir, open, readFile, rename, unlink, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { validarRaizPrivada } from '../anexos-config.js';
import { ErroDeArmazenamento, ErroDeLimite } from './erros.js';

// Armazenamento privado dos bytes dos anexos. A chave física é sempre o UUID do objeto (id da linha de anexo_objetos); o nome
// de exibição nunca entra no caminho. Áreas: temporários (recepção, nunca servidos), finais (liberados), isolados (bloqueados,
// fora de qualquer leitura de aplicação) e estado (arquivos de controle do worker, como o último instante saudável do scanner).
export type Area = 'temporarios' | 'finais' | 'isolados';

export interface ResultadoDaGravacao {
  chave: string;
  bytes: number;
  // SHA-256 calculado durante a gravação, em hexadecimal minúsculo.
  sha256: string;
}
export interface OpcoesDeGravacao {
  // Limite de bytes contado durante o fluxo, independentemente de Content-Length.
  limiteBytes: number;
  sinal?: AbortSignal | undefined;
}

export interface ArmazenamentoPrivado {
  // Grava o fluxo na área de temporários. Em excesso (413), cancelamento ou erro, o temporário é apagado.
  gravarTemporario(chave: string, fluxo: AsyncIterable<Uint8Array>, opcoes: OpcoesDeGravacao): Promise<ResultadoDaGravacao>;
  // Promove o temporário para a área final por renomeação atômica. Idempotente.
  promover(chave: string): Promise<void>;
  // Lê o arquivo (final por padrão).
  ler(chave: string, area?: Area): Promise<Readable>;
  // Relê o arquivo e confere o SHA-256 (e o tamanho, se informado); divergência lança ErroDeArmazenamento INTEGRIDADE.
  conferirHash(chave: string, area: Area, sha256: string, bytes?: number): Promise<void>;
  // Remove a chave de todas as áreas. Idempotente.
  remover(chave: string): Promise<void>;
  // Move o arquivo (final ou, se ainda não foi promovido, temporário) para a área isolada (objeto bloqueado). Idempotente.
  isolar(chave: string): Promise<void>;
  // Arquivos de controle do worker, com escrita atômica.
  gravarEstado(nome: string, conteudo: string): Promise<void>;
  lerEstado(nome: string): Promise<string | undefined>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const NOME_DE_ESTADO = /^[a-z][a-z0-9-]{0,63}$/;
const AREAS: Area[] = ['temporarios', 'finais', 'isolados'];

// Só UUID canônico em minúsculas: recusa separadores, "..", controles, maiúsculas (duplicariam arquivos em sistemas que não
// distinguem caixa), extensões e nomes de dispositivo.
export function exigirChave(chave: unknown): asserts chave is string {
  if (typeof chave !== 'string' || !UUID.test(chave)) throw new ErroDeArmazenamento('CHAVE_INVALIDA', 'A chave física deve ser um UUID.');
}

// Lógica de recusa de links e de arquivos que não são regulares (também testada sem criar links no sistema de arquivos).
export function exigirArquivoRegular(estado: Pick<Stats, 'isSymbolicLink' | 'isFile'>): void {
  if (estado.isSymbolicLink()) throw new ErroDeArmazenamento('LINK_SIMBOLICO', 'Links simbólicos não são permitidos no armazenamento.');
  if (!estado.isFile()) throw new ErroDeArmazenamento('NAO_REGULAR', 'O item do armazenamento não é um arquivo regular.');
}
export function exigirDiretorioReal(estado: Pick<Stats, 'isSymbolicLink' | 'isDirectory'>): void {
  if (estado.isSymbolicLink()) throw new ErroDeArmazenamento('LINK_SIMBOLICO', 'Links simbólicos não são permitidos no armazenamento.');
  if (!estado.isDirectory()) throw new ErroDeArmazenamento('RAIZ_INVALIDA', 'O caminho do armazenamento não é um diretório.');
}

const semArquivo = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';

async function estadoDoArquivo(caminho: string): Promise<Stats | null> {
  try {
    const s = await lstat(caminho); // lstat não segue links
    exigirArquivoRegular(s);
    return s;
  } catch (e) {
    if (semArquivo(e)) return null;
    throw e;
  }
}

// No Windows, renomear sobre um arquivo que outra escrita acabou de substituir pode falhar por instantes (EPERM, EACCES, EBUSY).
// A renomeação do arquivo de estado é repetida algumas vezes antes de desistir; em POSIX a primeira tentativa já basta.
async function renomearSubstituindo(de: string, para: string): Promise<void> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      await rename(de, para);
      return;
    } catch (e) {
      const codigo = (e as NodeJS.ErrnoException).code ?? '';
      if (tentativa >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(codigo)) throw e;
      await new Promise((ok) => setTimeout(ok, 5 * tentativa));
    }
  }
}

async function escreverTudo(fh: FileHandle, dados: Uint8Array): Promise<void> {
  let escrito = 0;
  while (escrito < dados.length) escrito += (await fh.write(dados, escrito, dados.length - escrito)).bytesWritten;
}

export class ArmazenamentoEmDisco implements ArmazenamentoPrivado {
  private constructor(private readonly raiz: string) {}

  // Valida a raiz (absoluta, fora do repositório), cria as subpastas com permissão mínima (0700, quando o sistema aplica) e
  // confere que nenhuma é um link simbólico.
  static async criar(raiz: string): Promise<ArmazenamentoEmDisco> {
    const r = validarRaizPrivada(raiz);
    await mkdir(r, { recursive: true, mode: 0o700 });
    exigirDiretorioReal(await lstat(r));
    for (const sub of [...AREAS, 'estado']) {
      const p = path.join(r, sub);
      await mkdir(p, { recursive: true, mode: 0o700 });
      exigirDiretorioReal(await lstat(p));
    }
    return new ArmazenamentoEmDisco(r);
  }

  private async pasta(sub: Area | 'estado'): Promise<string> {
    const p = path.join(this.raiz, sub);
    exigirDiretorioReal(await lstat(p)); // a pasta continua sendo um diretório real (não foi trocada por um link)
    return p;
  }
  private async caminho(area: Area, chave: string): Promise<string> {
    exigirChave(chave);
    return path.join(await this.pasta(area), chave);
  }

  async gravarTemporario(chave: string, fluxo: AsyncIterable<Uint8Array>, opcoes: OpcoesDeGravacao): Promise<ResultadoDaGravacao> {
    const alvo = await this.caminho('temporarios', chave);
    if (!Number.isInteger(opcoes.limiteBytes) || opcoes.limiteBytes < 1) throw new RangeError('limiteBytes deve ser um inteiro positivo.');
    opcoes.sinal?.throwIfAborted();
    let fh: FileHandle;
    try {
      fh = await open(alvo, 'wx', 0o600); // "wx" falha se o caminho existe (inclusive um link); nunca segue links
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new ErroDeArmazenamento('EM_USO', 'Já existe uma gravação temporária com esta chave.');
      throw e;
    }
    const hash = createHash('sha256');
    let total = 0;
    let concluido = false;
    const aoAbortar = () => (fluxo as { destroy?: (e?: Error) => void }).destroy?.(opcoes.sinal?.reason as Error);
    opcoes.sinal?.addEventListener('abort', aoAbortar, { once: true });
    try {
      for await (const pedaco of fluxo) {
        opcoes.sinal?.throwIfAborted();
        total += pedaco.length;
        if (total > opcoes.limiteBytes) throw new ErroDeLimite(); // aborta ao ultrapassar, sem esperar o fim do fluxo
        hash.update(pedaco);
        await escreverTudo(fh, pedaco);
      }
      opcoes.sinal?.throwIfAborted();
      await fh.sync();
      concluido = true;
      return { chave, bytes: total, sha256: hash.digest('hex') };
    } finally {
      opcoes.sinal?.removeEventListener('abort', aoAbortar);
      await fh.close().catch(() => undefined);
      if (!concluido) await unlink(alvo).catch(() => undefined); // só o arquivo desta gravação: a abertura "wx" garante que ele é nosso
    }
  }

  async promover(chave: string): Promise<void> {
    const temporario = await this.caminho('temporarios', chave);
    const final = await this.caminho('finais', chave);
    const [t, f] = await Promise.all([estadoDoArquivo(temporario), estadoDoArquivo(final)]);
    if (f) {
      // Já promovido (repetição): descarta um temporário que tenha sobrado com a mesma chave.
      if (t) await unlink(temporario).catch(() => undefined);
      return;
    }
    if (!t) throw new ErroDeArmazenamento('AUSENTE', 'Não há arquivo temporário para promover.');
    try {
      await rename(temporario, final); // atômica no mesmo volume
    } catch (e) {
      // Outro promotor foi mais rápido: se o final existe agora, a operação já está feita.
      if (semArquivo(e) && (await estadoDoArquivo(final))) return;
      throw e;
    }
  }

  async ler(chave: string, area: Area = 'finais'): Promise<Readable> {
    const caminho = await this.caminho(area, chave);
    if (!(await estadoDoArquivo(caminho))) throw new ErroDeArmazenamento('AUSENTE', 'Arquivo não encontrado no armazenamento.');
    return createReadStream(caminho);
  }

  async conferirHash(chave: string, area: Area, sha256: string, bytes?: number): Promise<void> {
    const esperado = Buffer.from(sha256, 'hex');
    if (!/^[0-9a-f]{64}$/i.test(sha256)) throw new ErroDeArmazenamento('INTEGRIDADE', 'SHA-256 esperado inválido.');
    const hash = createHash('sha256');
    let total = 0;
    for await (const pedaco of await this.ler(chave, area)) {
      hash.update(pedaco as Buffer);
      total += (pedaco as Buffer).length;
    }
    const obtido = hash.digest();
    if (!timingSafeEqual(obtido, esperado) || (bytes !== undefined && total !== bytes))
      throw new ErroDeArmazenamento('INTEGRIDADE', 'O conteúdo relido não confere com o hash registrado.');
  }

  async remover(chave: string): Promise<void> {
    exigirChave(chave);
    for (const area of AREAS) {
      const caminho = await this.caminho(area, chave);
      if (!(await estadoDoArquivo(caminho))) continue;
      await unlink(caminho).catch((e) => {
        if (!semArquivo(e)) throw e;
      });
    }
  }

  async isolar(chave: string): Promise<void> {
    const final = await this.caminho('finais', chave);
    const temporario = await this.caminho('temporarios', chave);
    const isolado = await this.caminho('isolados', chave);
    const [f, t, i] = await Promise.all([estadoDoArquivo(final), estadoDoArquivo(temporario), estadoDoArquivo(isolado)]);
    if (i) {
      // Já isolado (repetição): descarta cópias que tenham sobrado em outras áreas.
      if (f) await unlink(final).catch(() => undefined);
      if (t) await unlink(temporario).catch(() => undefined);
      return;
    }
    // O objeto pode ser bloqueado antes de ser promovido (formato inválido, hash divergente): então o arquivo ainda está em temporários.
    const origem = f ? final : t ? temporario : undefined;
    if (!origem) throw new ErroDeArmazenamento('AUSENTE', 'Não há arquivo para isolar.');
    try {
      await rename(origem, isolado);
    } catch (e) {
      // Outro executor foi mais rápido: se o isolado existe agora, a operação já está feita.
      if (semArquivo(e) && (await estadoDoArquivo(isolado))) return;
      throw e;
    }
  }

  async gravarEstado(nome: string, conteudo: string): Promise<void> {
    if (!NOME_DE_ESTADO.test(nome)) throw new ErroDeArmazenamento('ESTADO_INVALIDO', 'Nome de arquivo de estado inválido.');
    const pasta = await this.pasta('estado');
    // Escrita atômica: arquivo temporário no mesmo diretório e renomeação.
    const temporario = path.join(pasta, `${nome}.${randomUUID()}.tmp`);
    const fh = await open(temporario, 'wx', 0o600);
    try {
      await fh.writeFile(conteudo, 'utf8');
      await fh.sync();
    } catch (e) {
      await fh.close().catch(() => undefined);
      await unlink(temporario).catch(() => undefined);
      throw e;
    }
    await fh.close();
    try {
      await renomearSubstituindo(temporario, path.join(pasta, nome));
    } catch (e) {
      await unlink(temporario).catch(() => undefined);
      throw e;
    }
  }

  async lerEstado(nome: string): Promise<string | undefined> {
    if (!NOME_DE_ESTADO.test(nome)) throw new ErroDeArmazenamento('ESTADO_INVALIDO', 'Nome de arquivo de estado inválido.');
    const caminho = path.join(await this.pasta('estado'), nome);
    if (!(await estadoDoArquivo(caminho))) return undefined;
    return readFile(caminho, 'utf8');
  }
}
