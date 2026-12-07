import { db } from '../../shared/database.js';

// Expurgo do assistente de pesquisa (fase 5, fatia 1, plano seção 7; etapa E8). MANUAL: roda pelo script `npm run assistente:expurgo`,
// fora do processo HTTP e do worker de anexos, e não tem agendamento nesta fatia (ver docs/procedimento-expurgo-assistente.md).
//
// Duas regras:
//  - auditoria (assistente_auditoria) com mais de 180 dias: o gatilho da 13ª migração só permite apagar exatamente isso, com a mesma
//    expressão (ocorrida_em < now() - interval '180 days'); linhas mais novas continuam protegidas contra DELETE direto;
//  - uso (assistente_uso) com mais de 7 dias (a tabela não tem gatilho): início da janela anterior a now() - 7 dias.
//
// Como apaga: em LOTES (padrão 5.000 linhas por instrução, cada lote em uma transação própria), com FOR UPDATE SKIP LOCKED e lock_timeout
// curto. Idempotente: repetir não apaga nada além do que já era antigo. Seguro com duas execuções ao mesmo tempo: cada linha é apagada por
// uma só delas (a outra a pula) e, ao fim, não resta linha antiga. NUNCA lê nem devolve conteúdo: os DELETE não devolvem linhas e o resultado
// são só contagens.

export const AUDITORIA_RETENCAO_DIAS = 180; // fixos no gatilho: não é configuração
export const USO_RETENCAO_DIAS = 7;
export const LOTE_PADRAO = 5000;
export const LOCK_TIMEOUT = '2s';

export interface ResultadoDoExpurgo {
  auditoriaApagada: number;
  usoApagado: number;
  lotes: number; // lotes executados (inclusive o último, que apagou menos que o tamanho do lote)
}

const TX = { maxWait: 10_000, timeout: 60_000 };

async function lotesDe(apagar: (lote: number) => Promise<number>, lote: number): Promise<{ total: number; lotes: number }> {
  let total = 0;
  let lotes = 0;
  for (;;) {
    const n = await apagar(lote);
    lotes++;
    total += n;
    if (n < lote) return { total, lotes };
  }
}

export async function expurgarAssistente(opcoes: { lote?: number } = {}): Promise<ResultadoDoExpurgo> {
  const lote = opcoes.lote ?? LOTE_PADRAO;
  if (!Number.isInteger(lote) || lote < 1 || lote > 100_000) throw new RangeError('Tamanho de lote inválido.');
  const auditoria = await lotesDe(
    (n) =>
      db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
        return tx.$executeRaw`
          DELETE FROM public.assistente_auditoria
           WHERE id IN (SELECT id FROM public.assistente_auditoria
                         WHERE ocorrida_em < now() - interval '180 days'
                         ORDER BY ocorrida_em, id LIMIT ${n} FOR UPDATE SKIP LOCKED)`;
      }, TX),
    lote,
  );
  const uso = await lotesDe(
    (n) =>
      db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
        return tx.$executeRaw`
          DELETE FROM public.assistente_uso
           WHERE ctid IN (SELECT ctid FROM public.assistente_uso
                           WHERE inicio < now() - interval '7 days'
                           ORDER BY inicio LIMIT ${n} FOR UPDATE SKIP LOCKED)`;
      }, TX),
    lote,
  );
  return { auditoriaApagada: auditoria.total, usoApagado: uso.total, lotes: auditoria.lotes + uso.lotes };
}
