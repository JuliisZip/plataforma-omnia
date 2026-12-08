import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from './validation.js';

// Configuração tipada dos anexos (fase 4), lida de variáveis de ambiente. Os padrões são os valores do piloto aprovados em
// 04/12/2026; produção os ajusta depois de medição. Os limites de validação respeitam as restrições do banco (11ª migração):
// bytes 1..10.000.000, slot 1..5 e tentativas 0..10 (CHECK da coluna).
//
// Limites de imagem (propostos nesta etapa, ainda sujeitos à sua avaliação):
//  - lado máximo de 8.192 px: cobre fotos de celular e de câmera comuns, com folga, e o mesmo teto vale para largura e altura;
//  - 40.000.000 de pixels no total (40 MP): é o que realisticamente cabe em 10 MB e fica abaixo de uma decodificação de
//    ~160 MB em RGBA (4 bytes por pixel) no navegador de quem abrir o arquivo. Sem o teto, um PNG de poucos MB pode declarar
//    dezenas de milhares de pixels de lado (bomba de descompressão) e travar quem o decodifica.
export const PADROES_ANEXOS = {
  bytesMaxPorArquivo: 10_000_000,
  itensMaxPorVersao: 5,
  cotaPorInstituicaoBytes: 1_000_000_000,
  prazoQuarentenaHoras: 24,
  tentativasInspecao: 5,
  carenciaExpurgoDias: 30,
  transferenciasSimultaneasPorUsuario: 2,
  imagemLadoMaxPx: 8192,
  imagemPixelsMax: 40_000_000,
} as const;

// Variável vazia (como no .env.example) equivale a ausente.
const opcional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema);
const inteiro = (min: number, max: number, padrao: number) => opcional(z.coerce.number().int().min(min).max(max).default(padrao));

const esquema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    ANEXOS_RAIZ_PRIVADA: opcional(z.string().min(1).optional()),
    ANEXOS_BYTES_MAX_ARQUIVO: inteiro(1, 10_000_000, PADROES_ANEXOS.bytesMaxPorArquivo),
    ANEXOS_ITENS_MAX_VERSAO: inteiro(1, 5, PADROES_ANEXOS.itensMaxPorVersao),
    ANEXOS_COTA_INSTITUICAO_BYTES: inteiro(10_000_000, 1_000_000_000_000, PADROES_ANEXOS.cotaPorInstituicaoBytes),
    ANEXOS_PRAZO_QUARENTENA_HORAS: inteiro(1, 168, PADROES_ANEXOS.prazoQuarentenaHoras),
    ANEXOS_TENTATIVAS_INSPECAO: inteiro(1, 10, PADROES_ANEXOS.tentativasInspecao),
    ANEXOS_CARENCIA_EXPURGO_DIAS: inteiro(1, 365, PADROES_ANEXOS.carenciaExpurgoDias),
    ANEXOS_TRANSFERENCIAS_SIMULTANEAS: inteiro(1, 10, PADROES_ANEXOS.transferenciasSimultaneasPorUsuario),
    ANEXOS_IMAGEM_LADO_MAX_PX: inteiro(1, 20_000, PADROES_ANEXOS.imagemLadoMaxPx),
    ANEXOS_IMAGEM_PIXELS_MAX: inteiro(1, 500_000_000, PADROES_ANEXOS.imagemPixelsMax),
  })
  .superRefine((v, ctx) => {
    if (v.ANEXOS_COTA_INSTITUICAO_BYTES < v.ANEXOS_BYTES_MAX_ARQUIVO)
      ctx.addIssue({ code: 'custom', path: ['ANEXOS_COTA_INSTITUICAO_BYTES'], message: 'A cota por instituição não pode ser menor que o limite por arquivo.' });
    if (v.NODE_ENV === 'production' && !v.ANEXOS_RAIZ_PRIVADA)
      ctx.addIssue({ code: 'custom', path: ['ANEXOS_RAIZ_PRIVADA'], message: 'Em produção a raiz privada do armazenamento é obrigatória.' });
  });

export interface ConfiguracaoAnexos {
  // Ausente só fora de produção; sem ela o adaptador de disco não pode ser criado.
  raizPrivada: string | undefined;
  bytesMaxPorArquivo: number;
  itensMaxPorVersao: number;
  cotaPorInstituicaoBytes: number;
  prazoQuarentenaMs: number;
  prazoQuarentenaHoras: number;
  tentativasInspecao: number;
  carenciaExpurgoMs: number;
  carenciaExpurgoDias: number;
  transferenciasSimultaneasPorUsuario: number;
  imagemLadoMaxPx: number;
  imagemPixelsMax: number;
}

// Diretório do repositório: server/src/shared -> server/src -> server -> repositório. A raiz privada não pode estar dentro
// dele (nem ser um ancestral dele): lá ficam o cliente, o build servido e o próprio código.
const RAIZ_DO_REPOSITORIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const normalizar = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
const dentroDe = (filho: string, pai: string) => {
  const rel = path.relative(normalizar(pai), normalizar(filho));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

// Valida a raiz privada: caminho absoluto, que não seja a raiz do sistema de arquivos nem esteja dentro (ou acima) do repositório.
export function validarRaizPrivada(raiz: string, repositorio: string = RAIZ_DO_REPOSITORIO): string {
  if (!path.isAbsolute(raiz)) throw new Error('A raiz privada do armazenamento deve ser um caminho absoluto.');
  const r = path.resolve(raiz);
  if (path.parse(r).root === r) throw new Error('A raiz privada do armazenamento não pode ser a raiz do sistema de arquivos.');
  const repo = path.resolve(repositorio);
  if (dentroDe(r, repo)) throw new Error('A raiz privada do armazenamento não pode estar dentro do repositório.');
  if (dentroDe(repo, r)) throw new Error('A raiz privada do armazenamento não pode conter o repositório.');
  return r;
}

export function lerConfiguracaoAnexos(ambiente: NodeJS.ProcessEnv = process.env, repositorio?: string): ConfiguracaoAnexos {
  const v = esquema.parse(ambiente);
  return {
    raizPrivada: v.ANEXOS_RAIZ_PRIVADA ? validarRaizPrivada(v.ANEXOS_RAIZ_PRIVADA, repositorio) : undefined,
    bytesMaxPorArquivo: v.ANEXOS_BYTES_MAX_ARQUIVO,
    itensMaxPorVersao: v.ANEXOS_ITENS_MAX_VERSAO,
    cotaPorInstituicaoBytes: v.ANEXOS_COTA_INSTITUICAO_BYTES,
    prazoQuarentenaHoras: v.ANEXOS_PRAZO_QUARENTENA_HORAS,
    prazoQuarentenaMs: v.ANEXOS_PRAZO_QUARENTENA_HORAS * 3_600_000,
    tentativasInspecao: v.ANEXOS_TENTATIVAS_INSPECAO,
    carenciaExpurgoDias: v.ANEXOS_CARENCIA_EXPURGO_DIAS,
    carenciaExpurgoMs: v.ANEXOS_CARENCIA_EXPURGO_DIAS * 86_400_000,
    transferenciasSimultaneasPorUsuario: v.ANEXOS_TRANSFERENCIAS_SIMULTANEAS,
    imagemLadoMaxPx: v.ANEXOS_IMAGEM_LADO_MAX_PX,
    imagemPixelsMax: v.ANEXOS_IMAGEM_PIXELS_MAX,
  };
}

// Configuração de anexos inválida no uso (rota ou worker): erro PRÓPRIO, não um ZodError. O tratador de erros da API responde ZodError com 400
// "entrada inválida" e `details` com o caminho do campo; para uma configuração do SERVIDOR isso entregaria ao cliente o NOME da variável de
// ambiente. Aqui a resposta da API é um 500 genérico (errors.ts); os nomes ficam só em `variaveis` e na mensagem, que vão para o log do servidor
// e para a saída do worker (que é do operador), nunca para o cliente. Nunca carrega o valor das variáveis.
export class ErroDeConfiguracaoDeAnexos extends Error {
  constructor(public readonly variaveis: readonly string[] = []) {
    super(`Configuração de anexos inválida (variáveis: ${variaveis.join(', ') || 'não identificadas'}).`);
    this.name = 'ErroDeConfiguracaoDeAnexos';
  }
}
const NOME_DE_VARIAVEL = /^ANEXOS_[A-Z_]+$/;
export function nomesDeVariaveisDeAnexosInvalidas(erro: unknown): string[] {
  if (!(erro instanceof z.ZodError)) return [];
  return [...new Set(erro.issues.map((i) => String(i.path[0] ?? '')).filter((n) => NOME_DE_VARIAVEL.test(n)))];
}

let cache: ConfiguracaoAnexos | undefined;
// Leitura única do ambiente do processo (falha ao primeiro uso se a configuração for inválida).
export function configuracaoAnexos(): ConfiguracaoAnexos {
  if (cache) return cache;
  try {
    return (cache = lerConfiguracaoAnexos());
  } catch (erro) {
    if (erro instanceof z.ZodError) throw new ErroDeConfiguracaoDeAnexos(nomesDeVariaveisDeAnexosInvalidas(erro));
    throw erro;
  }
}
// Somente para testes: troca (ou, com undefined, limpa) a configuração em cache, para exercitar cota e limites sem mexer no ambiente.
export function substituirConfiguracaoParaTeste(nova: Partial<ConfiguracaoAnexos> | undefined): void {
  cache = nova ? { ...lerConfiguracaoAnexos({}), ...nova } : undefined;
}
