import { configuracaoAnexos } from '../anexos-config.js';
import { ArmazenamentoEmDisco, type ArmazenamentoPrivado } from './armazenamento.js';

// Armazenamento privado único do processo da API, criado na primeira necessidade a partir de ANEXOS_RAIZ_PRIVADA. Sem a raiz,
// as rotas de anexos falham como erro interno (500) em vez de gravar em um lugar não previsto.
let instancia: Promise<ArmazenamentoPrivado> | undefined;

export function armazenamentoPrivado(): Promise<ArmazenamentoPrivado> {
  instancia ??= (async () => {
    const raiz = configuracaoAnexos().raizPrivada;
    if (!raiz) throw new Error('ANEXOS_RAIZ_PRIVADA não configurada.');
    return ArmazenamentoEmDisco.criar(raiz);
  })();
  instancia.catch(() => {
    instancia = undefined; // permite nova tentativa depois de corrigir a configuração
  });
  return instancia;
}

// Somente para testes: usa um armazenamento já criado (por exemplo, sobre uma raiz efêmera).
export function definirArmazenamentoParaTeste(armazenamento: ArmazenamentoPrivado | undefined): void {
  instancia = armazenamento ? Promise.resolve(armazenamento) : undefined;
}
