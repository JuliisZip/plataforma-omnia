import type { ClienteDeBanco } from './reivindicar.js';

// Recuo exponencial com teto: base, 2×base, 4×base… até o máximo.
export function recuoExponencial(baseMs: number, maxMs: number, falhasSeguidas: number): number {
  const n = Math.max(0, Math.floor(falhasSeguidas));
  return Math.min(maxMs, baseMs * 2 ** Math.min(n, 30));
}

export interface OpcoesDeDevolucao {
  // true: scanner indisponível, que não é culpa do arquivo (tentativas - 1). false: erro do arquivo (a tentativa fica contada).
  devolverTentativa: boolean;
  // Quanto tempo o objeto fica fora da fila (recuo): a lease é mantida até lá, com o mesmo token.
  esperaMs: number;
}

// Devolve a lease (proposta, "Regras de recuperação"), em transação curta de uma instrução. Só age se a lease ainda é deste
// worker e o objeto continua em quarentena (G2 só permite mudar lease, tentativas e prazo nesse estado). O objeto NUNCA é
// liberado por aqui: sem veredito ele continua em quarentena (falha fechada).
// Devolve false quando a lease já não era deste worker.
export async function devolverLease(db: ClienteDeBanco, objeto: { id: string; leaseToken: string }, opcoes: OpcoesDeDevolucao): Promise<boolean> {
  const segundos = Math.max(0, opcoes.esperaMs) / 1000;
  const desconto = opcoes.devolverTentativa ? 1 : 0;
  const linhas = await db.$transaction(async (tx) =>
    tx.$executeRaw`
      UPDATE anexo_objetos
         SET tentativas = greatest(tentativas - ${desconto}::int, 0),
             lease_ate = now() + make_interval(secs => ${segundos}::double precision)
       WHERE id = ${objeto.id}::uuid AND lease_token = ${objeto.leaseToken}::uuid AND estado = 'quarentena'`,
  );
  return linhas > 0;
}
