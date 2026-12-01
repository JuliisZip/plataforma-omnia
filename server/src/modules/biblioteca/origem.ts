import type { Prisma } from '@prisma/client';

// O chamador já autorizou a leitura da atividade de destino.
export async function creditoDaCopia(tx: Prisma.TransactionClient, escola: string, atividade: string) {
  const [credito] = await tx.$queryRaw<
    { credito: string; origem_publica: string; versao_numero: number; adaptador: string }[]
  >`
 SELECT p.credito,p.origem_publica,p.versao_numero,u.nome AS adaptador FROM biblioteca_origens o
 JOIN biblioteca_publicacoes p ON p.id=o.publicacao_id
 JOIN vinculos_institucionais v ON v.instituicao_id=o.escola_destino AND v.id=o.vinculo_destino
 JOIN usuarios u ON u.id=v.usuario_id WHERE o.escola_destino=${escola}::uuid AND o.atividade_derivada=${atividade}::uuid`;
  return credito;
}
