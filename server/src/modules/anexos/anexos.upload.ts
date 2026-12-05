import type { Request } from 'express';
import busboy from 'busboy';
import { AppError } from '../../shared/errors.js';
import type { ArmazenamentoPrivado } from '../../shared/anexos/armazenamento.js';

// Recepção do multipart (um arquivo e a chave de operação) com o busboy, em fluxo e com limites explícitos. Os bytes são
// contados no próprio fluxo (independente de Content-Length) e vão direto para um temporário no armazenamento privado, com o
// SHA-256 calculado durante a gravação. Qualquer falha apaga o temporário.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export interface InicioDoArquivo {
  operacao: string;
  nomeOriginal: string;
  mimeDeclarado: string | undefined;
}
export interface ArquivoRecebido extends InicioDoArquivo {
  bytes: number;
  sha256: string;
}
export interface OpcoesDaRecepcao {
  armazenamento: ArmazenamentoPrivado;
  // Chave física do temporário: o UUID do futuro objeto (o worker espera exatamente esta chave).
  chave: string;
  limiteBytes: number;
  // Chamado quando o arquivo começa, ANTES de receber seus bytes (verificação da versão e dos limites). Se lançar, o resto da
  // requisição é descartado e a recepção falha com o mesmo erro.
  aoIniciarArquivo: (info: InicioDoArquivo) => Promise<void>;
}

const invalido = (mensagem: string) => new AppError(400, 'VALIDATION_ERROR', mensagem);

export function receberArquivo(req: Request, opcoes: OpcoesDaRecepcao): Promise<ArquivoRecebido> {
  return new Promise<ArquivoRecebido>((resolver, rejeitar) => {
    let bb: ReturnType<typeof busboy>;
    try {
      bb = busboy({
        headers: req.headers,
        defParamCharset: 'utf8',
        limits: { files: 1, fields: 3, parts: 5, fieldSize: 128, fieldNameSize: 32, headerPairs: 30, fileSize: opcoes.limiteBytes + 1 },
      });
    } catch {
      rejeitar(invalido('Envie o arquivo como multipart/form-data.'));
      return;
    }
    let operacao: string | undefined;
    let erro: unknown;
    let gravacao: Promise<ArquivoRecebido | undefined> | undefined;
    let encerrado = false;

    const encerrar = async () => {
      if (encerrado) return;
      encerrado = true;
      let resultado: ArquivoRecebido | undefined;
      try {
        resultado = await gravacao;
      } catch (e) {
        erro ??= e;
      }
      if (!erro && !resultado) erro = invalido('Arquivo ausente.');
      if (erro || !resultado) {
        await opcoes.armazenamento.remover(opcoes.chave).catch(() => undefined);
        rejeitar(erro);
      } else resolver(resultado);
    };

    bb.on('field', (nome, valor, info) => {
      if (nome !== 'operacao') return;
      if (info.valueTruncated || !UUID.test(valor.toLowerCase())) erro ??= invalido('Chave de operação inválida.');
      else operacao = valor.toLowerCase();
    });
    bb.on('file', (nome, arquivo, info) => {
      if (nome !== 'arquivo' || gravacao || erro) {
        if (nome !== 'arquivo') erro ??= invalido('Campo de arquivo inesperado.');
        arquivo.resume();
        return;
      }
      if (!operacao) {
        erro = invalido('Envie o campo operacao antes do arquivo.');
        arquivo.resume();
        return;
      }
      const inicio: InicioDoArquivo = {
        operacao,
        nomeOriginal: info.filename,
        mimeDeclarado: info.mimeType && info.mimeType !== 'application/octet-stream' ? info.mimeType : undefined,
      };
      gravacao = (async () => {
        try {
          await opcoes.aoIniciarArquivo(inicio);
          // Sem destruir o fluxo ao sair: o busboy só avança se o arquivo for consumido até o fim.
          const r = await opcoes.armazenamento.gravarTemporario(opcoes.chave, arquivo.iterator({ destroyOnReturn: false }), { limiteBytes: opcoes.limiteBytes });
          return { ...inicio, bytes: r.bytes, sha256: r.sha256 };
        } catch (e) {
          erro ??= e;
          return undefined;
        } finally {
          arquivo.resume(); // descarta o que restar
        }
      })();
    });
    for (const limite of ['filesLimit', 'fieldsLimit', 'partsLimit'] as const) bb.on(limite, () => (erro ??= invalido('Requisição com partes demais.')));
    bb.on('error', (e) => {
      erro ??= e;
      void encerrar();
    });
    bb.on('close', () => void encerrar());
    // Cliente que desiste no meio: o fluxo é interrompido e o temporário apagado.
    req.on('close', () => {
      if (!req.complete) {
        erro ??= new AppError(400, 'REQUEST_ABORTED', 'Envio interrompido.');
        bb.destroy();
        void encerrar();
      }
    });
    req.pipe(bb);
  });
}
