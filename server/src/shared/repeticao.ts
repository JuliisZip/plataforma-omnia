import { logger } from './logger.js';
import { sqlstateDe } from './erros-banco.js';

export interface OpcoesRepeticao {
  // Nome fixo da operação, sem identificadores de pessoas. Entra no log do evento.
  operacao: string;
  // A operação só é repetida quando declarada segura: todos os efeitos estão dentro da transação e a segunda
  // tentativa reavalia o estado (ver "Repetição em deadlock" na proposta). Sem isso, executa uma única vez.
  segura: boolean;
}

// Executa a transação interativa INTEIRA (fn deve abrir o $transaction) no máximo uma vez a mais, e só em 40P01.
// Efeitos fora do banco (arquivos, scanner) não podem estar dentro de fn. Na segunda falha repassa o erro original,
// que o tratamento central transforma em 503 CONFLITO_TEMPORARIO com Retry-After. Não usar em POST /api/aplicacoes.
export async function comRepeticaoEm40P01<T>(opcoes: OpcoesRepeticao, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (erro) {
    if (!opcoes.segura || sqlstateDe(erro) !== '40P01') throw erro;
    logger.warn({ evento: 'deadlock_repetido', operacao: opcoes.operacao }, 'Deadlock detectado; repetindo a transação inteira uma vez');
  }
  try {
    return await fn();
  } catch (erro) {
    if (sqlstateDe(erro) === '40P01') logger.warn({ evento: 'deadlock_persistente', operacao: opcoes.operacao }, 'Deadlock persistente após a repetição');
    throw erro;
  }
}
