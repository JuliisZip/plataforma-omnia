import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { db } from '../src/shared/database.js';
import { ArmazenamentoEmDisco } from '../src/shared/anexos/armazenamento.js';
import type { Escola } from './anexos.fixture.js';
import { um } from './anexos.fixture.js';

// Apoio dos testes do worker de inspeção. O worker reivindica QUALQUER objeto em quarentena do banco; por isso os objetos
// criados aqui recebem um prazo de inspeção no passado distante (a fila é ordenada por prazo e os deles saem primeiro) e a
// suíte roda sozinha, sem outras suítes em paralelo (ver o script test:integration).
export const LIMITES_DE_IMAGEM = { ladoMaxPx: 8192, pixelsMax: 40_000_000 };

export interface RaizEfemera {
  raiz: string;
  armazenamento: ArmazenamentoEmDisco;
  remover(): Promise<void>;
}
// Raiz de armazenamento exclusiva do teste, fora do repositório, removida no fim.
export async function raizEfemera(): Promise<RaizEfemera> {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'omnia-worker-'));
  const armazenamento = await ArmazenamentoEmDisco.criar(raiz);
  return { raiz, armazenamento, remover: () => rm(raiz, { recursive: true, force: true }) };
}

export const sha256De = (b: Buffer) => createHash('sha256').update(b).digest();

let ordem = 0;
export interface ObjetoCriado {
  id: string;
  sha256: Buffer;
  sha256Hex: string;
  bytes: number;
}

// Linha em quarentena de uma escola, sem arquivo no armazenamento.
export async function inserirObjeto(escola: Escola, o: { id?: string; mime?: string; bytes?: number; sha256?: Buffer } = {}): Promise<ObjetoCriado> {
  const id = o.id ?? randomUUID();
  const sha256 = o.sha256 ?? sha256De(Buffer.from(randomUUID()));
  const bytes = o.bytes ?? 1000;
  const n = ++ordem;
  await db.$executeRaw`INSERT INTO anexo_objetos (id, instituicao_id, mime, bytes, sha256, prazo_inspecao)
    VALUES (${id}::uuid, ${escola.id}::uuid, ${o.mime ?? 'text/plain'}, ${bytes}::int, ${sha256}::bytea,
            now() - interval '10 years' + make_interval(secs => ${n}::double precision))`;
  return { id, sha256, sha256Hex: sha256.toString('hex'), bytes };
}

// Linha em quarentena mais o temporário gravado de verdade no armazenamento (como a rota de envio fará).
export async function criarObjetoComArquivo(escola: Escola, armazenamento: ArmazenamentoEmDisco, conteudo: Buffer, mime = 'text/plain'): Promise<ObjetoCriado> {
  const id = randomUUID();
  const r = await armazenamento.gravarTemporario(id, Readable.from([conteudo]), { limiteBytes: 10_000_000 });
  return inserirObjeto(escola, { id, mime, bytes: r.bytes, sha256: Buffer.from(r.sha256, 'hex') });
}

export interface LinhaDoObjeto {
  estado: string;
  motivo: string | null;
  tentativas: number;
  lease_token: string | null;
  lease_ate: Date | null;
  inspecionado_em: Date | null;
}
export async function linhaDe(id: string): Promise<LinhaDoObjeto> {
  return um(await db.$queryRaw<LinhaDoObjeto[]>`
    SELECT estado, motivo, tentativas::int AS tentativas, lease_token::text AS lease_token, lease_ate, inspecionado_em
      FROM anexo_objetos WHERE id = ${id}::uuid`);
}
// Faz a lease do objeto vencer agora (simula a queda do worker ou o fim do recuo).
export async function vencerLease(id: string): Promise<void> {
  await db.$executeRaw`UPDATE anexo_objetos SET lease_ate = now() - interval '1 second' WHERE id = ${id}::uuid AND lease_token IS NOT NULL`;
}
// Arrenda o objeto diretamente (como uma reivindicação), para testar a conclusão sem passar pela fila.
export async function arrendar(id: string, leaseToken: string = randomUUID()): Promise<string> {
  await db.$executeRaw`UPDATE anexo_objetos SET lease_token = ${leaseToken}::uuid, lease_ate = now() + interval '10 minutes', tentativas = tentativas + 1
    WHERE id = ${id}::uuid AND estado = 'quarentena'`;
  return leaseToken;
}
// Invariante I8 do cenário: objeto liberado cujo hash tem objeto bloqueado por malware.
export async function i8(hash: Buffer): Promise<number> {
  const r = um(await db.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM anexo_objetos l
     WHERE l.sha256 = ${hash}::bytea AND l.estado = 'liberado'
       AND EXISTS (SELECT 1 FROM anexo_objetos b WHERE b.sha256 = l.sha256 AND b.estado = 'bloqueado' AND b.motivo = 'malware')`);
  return Number(r.n);
}
// Quantos objetos em quarentena, de qualquer suíte, a fila ainda reivindicaria agora (para saber se o banco está "quieto").
export async function reivindicaveisNoBanco(tentativasMax = 5): Promise<number> {
  const r = um(await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM anexo_objetos
    WHERE estado = 'quarentena' AND (lease_ate IS NULL OR lease_ate < now()) AND tentativas < ${tentativasMax}::int`);
  return Number(r.n);
}
