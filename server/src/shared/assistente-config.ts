import { z } from './validation.js';

// Configuração tipada do assistente de pesquisa (fase 5, fatia 1), lida de variáveis de ambiente, no padrão de anexos-config.ts.
// Os valores abaixo são PROVISÓRIOS: serão revistos depois da primeira medição de uso. A retenção da auditoria não é variável:
// são 180 dias fixos no gatilho da 13ª migração.
//
//  - ASSISTENTE_ATIVO liga só a rota nova do assistente (desligada, a rota devolve 404); a busca atual não depende dela;
//  - o limite por minuto não pode passar do limite por dia;
//  - a consulta aceita no máximo 200 caracteres, o mesmo teto de POST /api/biblioteca/pesquisa;
//  - os tetos de sinônimos (termos por grupo e termos acrescentados por consulta) controlam o custo da expansão.
//
// Fatia 2 (busca externa na OpenAlex, SÓ professor, por clique): ASSISTENTE_EXTERNO_ATIVO (padrão false; só vale com ASSISTENTE_ATIVO),
// ASSISTENTE_EXTERNO_TETO_DIARIO (teto GLOBAL de chamadas de saída por dia UTC; contador em memória, zera quando o serviço reinicia: no plano
// gratuito do Render isso acontece a cada suspensão) e ASSISTENTE_EXTERNO_TIMEOUT_MS. A chave OPENALEX_API_KEY NÃO passa por aqui: é lida só
// na hora da chamada (fonte-externa/openalex.ts) e nunca é registrada. Sem chave o orçamento diário da OpenAlex é cerca de 10 vezes menor
// (docs da etapa 551): por isso o teto padrão é 80 sem chave e 600 com chave.
export const PADROES_ASSISTENTE = {
  ativo: false,
  limitePorMinuto: 20,
  limitePorDia: 300,
  consultaMaxCaracteres: 200,
  sinonimosMaxPorGrupo: 8,
  expansaoMaxTermos: 12,
  externoAtivo: false,
  externoTimeoutMs: 4000,
  externoTetoDiarioSemChave: 80,
  externoTetoDiarioComChave: 600,
} as const;

// Variável vazia (como no .env.example) equivale a ausente.
const opcional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema);
const inteiro = (min: number, max: number, padrao: number) => opcional(z.coerce.number().int().min(min).max(max).default(padrao));
// Só estas quatro formas valem como booleano; qualquer outro texto (por exemplo "sim") é recusado.
const booleano = (padrao: boolean) =>
  opcional(
    z
      .preprocess((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v), z.enum(['true', 'false', '1', '0']))
      .transform((v) => v === 'true' || v === '1')
      .default(padrao),
  );

const esquema = z
  .object({
    ASSISTENTE_ATIVO: booleano(PADROES_ASSISTENTE.ativo),
    ASSISTENTE_LIMITE_POR_MINUTO: inteiro(1, 600, PADROES_ASSISTENTE.limitePorMinuto),
    ASSISTENTE_LIMITE_POR_DIA: inteiro(1, 100_000, PADROES_ASSISTENTE.limitePorDia),
    ASSISTENTE_CONSULTA_MAX_CARACTERES: inteiro(10, 200, PADROES_ASSISTENTE.consultaMaxCaracteres),
    ASSISTENTE_SINONIMOS_MAX_POR_GRUPO: inteiro(2, 20, PADROES_ASSISTENTE.sinonimosMaxPorGrupo),
    ASSISTENTE_EXPANSAO_MAX_TERMOS: inteiro(1, 50, PADROES_ASSISTENTE.expansaoMaxTermos),
    ASSISTENTE_EXTERNO_ATIVO: booleano(PADROES_ASSISTENTE.externoAtivo),
    ASSISTENTE_EXTERNO_TIMEOUT_MS: inteiro(500, 15_000, PADROES_ASSISTENTE.externoTimeoutMs),
    // Sem padrão fixo: depende da chave (ver acima).
    ASSISTENTE_EXTERNO_TETO_DIARIO: opcional(z.coerce.number().int().min(1).max(5000).optional()),
  })
  .superRefine((v, ctx) => {
    if (v.ASSISTENTE_LIMITE_POR_MINUTO > v.ASSISTENTE_LIMITE_POR_DIA)
      ctx.addIssue({ code: 'custom', path: ['ASSISTENTE_LIMITE_POR_MINUTO'], message: 'O limite por minuto não pode ser maior que o limite por dia.' });
  });

export interface ConfiguracaoAssistente {
  ativo: boolean;
  limitePorMinuto: number;
  limitePorDia: number;
  consultaMaxCaracteres: number;
  sinonimosMaxPorGrupo: number;
  expansaoMaxTermos: number;
  externoAtivo: boolean;
  externoTimeoutMs: number;
  externoTetoDiario: number;
}

export function lerConfiguracaoAssistente(ambiente: NodeJS.ProcessEnv = process.env): ConfiguracaoAssistente {
  const v = esquema.parse(ambiente);
  return {
    ativo: v.ASSISTENTE_ATIVO,
    limitePorMinuto: v.ASSISTENTE_LIMITE_POR_MINUTO,
    limitePorDia: v.ASSISTENTE_LIMITE_POR_DIA,
    consultaMaxCaracteres: v.ASSISTENTE_CONSULTA_MAX_CARACTERES,
    sinonimosMaxPorGrupo: v.ASSISTENTE_SINONIMOS_MAX_POR_GRUPO,
    expansaoMaxTermos: v.ASSISTENTE_EXPANSAO_MAX_TERMOS,
    externoAtivo: v.ASSISTENTE_EXTERNO_ATIVO,
    externoTimeoutMs: v.ASSISTENTE_EXTERNO_TIMEOUT_MS,
    externoTetoDiario:
      v.ASSISTENTE_EXTERNO_TETO_DIARIO ??
      (typeof ambiente.OPENALEX_API_KEY === 'string' && ambiente.OPENALEX_API_KEY.trim() !== ''
        ? PADROES_ASSISTENTE.externoTetoDiarioComChave
        : PADROES_ASSISTENTE.externoTetoDiarioSemChave),
  };
}

let cache: ConfiguracaoAssistente | undefined;
// Leitura única do ambiente do processo (falha ao primeiro uso se a configuração for inválida).
// Configuração inválida no uso (rota, serviço, script): erro PRÓPRIO e sem os valores das variáveis. Não pode ser um ZodError: o tratador de
// erros da API responde ZodError com 400 "entrada inválida", e uma configuração errada do servidor é falha interna (500), não erro do usuário.
// O erro carrega só os NOMES das variáveis inválidas (os caminhos do Zod, filtrados pelo formato ASSISTENTE_*), para o log do servidor dizer
// qual variável corrigir. Nunca carrega o valor, a mensagem do Zod nem a causa original.
export class ErroDeConfiguracaoDoAssistente extends Error {
  constructor(public readonly variaveis: readonly string[] = []) {
    super('Configuração do assistente de pesquisa inválida.');
    this.name = 'ErroDeConfiguracaoDoAssistente';
  }
}
const NOME_DE_VARIAVEL = /^ASSISTENTE_[A-Z_]+$/;
export function nomesDeVariaveisInvalidas(erro: unknown): string[] {
  if (!(erro instanceof z.ZodError)) return [];
  const nomes = erro.issues.map((i) => String(i.path[0] ?? '')).filter((n) => NOME_DE_VARIAVEL.test(n));
  return [...new Set(nomes)];
}
// Lê SÓ a flag ASSISTENTE_ATIVO, sem montar a configuração completa: com a flag desligada, uma outra variável ASSISTENTE_* inválida não derruba a
// rota (que "não existe": 404). Flag inválida (por exemplo "sim") continua sendo erro de configuração (500, com o nome da variável no log).
const esquemaDaFlag = z.object({ ASSISTENTE_ATIVO: booleano(PADROES_ASSISTENTE.ativo) });
export function assistenteAtivo(ambiente: NodeJS.ProcessEnv = process.env): boolean {
  if (cache) return cache.ativo;
  try {
    return esquemaDaFlag.parse(ambiente).ASSISTENTE_ATIVO;
  } catch (erro) {
    throw new ErroDeConfiguracaoDoAssistente(nomesDeVariaveisInvalidas(erro));
  }
}
// Idem para a flag da fonte externa: lida sozinha, também sem montar a configuração completa. A busca externa exige as DUAS flags ligadas
// (quem chama confere assistenteAtivo() antes).
const esquemaDaFlagExterna = z.object({ ASSISTENTE_EXTERNO_ATIVO: booleano(PADROES_ASSISTENTE.externoAtivo) });
export function assistenteExternoAtivo(ambiente: NodeJS.ProcessEnv = process.env): boolean {
  if (cache) return cache.externoAtivo;
  try {
    return esquemaDaFlagExterna.parse(ambiente).ASSISTENTE_EXTERNO_ATIVO;
  } catch (erro) {
    throw new ErroDeConfiguracaoDoAssistente(nomesDeVariaveisInvalidas(erro));
  }
}
export function configuracaoAssistente(): ConfiguracaoAssistente {
  if (cache) return cache;
  try {
    return (cache = lerConfiguracaoAssistente());
  } catch (erro) {
    throw new ErroDeConfiguracaoDoAssistente(nomesDeVariaveisInvalidas(erro));
  }
}
// Somente para testes: troca (ou, com undefined, limpa) a configuração em cache.
export function substituirConfiguracaoAssistenteParaTeste(nova: Partial<ConfiguracaoAssistente> | undefined): void {
  cache = nova ? { ...lerConfiguracaoAssistente({}), ...nova } : undefined;
}
