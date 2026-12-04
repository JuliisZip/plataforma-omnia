import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

export type ClienteDeBanco = Pick<PrismaClient, '$transaction'>;

export interface ObjetoReivindicado {
  id: string;
  instituicaoId: string;
  mime: string;
  bytes: number;
  sha256: Buffer;
  // SHA-256 em hexadecimal minúsculo (a forma usada pelo armazenamento).
  sha256Hex: string;
  // Valor de `tentativas` depois desta reivindicação (já inclui a tentativa em curso).
  tentativas: number;
  leaseToken: string;
}

interface Linha {
  id: string;
  instituicao_id: string;
  mime: string;
  bytes: number;
  sha256: Uint8Array;
  tentativas: number;
}

// Reivindicar (proposta, "Worker de inspeção", passo 1), em transação curta: uma única instrução UPDATE com subconsulta
// FOR UPDATE SKIP LOCKED, que nunca devolve o mesmo objeto a dois workers. Lease de 10 minutos; `tentativas + 1`; só objetos com
// tentativas abaixo do limite configurado (padrão 5). Em relação ao texto da proposta, o RETURNING acrescenta `tentativas`,
// que o worker usa para saber se esta é a última tentativa.
export async function reivindicarObjeto(
  db: ClienteDeBanco,
  opcoes: { tentativasMax: number; leaseToken?: string },
): Promise<ObjetoReivindicado | undefined> {
  const leaseToken = opcoes.leaseToken ?? randomUUID();
  const linhas = await db.$transaction(async (tx) =>
    tx.$queryRaw<Linha[]>`
      UPDATE anexo_objetos o
         SET lease_token = ${leaseToken}::uuid, lease_ate = now() + interval '10 minutes', tentativas = tentativas + 1
       WHERE o.id = (SELECT id FROM anexo_objetos
                      WHERE estado = 'quarentena' AND (lease_ate IS NULL OR lease_ate < now()) AND tentativas < ${opcoes.tentativasMax}::int
                      ORDER BY prazo_inspecao
                      FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING id, instituicao_id, mime, bytes, sha256, tentativas`,
  );
  const l = linhas[0];
  if (!l) return undefined;
  const sha256 = Buffer.from(l.sha256);
  return {
    id: l.id,
    instituicaoId: l.instituicao_id,
    mime: l.mime,
    bytes: Number(l.bytes),
    sha256,
    sha256Hex: sha256.toString('hex'),
    tentativas: Number(l.tentativas),
    leaseToken,
  };
}
