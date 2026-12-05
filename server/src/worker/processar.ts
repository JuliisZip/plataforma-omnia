import type { Readable } from 'node:stream';
import { ErroDeArmazenamento, ErroDeDimensao, ErroDeFormato } from '../shared/anexos/erros.js';
import { detectarFormatoDeFluxo, type LimitesDeImagem } from '../shared/anexos/formato.js';
import type { Area, ArmazenamentoPrivado } from '../shared/anexos/armazenamento.js';
import { ErroDeScannerIndisponivel, type ScannerDeArquivos } from '../shared/anexos/scanner.js';

// Motivos de bloqueio que o processamento pode decidir sozinho (os valores da CHECK `motivo` da tabela).
export type MotivoDeBloqueio = 'malware' | 'formato_invalido' | 'inspecao_falhou';

export type ResultadoDoProcessamento =
  // Arquivo conferido, no formato permitido, limpo para o scanner e promovido para a área final.
  | { tipo: 'liberavel' }
  // Veredito definitivo: o objeto vai a `bloqueado` com este motivo.
  | { tipo: 'bloquear'; motivo: MotivoDeBloqueio }
  // O scanner não deu veredito por defeito dele: a lease é devolvida sem consumir tentativa.
  | { tipo: 'scanner_indisponivel' }
  // Problema do próprio arquivo ou da leitura (ausente, erro de E/S, tempo esgotado no scanner): conta tentativa.
  | { tipo: 'erro_do_arquivo'; codigo: string };

export interface DependenciasDeProcessamento {
  armazenamento: ArmazenamentoPrivado;
  scanner: ScannerDeArquivos;
  limitesDeImagem: LimitesDeImagem;
  // Tempo máximo da verificação pelo scanner (proposta: 60 s).
  timeoutDoScannerMs: number;
}

export interface ObjetoParaProcessar {
  id: string;
  mime: string;
  bytes: number;
  sha256Hex: string;
}

class TempoEsgotado extends Error {}

function codigoDe(erro: unknown): string {
  if (erro instanceof ErroDeArmazenamento) return erro.codigo;
  const c = (erro as NodeJS.ErrnoException | undefined)?.code;
  return typeof c === 'string' ? c : 'ERRO_DESCONHECIDO';
}

// Processa um objeto reivindicado, FORA de transação (proposta, "Worker de inspeção", passo 2):
//  1. relê o arquivo (temporário; ou o final, se uma execução anterior caiu depois de promover), recalcula tamanho e SHA-256 e
//     compara com o banco;
//  2. valida o formato pelo conteúdo, com o módulo da etapa 4C;
//  3. manda ao scanner, com limite de tempo;
//  4. promove para a chave final (idempotente) e confere o hash do arquivo promovido.
// Não escreve no banco e não apaga nada: quem decide é a conclusão, e os efeitos em arquivo vêm depois do commit.
// Nunca devolve nem registra caminho, nome de arquivo ou conteúdo: só códigos.
export async function processarObjeto(deps: DependenciasDeProcessamento, objeto: ObjetoParaProcessar): Promise<ResultadoDoProcessamento> {
  const { armazenamento: arm } = deps;
  try {
    // 1. integridade (tamanho e hash)
    let area: Area = 'temporarios';
    try {
      await arm.conferirHash(objeto.id, 'temporarios', objeto.sha256Hex, objeto.bytes);
    } catch (e) {
      if (!(e instanceof ErroDeArmazenamento) || e.codigo !== 'AUSENTE') throw e;
      area = 'finais'; // já promovido por uma execução anterior que não chegou a concluir
      await arm.conferirHash(objeto.id, 'finais', objeto.sha256Hex, objeto.bytes);
    }

    // 2. formato pelo conteúdo (o tipo gravado no banco é o declarado; o detectado manda)
    try {
      await detectarFormatoDeFluxo(await arm.ler(objeto.id, area), { limites: deps.limitesDeImagem, declarado: objeto.mime });
    } catch (e) {
      if (e instanceof ErroDeFormato || e instanceof ErroDeDimensao) return { tipo: 'bloquear', motivo: 'formato_invalido' };
      throw e;
    }

    // 3. scanner, com limite de tempo
    const veredito = await verificarComLimite(deps, await arm.ler(objeto.id, area));
    if (veredito === 'indisponivel') return { tipo: 'scanner_indisponivel' };
    if (veredito === 'tempo') return { tipo: 'erro_do_arquivo', codigo: 'SCANNER_TEMPO_ESGOTADO' };
    if (veredito === 'infectado') return { tipo: 'bloquear', motivo: 'malware' };

    // 4. promoção idempotente e conferência do que ficou na área final (só então o objeto pode ser liberado)
    if (area === 'temporarios') await arm.promover(objeto.id);
    await arm.conferirHash(objeto.id, 'finais', objeto.sha256Hex, objeto.bytes);
    return { tipo: 'liberavel' };
  } catch (e) {
    if (e instanceof ErroDeArmazenamento) {
      // Arquivo diferente do registrado, ou trocado por link/objeto que não é arquivo comum: não há o que tentar de novo.
      if (e.codigo === 'INTEGRIDADE' || e.codigo === 'LINK_SIMBOLICO' || e.codigo === 'NAO_REGULAR') return { tipo: 'bloquear', motivo: 'inspecao_falhou' };
    }
    return { tipo: 'erro_do_arquivo', codigo: codigoDe(e) };
  }
}

async function verificarComLimite(deps: DependenciasDeProcessamento, fluxo: Readable): Promise<'limpo' | 'infectado' | 'indisponivel' | 'tempo'> {
  const controle = new AbortController();
  let relogio: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, falha) => {
    relogio = setTimeout(() => {
      controle.abort(new TempoEsgotado());
      falha(new TempoEsgotado());
    }, deps.timeoutDoScannerMs);
  });
  const verificacao = deps.scanner.verificarArquivo(fluxo, { sinal: controle.signal });
  verificacao.catch(() => undefined); // se o limite vencer primeiro, a rejeição tardia da verificação não pode ficar solta
  try {
    return (await Promise.race([verificacao, limite])).veredito;
  } catch (e) {
    if (e instanceof ErroDeScannerIndisponivel) return 'indisponivel';
    if (e instanceof TempoEsgotado || controle.signal.aborted) return 'tempo';
    throw e;
  } finally {
    clearTimeout(relogio);
    fluxo.destroy();
  }
}
