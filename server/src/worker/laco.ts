import { executarCiclo, type DependenciasDoCiclo, type ResultadoDoCiclo } from './ciclo.js';
import { recuoExponencial } from './recuperar.js';
import { codigoSeguroDe, registrarAviso, registrarInfo } from './registro.js';

export interface OpcoesDoLaco {
  // Pedido de encerramento: o ciclo em andamento termina (não é interrompido) e o laço sai em seguida.
  sinal: AbortSignal;
  // Espera quando a fila está vazia.
  intervaloMs: number;
  recuoBaseMs: number;
  recuoMaxMs: number;
  // Observador opcional (testes e métricas): chamado depois de cada ciclo.
  aoTerminarCiclo?: ((r: ResultadoDoCiclo) => void) | undefined;
}

// Espera que acorda no cancelamento.
function dormir(ms: number, sinal: AbortSignal): Promise<void> {
  return new Promise((ok) => {
    if (sinal.aborted) return ok();
    const t = setTimeout(() => {
      sinal.removeEventListener('abort', acordar);
      ok();
    }, ms);
    const acordar = () => {
      clearTimeout(t);
      ok();
    };
    sinal.addEventListener('abort', acordar, { once: true });
  });
}

// Laço fino sobre executarCiclo, com encerramento ordenado. Sem trabalho, espera o intervalo; com o scanner indisponível ou
// erro inesperado (banco fora do ar), espera com recuo exponencial; com trabalho, segue direto para o próximo.
export async function executarLaco(deps: DependenciasDoCiclo, opcoes: OpcoesDoLaco): Promise<void> {
  let falhas = 0;
  registrarInfo({ operacao: 'worker_laco', resultado: 'iniciado' });
  while (!opcoes.sinal.aborted) {
    let r: ResultadoDoCiclo;
    try {
      r = await executarCiclo(deps, { recuoDoScannerMs: recuoExponencial(opcoes.recuoBaseMs, opcoes.recuoMaxMs, falhas) });
    } catch (e) {
      // Erro inesperado (por exemplo, o banco): o laço não morre; espera com recuo e tenta de novo.
      registrarAviso({ operacao: 'worker_laco', resultado: 'ciclo_falhou', codigo: codigoSeguroDe(e) });
      await dormir(recuoExponencial(opcoes.recuoBaseMs, opcoes.recuoMaxMs, falhas), opcoes.sinal);
      falhas++;
      continue;
    }
    opcoes.aoTerminarCiclo?.(r);
    if (r.resultado === 'scanner_indisponivel') {
      await dormir(recuoExponencial(opcoes.recuoBaseMs, opcoes.recuoMaxMs, falhas), opcoes.sinal);
      falhas++;
      continue;
    }
    falhas = 0;
    if (r.resultado === 'ocioso') await dormir(opcoes.intervaloMs, opcoes.sinal);
  }
  registrarInfo({ operacao: 'worker_laco', resultado: 'encerrado' });
}
