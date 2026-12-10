import { performance } from 'node:perf_hooks';
import type { Prisma } from '@prisma/client';
import { configuracaoAssistente } from '../../shared/assistente-config.js';
import { db } from '../../shared/database.js';
import { AppError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { z } from '../../shared/validation.js';
import { analisarDadosPessoais, avisoNomeProvavel } from './filtro-dados-pessoais.js';
import { preverFonteExterna, type PreviaDaFonteExterna } from './fonte-externa/previa.js';
import { registrarUso, type EstadoDaJanela, type JanelaLimite } from './limite.js';
import { pesquisarPorUnidades, termosNaoEncontrados } from './pesquisa-unidades.js';
import { inferirDisciplinaNivel, type FiltroInferivel } from './regras-disciplina-nivel.js';
import { comNormalizacao, valoresPublicados } from './valores-publicados.js';

// Orquestrador do assistente de pesquisa (fase 5, fatia 1, E7a). SERVIÇO, sem rota HTTP, sem flag de 404 e sem tela: a rota (E7b) chama
// pesquisarComAssistente(), envia a resposta e SÓ DEPOIS chama registrarAuditoria() com o objeto de auditoria que o serviço devolveu
// (ou que vai dentro do erro, nos casos de limite e de falha). Pipeline do plano (seção 2), nesta ordem:
//   1 validar (tamanho: erro 400 ANTES do filtro; não é auditado)
//   2 filtro de dados pessoais (em memória, só DECIDE: recusa ou não)
//   3 limite de uso (incrementa SEMPRE, também para a consulta que será recusada; acima do limite: 429, que tem precedência)
//   3b se o filtro decidiu recusar: resposta `recusada` (200)
//   4 disciplina e nível por regras   5 expansão por sinônimos   6 busca por unidades   7 montagem da resposta
//   8 auditoria (função à parte, chamada pela rota depois de res.json)
// A auditoria NUNCA leva texto livre: só papel, usuário, resultado, tamanho da consulta (número), unidades, duração, contagens e versão.

export type PapelDoAssistente = 'professor' | 'aluno';
export type ResultadoDeAuditoria = 'atendida' | 'sem_resultado' | 'recusada_dado_pessoal' | 'limite_minuto' | 'limite_dia' | 'erro';

export interface EntradaDoAssistente {
  usuarioId: string;
  papel: PapelDoAssistente;
  escola: string; // X-Instituicao-Id (só serve ao campo pode_retirar); '' quando ausente
  busca: string;
  disciplina?: string;
  nivel?: string;
  pagina?: number;
  semFiltrosInferidos?: readonly FiltroInferivel[];
}

// Os mesmos fragmentos SQL que a rota de pesquisa usa (campos devolvidos e regra de visibilidade): a rota os passa, para a visibilidade do
// assistente ser, por construção, a da busca atual (retirada, suspensão e vínculo continuam bloqueando).
export interface ContextoDeBusca {
  campos: Prisma.Sql;
  ativo: Prisma.Sql;
}

export interface OpcoesDoServico {
  agora?: Date; // só para teste: instante usado nas janelas do limite (o padrão é o relógio do banco)
  // Só para MEDIÇÃO: false desliga o contorno do filtro inferido, para comparar com e sem ele. Em produção vale sempre o padrão (ligado).
  contornarFiltroInferido?: boolean;
}

export interface DadosDeAuditoria {
  usuarioId: string;
  papel: PapelDoAssistente;
  resultado: ResultadoDeAuditoria;
  tamanhoConsulta: number | null;
  nTermos: number | null;
  duracaoMs: number | null;
  nInternos: number;
  nExternos: number;
  versaoSinonimosId: string | null;
}

export interface RespostaDoAssistente {
  estado: 'interno' | 'externo' | 'vazio' | 'reformular' | 'recusada';
  internos: unknown[];
  externos: unknown[];
  // Fatia 2: SÓ para professor e SÓ com ASSISTENTE_EXTERNO_ATIVO ligada (senão o campo não existe e a resposta é idêntica à da fatia 1).
  // Mostra quais termos filtrados seriam enviados à fonte externa se o professor clicar em buscar; nenhuma chamada de rede acontece aqui.
  fonteExterna?: PreviaDaFonteExterna;
  assistente: {
    textoUsado: string;
    filtrosInferidos: { disciplina: string | null; nivel: string | null };
    // true quando os filtros INFERIDOS esvaziaram a busca interna e ela foi repetida SEM eles (os explícitos continuam valendo):
    // `filtrosInferidos` mostra o que o assistente deduziu, mas esses filtros NÃO foram aplicados ao resultado.
    filtrosRelaxados: boolean;
    termosNaoEncontrados: string[];
    dadosPessoais: { recusa: { categoria: string; orientacao: string } | null; avisoNomeProvavel: boolean };
    sinonimos: { versao: number | null; termosAcrescentados: number; truncado: boolean };
    limite: { minuto: JanelaPublica; dia: JanelaPublica };
  };
}
type JanelaPublica = Pick<EstadoDaJanela, 'limite' | 'restante' | 'reiniciaEmSegundos'>;

export interface ResultadoDoServico {
  resposta: RespostaDoAssistente;
  auditoria: DadosDeAuditoria;
}

// 429 RATE_LIMITED. A rota usa `retryAfter` no cabeçalho Retry-After; o corpo traz `janela` e `retryAfter` (extras do AppError).
export class ErroDeLimiteDoAssistente extends AppError {
  constructor(public janela: JanelaLimite, public retryAfter: number, public auditoria: DadosDeAuditoria) {
    super(429, 'RATE_LIMITED', `Você chegou ao limite de buscas por ${janela === 'minuto' ? 'minuto' : 'dia'}. Tente de novo em ${retryAfter} segundos.`, { janela, retryAfter });
  }
}

// Falha inesperada DEPOIS do limite: a rota grava a linha `erro` (de `auditoria`) e deixa o tratador de erros responder 500 genérico.
// A mensagem é fixa (nunca traz texto da consulta); a causa original fica em `causa` só para o log do servidor.
export class FalhaDoAssistente extends Error {
  constructor(public causa: unknown, public auditoria: DadosDeAuditoria) {
    super('Falha no assistente de pesquisa');
    this.name = 'FalhaDoAssistente';
  }
}

const esquemaDaEntrada = (maxCaracteres: number) =>
  z
    .object({
      busca: z.string().trim().min(1).max(maxCaracteres),
      disciplina: z.string().max(100).optional(),
      nivel: z.string().max(80).optional(),
      pagina: z.number().int().min(1).max(10000).default(1),
      semFiltrosInferidos: z.array(z.enum(['disciplina', 'nivel'])).max(2).default([]),
    })
    .strict();

// Validação do CORPO da requisição (estrito: campo extra, tipo errado, busca vazia ou acima do tamanho viram 400, sem auditoria). A rota chama
// esta função; pesquisarComAssistente() valida de novo o que recebe.
export const validarCorpoDoAssistente = (corpo: unknown) => esquemaDaEntrada(configuracaoAssistente().consultaMaxCaracteres).parse(corpo);

const publica = (j: EstadoDaJanela): JanelaPublica => ({ limite: j.limite, restante: j.restante, reiniciaEmSegundos: j.reiniciaEmSegundos });
const palavrasDoAviso = (texto: string): string[] =>
  (texto.normalize('NFC').match(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu) ?? []).map((p) => p.toLocaleLowerCase('pt-BR'));

export async function pesquisarComAssistente(
  entrada: EntradaDoAssistente,
  contexto: ContextoDeBusca,
  opcoes: OpcoesDoServico = {},
): Promise<ResultadoDoServico> {
  const config = configuracaoAssistente();
  if (entrada.papel !== 'professor' && entrada.papel !== 'aluno') throw new AppError(403, 'FORBIDDEN', 'Acesso negado.');

  // 1) Validação: tamanho e formato ANTES de qualquer filtro. Erro de validação (400) não é auditado.
  const p = esquemaDaEntrada(config.consultaMaxCaracteres).parse({
    busca: entrada.busca, disciplina: entrada.disciplina, nivel: entrada.nivel, pagina: entrada.pagina, semFiltrosInferidos: entrada.semFiltrosInferidos,
  });
  const t0 = performance.now();
  const tamanhoConsulta = [...p.busca].length;
  const base = { usuarioId: entrada.usuarioId, papel: entrada.papel, tamanhoConsulta };
  const duracao = () => Math.round(performance.now() - t0);

  // 2) Filtro de dados pessoais: só decide. O aviso de nome próprio, que precisa das palavras ignoradas do banco, vem depois do limite.
  const veredito = analisarDadosPessoais(p.busca);

  // 3) Limite de uso: conta SEMPRE, inclusive a consulta que será recusada; acima do limite, 429 (precedência sobre a recusa).
  const uso = await registrarUso(entrada.usuarioId, { porMinuto: config.limitePorMinuto, porDia: config.limitePorDia }, opcoes.agora);
  if (!uso.permitido) {
    throw new ErroDeLimiteDoAssistente(uso.janela, uso.retryAfter, {
      ...base, resultado: uso.janela === 'minuto' ? 'limite_minuto' : 'limite_dia', nTermos: null, duracaoMs: duracao(), nInternos: 0, nExternos: 0, versaoSinonimosId: null,
    });
  }
  const limite = { minuto: publica(uso.minuto), dia: publica(uso.dia) };

  try {
    // 3b) Recusa: resposta 200 com a categoria e a orientação, nunca o trecho.
    if (veredito.recusa) {
      return {
        resposta: {
          estado: 'recusada', internos: [], externos: [],
          assistente: {
            textoUsado: '', filtrosInferidos: { disciplina: null, nivel: null }, filtrosRelaxados: false, termosNaoEncontrados: [],
            dadosPessoais: { recusa: veredito.recusa, avisoNomeProvavel: false },
            sinonimos: { versao: null, termosAcrescentados: 0, truncado: false }, limite,
          },
        },
        auditoria: { ...base, resultado: 'recusada_dado_pessoal', nTermos: null, duracaoMs: duracao(), nInternos: 0, nExternos: 0, versaoSinonimosId: null },
      };
    }

    // 4) Disciplina e nível, e o aviso de nome próprio: ambos precisam da normalização do banco (uma só ida) e dos valores publicados.
    const valores = await valoresPublicados(contexto.ativo);
    const { inferido, aviso } = await comNormalizacao(
      (dobrar) => ({
        inferido: inferirDisciplinaNivel(p.busca, { disciplinas: valores.disciplinas, niveis: valores.niveis }, {
          dobrar, explicitos: { disciplina: p.disciplina, nivel: p.nivel }, semFiltrosInferidos: p.semFiltrosInferidos,
        }),
        aviso: avisoNomeProvavel(p.busca, valores.ignoradas, dobrar),
      }),
      valores.normalizadas,
      palavrasDoAviso(p.busca), // o aviso sai cedo ao achar um nome: pede-se a forma dobrada de todas as palavras de uma vez
    );
    const filtrosInferidos = inferido.filtrosInferidos;
    const previaExterna = config.externoAtivo && entrada.papel === 'professor' ? preverFonteExterna(p.busca) : undefined;
    const montar = (r: Omit<RespostaDoAssistente, 'assistente'> & { assistente: Pick<RespostaDoAssistente['assistente'], 'termosNaoEncontrados' | 'sinonimos'> & { filtrosRelaxados?: boolean } }): RespostaDoAssistente => ({
      estado: r.estado, internos: r.internos, externos: r.externos,
      ...(previaExterna ? { fonteExterna: previaExterna } : {}),
      assistente: {
        textoUsado: inferido.texto, filtrosInferidos, filtrosRelaxados: r.assistente.filtrosRelaxados ?? false, termosNaoEncontrados: r.assistente.termosNaoEncontrados,
        dadosPessoais: { recusa: null, avisoNomeProvavel: aviso }, sinonimos: r.assistente.sinonimos, limite,
      },
    });

    // Sem tema depois de retirar disciplina e nível ("matemática 6º ano"): reformular, com os filtros inferidos visíveis.
    if (inferido.semTema) {
      return {
        resposta: montar({ estado: 'reformular', internos: [], externos: [], assistente: { termosNaoEncontrados: [], sinonimos: { versao: null, termosAcrescentados: 0, truncado: false } } }),
        auditoria: { ...base, resultado: 'sem_resultado', nTermos: 0, duracaoMs: duracao(), nInternos: 0, nExternos: 0, versaoSinonimosId: null },
      };
    }

    // 5 e 6) Expansão por sinônimos e busca por unidades. Filtro explícito vence o inferido.
    const buscar = (disciplina: string | undefined, nivel: string | undefined, semExterno: boolean) =>
      pesquisarPorUnidades(inferido.texto, disciplina, nivel, p.pagina, false, entrada.usuarioId, entrada.escola, contexto.campos, contexto.ativo, {
        expansaoMax: config.expansaoMaxTermos, semExterno,
      });
    const comInferidos = { disciplina: p.disciplina ?? filtrosInferidos.disciplina ?? undefined, nivel: p.nivel ?? filtrosInferidos.nivel ?? undefined };
    let filtrosRelaxados = false;
    let r;
    if ((filtrosInferidos.disciplina === null && filtrosInferidos.nivel === null) || opcoes.contornarFiltroInferido === false) {
      r = await buscar(comInferidos.disciplina, comInferidos.nivel, false); // sem filtro inferido: nada muda
    } else {
      // Contorno do filtro inferido: se a busca INTERNA com o filtro deduzido devolve zero, repete-se a interna SEM os filtros inferidos
      // (os explícitos continuam valendo) ANTES de consultar o catálogo externo. Uma consulta do usuário continua sendo UM incremento do
      // limite e UMA linha de auditoria: o contorno é interno ao serviço.
      r = await buscar(comInferidos.disciplina, comInferidos.nivel, true);
      if (r.estado === 'vazio') {
        const relaxada = await buscar(p.disciplina, p.nivel, true);
        if (relaxada.estado === 'interno') {
          r = relaxada;
          filtrosRelaxados = true;
        } else {
          r = await buscar(comInferidos.disciplina, comInferidos.nivel, false); // fluxo normal: catálogo externo com os filtros inferidos
        }
      }
    }

    // 7) Montagem da resposta.
    const naoEncontrados = r.estado === 'reformular' ? [] : await termosNaoEncontrados(r.detalhes, contexto.ativo, 12);
    const resposta = montar({
      estado: r.estado as RespostaDoAssistente['estado'], internos: r.internos, externos: r.externos,
      assistente: {
        termosNaoEncontrados: naoEncontrados, filtrosRelaxados,
        sinonimos: { versao: r.sinonimos?.numero ?? null, termosAcrescentados: r.sinonimos?.acrescentados ?? 0, truncado: r.sinonimos?.truncado ?? false },
      },
    });
    return {
      resposta,
      auditoria: {
        ...base, resultado: r.estado === 'interno' || r.estado === 'externo' ? 'atendida' : 'sem_resultado', nTermos: r.unidades, duracaoMs: duracao(),
        nInternos: r.internos.length, nExternos: r.externos.length, versaoSinonimosId: r.sinonimos?.versaoId ?? null,
      },
    };
  } catch (erro) {
    // Exceção depois do limite: a linha `erro` leva só papel, usuário, tamanho e duração (nada do texto).
    throw new FalhaDoAssistente(erro, { ...base, resultado: 'erro', nTermos: null, duracaoMs: duracao(), nInternos: 0, nExternos: 0, versaoSinonimosId: null });
  }
}

// 8) Grava UMA linha de auditoria. A rota a chama DEPOIS de res.json(), sem esperar por ela. Nunca lança: falha ao gravar vira um registro de
// erro no log, sem texto da consulta, e a resposta já enviada não é afetada.
export async function registrarAuditoria(d: DadosDeAuditoria): Promise<void> {
  try {
    await db.$executeRaw`
      INSERT INTO public.assistente_auditoria (usuario_id, papel, resultado, tamanho_consulta, n_termos, duracao_ms, n_internos, n_externos, versao_sinonimos_id)
      VALUES (${d.usuarioId}::uuid, ${d.papel}, ${d.resultado}, ${d.tamanhoConsulta}::int, ${d.nTermos}::int, ${d.duracaoMs}::int, ${d.nInternos}::int, ${d.nExternos}::int, ${d.versaoSinonimosId}::uuid)`;
  } catch (e) {
    logger.error({ erro: e instanceof Error ? e.name : 'desconhecido', resultado: d.resultado }, 'Falha ao gravar a auditoria do assistente');
  }
}
