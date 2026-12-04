import { ErroDeScannerIndisponivel, type OpcoesDeVerificacao, type ResultadoDoScanner, type ScannerDeArquivos } from '../src/shared/anexos/scanner.js';

export type ModoDoScanner = 'limpo' | 'infectado' | 'indisponivel' | 'lento';

// Scanner de teste, controlado pelo teste: responde limpo, infectado, indisponível ou lento (espera até ser liberado, até o
// tempo informado ou até o sinal de cancelamento). Registra as chamadas.
export class ScannerControlavel implements ScannerDeArquivos {
  modo: ModoDoScanner = 'limpo';
  saudavel = true;
  // No modo "lento": espera máxima em ms (padrão: indefinida, até liberar()).
  esperaMs: number | undefined;
  verificacoes = 0;
  verificacoesDeSaude = 0;
  // Resolvido quando uma verificação lenta começa a esperar (o teste sabe que o ciclo está "dentro" do scanner).
  aoComecarEspera: (() => void) | undefined;
  private liberacao: (() => void) | undefined;

  liberar(): void {
    this.liberacao?.();
  }

  async verificarSaude(): Promise<boolean> {
    this.verificacoesDeSaude++;
    return this.saudavel;
  }

  async verificarArquivo(conteudo: AsyncIterable<Uint8Array>, opcoes: OpcoesDeVerificacao = {}): Promise<ResultadoDoScanner> {
    this.verificacoes++;
    if (this.modo === 'indisponivel') throw new ErroDeScannerIndisponivel('simulado');
    for await (const _pedaco of conteudo) opcoes.sinal?.throwIfAborted(); // consome o conteúdo como um scanner real
    if (this.modo === 'lento') {
      await new Promise<void>((ok, falha) => {
        const fim = () => ok();
        this.liberacao = fim;
        const t = this.esperaMs === undefined ? undefined : setTimeout(fim, this.esperaMs);
        opcoes.sinal?.addEventListener('abort', () => {
          if (t) clearTimeout(t);
          falha(opcoes.sinal?.reason);
        }, { once: true });
        this.aoComecarEspera?.();
      });
      return { veredito: 'limpo' };
    }
    return { veredito: this.modo === 'infectado' ? 'infectado' : 'limpo' };
  }
}
