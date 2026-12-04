// Interface do scanner de arquivos (substituível: o ClamAV em contêiner entra em etapa posterior) e a implementação de
// DEMONSTRAÇÃO usada enquanto não há scanner real.
//
// IMPORTANTE: ScannerDemonstracao NÃO é antivírus. Ela só procura o marcador de texto abaixo e responde "saudável" sempre.
// Nenhum arquivo EICAR é escrito em disco (o antivírus do sistema poderia apagá-lo): os testes e a demonstração usam este
// marcador próprio.
export const MARCADOR_DE_DEMONSTRACAO = 'OMNIA-TESTE-INFECTADO';

export type VereditoDoScanner = 'limpo' | 'infectado';
export interface ResultadoDoScanner {
  veredito: VereditoDoScanner;
}
export interface OpcoesDeVerificacao {
  // O worker cancela por aqui quando o limite de tempo (60 s) estoura.
  sinal?: AbortSignal | undefined;
}

// O scanner não conseguiu dar um veredito por causa dele mesmo (processo fora do ar, rede, fila cheia). Não é culpa do
// arquivo: o worker devolve a lease sem consumir tentativa e espera com recuo exponencial.
export class ErroDeScannerIndisponivel extends Error {
  constructor(mensagem = 'O scanner está indisponível.') {
    super(mensagem);
    this.name = 'ErroDeScannerIndisponivel';
  }
}

export interface ScannerDeArquivos {
  // Examina o conteúdo e devolve o veredito. Lança ErroDeScannerIndisponivel quando o scanner não responde.
  verificarArquivo(conteudo: AsyncIterable<Uint8Array>, opcoes?: OpcoesDeVerificacao): Promise<ResultadoDoScanner>;
  // true quando o scanner está pronto para verificar. Nunca lança: falha de comunicação vale como false.
  verificarSaude(): Promise<boolean>;
}

export class ScannerDemonstracao implements ScannerDeArquivos {
  readonly nome = 'demonstracao';
  private readonly marcador = Buffer.from(MARCADOR_DE_DEMONSTRACAO, 'utf8');

  async verificarArquivo(conteudo: AsyncIterable<Uint8Array>, opcoes: OpcoesDeVerificacao = {}): Promise<ResultadoDoScanner> {
    let cauda: Buffer = Buffer.alloc(0); // os últimos bytes do pedaço anterior, para achar o marcador entre dois pedaços
    for await (const pedaco of conteudo) {
      opcoes.sinal?.throwIfAborted();
      const janela = Buffer.concat([cauda, pedaco]);
      if (janela.includes(this.marcador)) return { veredito: 'infectado' };
      cauda = janela.subarray(Math.max(0, janela.length - (this.marcador.length - 1)));
    }
    return { veredito: 'limpo' };
  }

  async verificarSaude(): Promise<boolean> {
    return true;
  }
}
