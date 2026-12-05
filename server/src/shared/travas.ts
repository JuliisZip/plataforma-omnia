import type { Prisma } from '@prisma/client';

// Travas consultivas da fase 4, sempre na forma de dois inteiros: pg_advisory_xact_lock(classe, hashtext(texto)).
// pg_advisory_xact_lock devolve void, que $queryRaw não consegue desserializar: use SEMPRE $executeRaw.
// Colisão de hashtext só serializa sem prejuízo de correção.
//
// ORDEM DE CHAMADA RECOMENDADA (proposta, "Ordem de travas"), do mais externo para o mais interno, em todo caminho de escrita:
//   1. linha de `atividades` (FOR UPDATE em editar/enviar/reenviar; FOR SHARE em upload, PATCH e remoção de anexo);
//   2. travas consultivas, sempre depois da trava de `atividades`: 7411 (cota da instituição), 7412 (notificação de A2 por
//      atividade) e 7414 (conteúdo por hash). A 7414 é a primeira trava das três transações que a usam (conclusão do worker,
//      propagação e expurgo de falso positivo) e nelas vem antes das linhas de `anexo_objetos`; a 7413 (crédito de prazo,
//      chave fixa 0) é pega pelo worker antes de estender prazos;
//   3. linhas de `atividade_versoes` (G1 com FOR SHARE, ou UPDATE de status);
//   4. linhas de `anexo_objetos`, em ordem crescente de id (lotes pela função anexo_travar_lote).
// Não pegue uma trava de nível menor e depois uma de nível maior (por exemplo, `atividades` depois de `anexo_objetos`).
export const CLASSES_DE_TRAVA = {
  COTA_INSTITUICAO: 7411,
  NOTIFICACAO_ATIVIDADE: 7412,
  CREDITO_DE_PRAZO: 7413,
  CONTEUDO_POR_HASH: 7414,
} as const;

// Qualquer cliente de transação (tx de $transaction) ou o próprio cliente.
export type ExecutorDeTrava = Pick<Prisma.TransactionClient, '$executeRaw'>;

// Cota por instituição: pg_advisory_xact_lock(7411, hashtext(instituicao_id::text)).
export async function travarCotaDaInstituicao(tx: ExecutorDeTrava, instituicaoId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CLASSES_DE_TRAVA.COTA_INSTITUICAO}::int, hashtext(${instituicaoId}::text))`;
}

// Notificação de A2 por atividade: pg_advisory_xact_lock(7412, hashtext(atividade_id::text)).
export async function travarNotificacaoDaAtividade(tx: ExecutorDeTrava, atividadeId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CLASSES_DE_TRAVA.NOTIFICACAO_ATIVIDADE}::int, hashtext(${atividadeId}::text))`;
}

// Crédito de prazo da quarentena: pg_advisory_xact_lock(7413, 0).
export async function travarCreditoDePrazo(tx: ExecutorDeTrava): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CLASSES_DE_TRAVA.CREDITO_DE_PRAZO}::int, 0)`;
}

// Conteúdo por hash: pg_advisory_xact_lock(7414, hashtext(encode(sha256, 'hex'))). Aceita o SHA-256 como bytes (32) ou como
// texto hexadecimal (64 caracteres); as duas formas travam a mesma chave.
export async function travarConteudoPorHash(tx: ExecutorDeTrava, sha256: Uint8Array | string): Promise<void> {
  const hex = typeof sha256 === 'string' ? sha256.toLowerCase() : Buffer.from(sha256).toString('hex');
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('SHA-256 inválido: esperado 32 bytes ou 64 caracteres hexadecimais.');
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CLASSES_DE_TRAVA.CONTEUDO_POR_HASH}::int, hashtext(${hex}::text))`;
}
