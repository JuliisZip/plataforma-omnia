import { comRepeticaoEm40P01 } from '../shared/repeticao.js';
import { travarConteudoPorHash, type ExecutorDeTrava } from '../shared/travas.js';
import type { MotivoDeBloqueio } from './processar.js';
import type { ClienteDeBanco } from './reivindicar.js';

export type Desfecho = { estado: 'liberado' } | { estado: 'bloqueado'; motivo: MotivoDeBloqueio };

export type ResultadoDaConclusao =
  | {
      tipo: 'concluido';
      estado: 'liberado' | 'bloqueado';
      motivo: MotivoDeBloqueio | null;
      // true quando o objeto ia ser liberado, mas a conferência de hash achou o mesmo conteúdo bloqueado por malware.
      bloqueadoPorHash: boolean;
    }
  // A lease não é mais deste worker (venceu e outro reivindicou, ou o objeto já mudou): o resultado é descartado sem efeito.
  | { tipo: 'lease_perdida' };

export interface DependenciasDeConclusao {
  db: ClienteDeBanco;
  // Trava consultiva 7414 do conteúdo. Injetável apenas para o teste da corrida demonstrar o que acontece sem ela;
  // em produção é sempre a função real.
  travarConteudo?: (tx: ExecutorDeTrava, sha256: Buffer) => Promise<void>;
}
export interface ObjetoParaConcluir {
  id: string;
  sha256: Buffer;
  leaseToken: string;
}

const OPCOES_DA_TRANSACAO = { maxWait: 10_000, timeout: 30_000 };

// Concluir (proposta, "Worker de inspeção", passo 3), em transação curta e repetível em 40P01 (só tem efeitos no banco):
//  1. pg_advisory_xact_lock(7414, hashtext(hash em hex)), a PRIMEIRA trava da transação (usa $executeRaw);
//  2. se o desfecho for liberar, conferência de hash: existe objeto `bloqueado` com motivo `malware` e o mesmo sha256, de
//     qualquer instituição? (objetos expurgados não entram; a consulta só compara hashes e não revela o outro objeto.) Se
//     existir, o novo conclui `bloqueado/malware`;
//  3. UPDATE com `lease_token` e `estado = 'quarentena'`. Zero linhas = lease perdida: descartar.
// Efeitos externos (isolar o arquivo, apagar temporário) NÃO acontecem aqui: só depois do commit, no chamador.
export async function concluirObjeto(deps: DependenciasDeConclusao, objeto: ObjetoParaConcluir, desfecho: Desfecho): Promise<ResultadoDaConclusao> {
  const travar = deps.travarConteudo ?? travarConteudoPorHash;
  return comRepeticaoEm40P01({ operacao: 'worker_concluir_objeto', segura: true }, () =>
    deps.db.$transaction(async (tx): Promise<ResultadoDaConclusao> => {
      await travar(tx, objeto.sha256);
      let estado: 'liberado' | 'bloqueado' = desfecho.estado;
      let motivo: MotivoDeBloqueio | null = desfecho.estado === 'bloqueado' ? desfecho.motivo : null;
      let bloqueadoPorHash = false;
      if (desfecho.estado === 'liberado') {
        const achados = await tx.$queryRaw<{ ha: boolean }[]>`
          SELECT EXISTS (SELECT 1 FROM anexo_objetos
                          WHERE sha256 = ${objeto.sha256}::bytea AND estado = 'bloqueado' AND motivo = 'malware' AND id <> ${objeto.id}::uuid) AS ha`;
        if (achados[0]?.ha) {
          estado = 'bloqueado';
          motivo = 'malware';
          bloqueadoPorHash = true;
        }
      }
      const linhas = await tx.$executeRaw`
        UPDATE anexo_objetos
           SET estado = ${estado}::text, motivo = ${motivo}::text, inspecionado_em = now(), lease_token = NULL, lease_ate = NULL
         WHERE id = ${objeto.id}::uuid AND lease_token = ${objeto.leaseToken}::uuid AND estado = 'quarentena'`;
      if (linhas === 0) return { tipo: 'lease_perdida' };
      return { tipo: 'concluido', estado, motivo, bloqueadoPorHash };
    }, OPCOES_DA_TRANSACAO),
  );
}
