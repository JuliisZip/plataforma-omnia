import { performance } from 'node:perf_hooks';
import { configuracaoAssistente } from '../../../shared/assistente-config.js';
import { AppError } from '../../../shared/errors.js';
import { logger } from '../../../shared/logger.js';
import { z } from '../../../shared/validation.js';
import {
  ErroDeLimiteDoAssistente, FalhaDoAssistente, type DadosDeAuditoria, type PapelDoAssistente,
} from '../assistente.service.js';
import { analisarDadosPessoais } from '../filtro-dados-pessoais.js';
import { registrarUso, type EstadoDaJanela } from '../limite.js';
import { criarFonteOpenAlex, type FonteOpenAlex, type ReferenciaCientifica } from './openalex.js';
import { preverFonteExterna, type BloqueioDaFonteExterna } from './previa.js';

// Busca externa do assistente (fase 5, fatia 2): POST /api/biblioteca/assistente/externa. SÓ professor, SÓ por clique, SÓ com a flag
// ASSISTENTE_EXTERNO_ATIVO. Pipeline (a mesma ordem da busca interna, para o limite e a auditoria se comportarem igual):
//   1 validar   2 filtro de dados pessoais (inclui saúde de uma pessoa)   3 limite de uso por usuário (429 tem precedência)
//   4 bloqueios de contexto / nome provável / sem termos permitidos   5 derivar termos permitidos   6 OpenAlex   7 resposta + auditoria
// A auditoria reutiliza os valores que a restrição do banco já aceita (sem migração): atendida (houve referência), sem_resultado (zero
// referências, fonte indisponível, teto diário esgotado, termos insuficientes), recusada_dado_pessoal (dado pessoal ou contexto pessoal),
// limite_minuto / limite_dia (limite do usuário) e erro (falha inesperada). O MOTIVO da indisponibilidade vai só para o log do servidor,
// sem texto da consulta e sem os termos.

export type EstadoDaBuscaExterna = 'ok' | 'sem_resultado' | 'indisponivel' | 'limite_externo' | 'bloqueada';
export type MotivoDeBloqueioDaResposta = 'dados_pessoais' | BloqueioDaFonteExterna;
type JanelaPublica = Pick<EstadoDaJanela, 'limite' | 'restante' | 'reiniciaEmSegundos'>;

export interface RespostaDaBuscaExterna {
  estado: EstadoDaBuscaExterna;
  fonte: 'OpenAlex';
  termosEnviados: string[]; // exatamente o que foi (ou seria) enviado; vazio se bloqueada
  naoEnviados: number;
  referencias: ReferenciaCientifica[];
  bloqueio: MotivoDeBloqueioDaResposta | null;
  orientacao: string | null;
  limite: { minuto: JanelaPublica; dia: JanelaPublica };
}

export interface EntradaDaBuscaExterna {
  usuarioId: string;
  papel: PapelDoAssistente;
  busca: string;
}
export interface OpcoesDaBuscaExterna {
  agora?: Date; // só para teste (janelas do limite)
  fonte?: FonteOpenAlex; // só para teste
}

const ORIENTACAO: Record<MotivoDeBloqueioDaResposta, string | null> = {
  dados_pessoais: null, // a orientação vem do próprio filtro (cita só a categoria)
  contexto_pessoal: 'Sua busca parece falar de uma pessoa, turma ou escola. Nada foi enviado à fonte externa. Descreva só o tema de estudo.',
  nome_provavel: 'Sua busca pode conter um nome. Nada foi enviado à fonte externa. Descreva só o tema de estudo, sem nomes.',
  termos_insuficientes: 'Não encontrei palavras de tema que possam ser enviadas. Use palavras como disciplina, conteúdo ou metodologia.',
};

const esquemaDaEntrada = (maxCaracteres: number) => z.object({ busca: z.string().trim().min(1).max(maxCaracteres) }).strict();
export const validarCorpoDaBuscaExterna = (corpo: unknown) => esquemaDaEntrada(configuracaoAssistente().consultaMaxCaracteres).parse(corpo);

let fonteDoProcesso: FonteOpenAlex | undefined;
function fonteExterna(): FonteOpenAlex {
  const c = configuracaoAssistente();
  return (fonteDoProcesso ??= criarFonteOpenAlex({ timeoutMs: c.externoTimeoutMs, tetoDiario: c.externoTetoDiario }));
}
// Somente para testes: descarta a fonte do processo (cache, circuito e contador do dia).
export function reiniciarFonteExternaParaTeste(): void {
  fonteDoProcesso = undefined;
}

const publica = (j: EstadoDaJanela): JanelaPublica => ({ limite: j.limite, restante: j.restante, reiniciaEmSegundos: j.reiniciaEmSegundos });

export async function pesquisarNaFonteExterna(
  entrada: EntradaDaBuscaExterna,
  opcoes: OpcoesDaBuscaExterna = {},
): Promise<{ resposta: RespostaDaBuscaExterna; auditoria: DadosDeAuditoria }> {
  const config = configuracaoAssistente();
  if (entrada.papel !== 'professor') throw new AppError(403, 'FORBIDDEN', 'Perfil sem permissão.');

  const p = esquemaDaEntrada(config.consultaMaxCaracteres).parse({ busca: entrada.busca });
  const t0 = performance.now();
  const base = { usuarioId: entrada.usuarioId, papel: entrada.papel, tamanhoConsulta: [...p.busca].length };
  const duracao = () => Math.round(performance.now() - t0);

  const veredito = analisarDadosPessoais(p.busca);
  const uso = await registrarUso(entrada.usuarioId, { porMinuto: config.limitePorMinuto, porDia: config.limitePorDia }, opcoes.agora);
  if (!uso.permitido) {
    throw new ErroDeLimiteDoAssistente(uso.janela, uso.retryAfter, {
      ...base, resultado: uso.janela === 'minuto' ? 'limite_minuto' : 'limite_dia', nTermos: null, duracaoMs: duracao(), nInternos: 0, nExternos: 0, versaoSinonimosId: null,
    });
  }
  const limite = { minuto: publica(uso.minuto), dia: publica(uso.dia) };
  const resposta = (r: Pick<RespostaDaBuscaExterna, 'estado'> & Partial<RespostaDaBuscaExterna>): RespostaDaBuscaExterna => ({
    fonte: 'OpenAlex', termosEnviados: [], naoEnviados: 0, referencias: [], bloqueio: null, orientacao: null, limite, ...r,
  });

  try {
    if (veredito.recusa) {
      return {
        resposta: resposta({ estado: 'bloqueada', bloqueio: 'dados_pessoais', orientacao: veredito.recusa.orientacao }),
        auditoria: { ...base, resultado: 'recusada_dado_pessoal', nTermos: null, duracaoMs: duracao(), nInternos: 0, nExternos: 0, versaoSinonimosId: null },
      };
    }
    const previa = preverFonteExterna(p.busca);
    if (!previa.disponivel) {
      const motivo = previa.bloqueio!;
      return {
        resposta: resposta({ estado: 'bloqueada', bloqueio: motivo, orientacao: ORIENTACAO[motivo], naoEnviados: previa.naoEnviados }),
        auditoria: {
          ...base, resultado: motivo === 'termos_insuficientes' ? 'sem_resultado' : 'recusada_dado_pessoal', nTermos: 0, duracaoMs: duracao(),
          nInternos: 0, nExternos: 0, versaoSinonimosId: null,
        },
      };
    }
    const r = await (opcoes.fonte ?? fonteExterna()).buscar(previa.termos);
    const comum = { termosEnviados: previa.termos, naoEnviados: previa.naoEnviados };
    const auditoria = (resultado: DadosDeAuditoria['resultado'], n: number): DadosDeAuditoria => ({
      ...base, resultado, nTermos: previa.termos.length, duracaoMs: duracao(), nInternos: 0, nExternos: n, versaoSinonimosId: null,
    });
    // Só contagens e códigos no log: nunca texto da consulta nem os termos.
    logger.info({
      evento: 'assistente_externo', estado: r.estado, n: r.estado === 'ok' ? r.referencias.length : 0, doCache: 'doCache' in r ? r.doCache : false,
      motivo: r.estado === 'indisponivel' ? r.motivo : null, duracaoMs: duracao(),
    }, 'Busca externa do assistente');
    if (r.estado === 'ok') return { resposta: resposta({ ...comum, estado: 'ok', referencias: r.referencias }), auditoria: auditoria('atendida', r.referencias.length) };
    if (r.estado === 'sem_resultado') return { resposta: resposta({ ...comum, estado: 'sem_resultado' }), auditoria: auditoria('sem_resultado', 0) };
    if (r.estado === 'limite_diario') return { resposta: resposta({ ...comum, estado: 'limite_externo' }), auditoria: auditoria('sem_resultado', 0) };
    return { resposta: resposta({ ...comum, estado: 'indisponivel' }), auditoria: auditoria('sem_resultado', 0) };
  } catch (erro) {
    throw new FalhaDoAssistente(erro, { ...base, resultado: 'erro', nTermos: null, duracaoMs: duracao(), nInternos: 0, nExternos: 0, versaoSinonimosId: null });
  }
}
