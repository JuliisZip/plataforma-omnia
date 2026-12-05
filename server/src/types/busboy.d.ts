// Declaração mínima do busboy 1.6.0 (o pacote não traz tipos e a etapa autoriza instalar somente o busboy, não o @types/busboy).
declare module 'busboy' {
  import type { IncomingHttpHeaders } from 'node:http';
  import type { Readable, Writable } from 'node:stream';

  interface Limits {
    fieldNameSize?: number;
    fieldSize?: number;
    fields?: number;
    fileSize?: number;
    files?: number;
    parts?: number;
    headerPairs?: number;
  }
  interface Config {
    headers: IncomingHttpHeaders;
    limits?: Limits;
    defCharset?: string;
    defParamCharset?: string;
    preservePath?: boolean;
    highWaterMark?: number;
    fileHwm?: number;
  }
  interface FileInfo {
    filename: string;
    encoding: string;
    mimeType: string;
  }
  interface FieldInfo {
    nameTruncated: boolean;
    valueTruncated: boolean;
    encoding: string;
    mimeType: string;
  }
  interface Busboy extends Writable {
    on(event: 'file', listener: (name: string, file: Readable & { truncated?: boolean }, info: FileInfo) => void): this;
    on(event: 'field', listener: (name: string, value: string, info: FieldInfo) => void): this;
    on(event: 'close' | 'finish' | 'filesLimit' | 'fieldsLimit' | 'partsLimit', listener: () => void): this;
    on(event: 'error', listener: (erro: Error) => void): this;
  }
  function busboy(config: Config): Busboy;
  export = busboy;
}
