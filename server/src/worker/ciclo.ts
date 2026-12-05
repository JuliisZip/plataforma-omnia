import { concluirObjeto, type DependenciasDeConclusao, type Desfecho } from './concluir.js';
import { processarObjeto, type DependenciasDeProcessamento, type ResultadoDoProcessamento } from './processar.js';
import { devolverLease, recuoExponencial } from './recuperar.js';
import { codigoSeguroDe, registrarAviso, registrarDepuracao, registrarErro, registrarInfo } from './registro.js';
import { reivindicarObjeto, type ClienteDeBanco, type ObjetoReivindicado } from './reivindicar.js';

export interface DependenciasDoCiclo extends DependenciasDeProcessamento {
  db: ClienteDeBanco;
  // Limite de tentativas (padrão 5; no máximo 10, a CHECK da coluna).
  tentativasMax: number;
  // Recuo, em ms, de um objeto com erro do próprio arquivo: base, 2×base… até o máximo.
  recuoBaseMs: number;
  recuoMaxMs: number;
  // Só para o teste da corrida da trava 7414 (ver concluir.ts).
  travarConteudo?: DependenciasDeConclusao['travarConteudo'];
}

export type ResultadoDoCiclo =
  | { resultado: 'ocioso' }
  // O scanner está indisponível (antes de reivindicar, ou durante a verificação): nada foi liberado nem consumiu tentativa.
  | { resultado: 'scanner_indisponivel'; objetoId?: string }
  | { resultado: 'concluido'; objetoId: string; estado: 'liberado' | 'bloqueado'; motivo: string | null; bloqueadoPorHash: boolean }
  | { resultado: 'lease_perdida'; objetoId: string }
  // Erro do próprio arquivo, com tentativas ainda disponíveis: a tentativa conta e o objeto volta à fila depois de um recuo.
  | { resultado: 'tentativa_falha'; objetoId: string; codigo: string; tentativas: number };

export interface OpcoesDoCiclo {
  // Espera, em ms, de um objeto devolvido porque o scanner estava indisponível (recuo exponencial calculado pelo laço).
  recuoDoScannerMs?: number;
}

async function processarSemLancar(deps: DependenciasDoCiclo, objeto: ReivindicadoParaProcessar): Promise<ResultadoDoProcessamento> {
  try {
    return await processarObjeto(deps, objeto);
  } catch (e) {
    return { tipo: 'erro_do_arquivo', codigo: codigoSeguroDe(e) };
  }
}
type ReivindicadoParaProcessar = Pick<ObjetoReivindicado, 'id' | 'mime' | 'bytes' | 'sha256Hex'>;

// Um passo do worker (proposta, "Worker de inspeção"): saúde do scanner → reivindicar → processar fora de transação →
// concluir ou devolver a lease → efeitos externos só depois do commit.
//
// Falha fechada: sem veredito, o objeto fica em quarentena. Não há varredura de expiração por prazo nesta versão (limitação
// declarada da etapa A1): um objeto cujas tentativas se esgotaram sem conclusão (por exemplo, o worker caiu na última
// tentativa) permanece em quarentena até haver tratamento administrativo.
export async function executarCiclo(deps: DependenciasDoCiclo, opcoes: OpcoesDoCiclo = {}): Promise<ResultadoDoCiclo> {
  // Sem scanner saudável não se reivindica nada: não há tentativa a consumir.
  const saudavel = await deps.scanner.verificarSaude().catch(() => false);
  if (!saudavel) {
    registrarAviso({ operacao: 'inspecao_ciclo', resultado: 'scanner_indisponivel' });
    return { resultado: 'scanner_indisponivel' };
  }

  const objeto = await reivindicarObjeto(deps.db, { tentativasMax: deps.tentativasMax });
  if (!objeto) {
    registrarDepuracao({ operacao: 'inspecao_ciclo', resultado: 'ocioso' });
    return { resultado: 'ocioso' };
  }
  const base = { operacao: 'inspecao_objeto', objetoId: objeto.id, instituicaoId: objeto.instituicaoId, tentativas: objeto.tentativas };
  registrarInfo({ ...base, resultado: 'reivindicado' });

  const processado = await processarSemLancar(deps, objeto);

  let desfecho: Desfecho;
  switch (processado.tipo) {
    case 'liberavel':
      desfecho = { estado: 'liberado' };
      break;
    case 'bloquear':
      desfecho = { estado: 'bloqueado', motivo: processado.motivo };
      break;
    case 'scanner_indisponivel': {
      // Não é culpa do arquivo: devolve a lease com tentativas - 1 e espera com recuo. Nada é liberado.
      await devolverLease(deps.db, objeto, { devolverTentativa: true, esperaMs: opcoes.recuoDoScannerMs ?? deps.recuoBaseMs });
      registrarAviso({ ...base, resultado: 'scanner_indisponivel_lease_devolvida' });
      return { resultado: 'scanner_indisponivel', objetoId: objeto.id };
    }
    case 'erro_do_arquivo': {
      if (objeto.tentativas < deps.tentativasMax) {
        const espera = recuoExponencial(deps.recuoBaseMs, deps.recuoMaxMs, objeto.tentativas - 1);
        await devolverLease(deps.db, objeto, { devolverTentativa: false, esperaMs: espera });
        registrarAviso({ ...base, resultado: 'tentativa_falha', codigo: processado.codigo });
        return { resultado: 'tentativa_falha', objetoId: objeto.id, codigo: processado.codigo, tentativas: objeto.tentativas };
      }
      desfecho = { estado: 'bloqueado', motivo: 'inspecao_falhou' }; // tentativas esgotadas
      break;
    }
  }

  const conclusao = await concluirObjeto({ db: deps.db, travarConteudo: deps.travarConteudo }, objeto, desfecho);
  if (conclusao.tipo === 'lease_perdida') {
    // Outro worker assumiu o objeto: o resultado é descartado e nenhum efeito externo acontece.
    registrarAviso({ ...base, resultado: 'lease_perdida' });
    return { resultado: 'lease_perdida', objetoId: objeto.id };
  }

  // Efeitos externos, só depois do commit: o arquivo de objeto bloqueado vai para a área isolada (o que também apaga o
  // temporário). Se falhar, o estado no banco já está certo; fica o registro para a reconciliação futura.
  if (conclusao.estado === 'bloqueado') {
    try {
      await deps.armazenamento.isolar(objeto.id);
    } catch (e) {
      registrarErro({ ...base, resultado: 'isolamento_falhou', codigo: codigoSeguroDe(e) });
    }
  }
  registrarInfo({ ...base, resultado: conclusao.estado === 'liberado' ? 'liberado' : `bloqueado_${conclusao.motivo ?? ''}${conclusao.bloqueadoPorHash ? '_por_hash' : ''}` });
  return { resultado: 'concluido', objetoId: objeto.id, estado: conclusao.estado, motivo: conclusao.motivo, bloqueadoPorHash: conclusao.bloqueadoPorHash };
}
