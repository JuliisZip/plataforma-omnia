import { db } from '../../shared/database.js';

// Limite de uso do assistente de pesquisa (fase 5, fatia 1, plano seção 5). Duas janelas por usuário em public.assistente_uso:
// 'minuto' e 'dia'. O incremento é UMA instrução por janela, atômica, sem ler antes de gravar (INSERT ... ON CONFLICT DO UPDATE).
//
//  - O começo da janela é calculado NA PRÓPRIA instrução, com o relógio do banco (um só relógio para todas as instâncias do
//    servidor): minuto = date_trunc('minute', now()); dia = meia-noite no fuso FUSO_DO_ASSISTENTE. O fuso é constante do código.
//  - Ordem: primeiro o minuto; se estourar, devolve o bloqueio do minuto SEM tocar no dia. Passando, incrementa o dia.
//  - A instrução não tem condição de limite: a contagem registra também as tentativas acima do limite. O limite é comparado aqui.
//  - Quem chama deve incrementar SEMPRE, também para a consulta que será recusada (a recusa conta no limite).
//  - `agora` existe só para teste (virada de minuto e de dia). Em produção não se passa: vale o relógio do banco.

export const FUSO_DO_ASSISTENTE = 'America/Sao_Paulo';

export type JanelaLimite = 'minuto' | 'dia';

export interface LimitesDeUso {
  porMinuto: number;
  porDia: number;
}

export interface EstadoDaJanela {
  limite: number;
  contagem: number; // inclui as tentativas acima do limite
  restante: number; // nunca negativo
  reiniciaEmSegundos: number; // inteiro, no mínimo 1
}

export type ResultadoDoLimite =
  | { permitido: true; minuto: EstadoDaJanela; dia: EstadoDaJanela }
  // Bloqueio no minuto: o dia não foi tocado (dia = null). Bloqueio no dia: o minuto já foi contado.
  | { permitido: false; janela: JanelaLimite; retryAfter: number; minuto: EstadoDaJanela; dia: EstadoDaJanela | null };

interface LinhaIncremento {
  contagem: number;
  reinicia_em: number;
}

async function incrementarMinuto(usuarioId: string, agora: Date | null): Promise<LinhaIncremento> {
  const linhas = await db.$queryRaw<LinhaIncremento[]>`
    WITH ref AS (SELECT COALESCE(${agora}::timestamptz, now()) AS t),
    j AS (SELECT t, date_trunc('minute', t) AS inicio, date_trunc('minute', t) + interval '1 minute' AS fim FROM ref)
    INSERT INTO public.assistente_uso AS u (usuario_id, janela, inicio, contagem)
    SELECT ${usuarioId}::uuid, 'minuto', inicio, 1 FROM j
    ON CONFLICT (usuario_id, janela, inicio) DO UPDATE SET contagem = u.contagem + 1
    RETURNING u.contagem::int AS contagem,
              GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((SELECT fim FROM j) - (SELECT t FROM ref)))))::int AS reinicia_em`;
  return linhas[0]!;
}

async function incrementarDia(usuarioId: string, agora: Date | null): Promise<LinhaIncremento> {
  const linhas = await db.$queryRaw<LinhaIncremento[]>`
    WITH ref AS (SELECT COALESCE(${agora}::timestamptz, now()) AS t),
    j AS (
      SELECT t,
             date_trunc('day', t AT TIME ZONE ${FUSO_DO_ASSISTENTE}::text) AT TIME ZONE ${FUSO_DO_ASSISTENTE}::text AS inicio,
             (date_trunc('day', t AT TIME ZONE ${FUSO_DO_ASSISTENTE}::text) + interval '1 day') AT TIME ZONE ${FUSO_DO_ASSISTENTE}::text AS fim
        FROM ref)
    INSERT INTO public.assistente_uso AS u (usuario_id, janela, inicio, contagem)
    SELECT ${usuarioId}::uuid, 'dia', inicio, 1 FROM j
    ON CONFLICT (usuario_id, janela, inicio) DO UPDATE SET contagem = u.contagem + 1
    RETURNING u.contagem::int AS contagem,
              GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((SELECT fim FROM j) - (SELECT t FROM ref)))))::int AS reinicia_em`;
  return linhas[0]!;
}

const estado = (limite: number, l: LinhaIncremento): EstadoDaJanela => ({
  limite,
  contagem: l.contagem,
  restante: Math.max(0, limite - l.contagem),
  reiniciaEmSegundos: l.reinicia_em,
});

export async function registrarUso(usuarioId: string, limites: LimitesDeUso, agora?: Date): Promise<ResultadoDoLimite> {
  const ref = agora ?? null;
  const minuto = estado(limites.porMinuto, await incrementarMinuto(usuarioId, ref));
  if (minuto.contagem > limites.porMinuto) return { permitido: false, janela: 'minuto', retryAfter: minuto.reiniciaEmSegundos, minuto, dia: null };

  const dia = estado(limites.porDia, await incrementarDia(usuarioId, ref));
  if (dia.contagem > limites.porDia) return { permitido: false, janela: 'dia', retryAfter: dia.reiniciaEmSegundos, minuto, dia };

  return { permitido: true, minuto, dia };
}
