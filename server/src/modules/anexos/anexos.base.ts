import type { Prisma } from '@prisma/client';
import { AppError, erroVersaoDesatualizada } from '../../shared/errors.js';
import { contexto } from '../instituicoes/contexto.js';

// Contrato do item de anexo (docs/proposta-gerenciamento-anexos-fase4.md e o cliente da interface): sem caminho físico, sem
// hash e sem motivo técnico.
export type EstadoPublico = 'em_verificacao' | 'liberado' | 'bloqueado' | 'indisponivel';
export interface ItemDeAnexo {
  id: string;
  nome: string;
  mime: string;
  bytes: number;
  estado: EstadoPublico;
  alternativo: string | null;
  slot: number;
  operacao: string;
}
// O autor vê o estado real; quem só lê (aluno e psicólogo) vê "indisponivel" para tudo que não está liberado.
export type Leitor = 'autor' | 'leitor';

export function estadoPublico(estadoDoObjeto: string, quem: Leitor): EstadoPublico {
  if (estadoDoObjeto === 'liberado') return 'liberado';
  if (quem === 'leitor') return 'indisponivel';
  if (estadoDoObjeto === 'quarentena') return 'em_verificacao';
  if (estadoDoObjeto === 'bloqueado') return 'bloqueado';
  return 'indisponivel'; // expurgado
}

export interface LinhaDeItem {
  id: string;
  nome: string;
  mime: string;
  bytes: number;
  estado: string;
  alternativo: string | null;
  slot: number;
  operacao: string;
}
export function paraItem(l: LinhaDeItem, quem: Leitor): ItemDeAnexo {
  return {
    id: l.id,
    nome: l.nome,
    mime: l.mime,
    bytes: Number(l.bytes),
    estado: estadoPublico(l.estado, quem),
    alternativo: l.alternativo,
    slot: Number(l.slot),
    operacao: l.operacao,
  };
}

export const naoEncontrado = () => new AppError(404, 'NOT_FOUND', 'Recurso não encontrado.');

export interface VersaoAlvo {
  id: string;
  atividadeId: string;
  status: string;
  // ID da versão mais recente da atividade (pode ser a própria).
  atualId: string;
}

// Resolve a versão sob a política de acesso da proposta, dentro da transação da requisição:
//  - autor com vínculo ativo na escola (professor): leitura e escrita;
//  - psicólogo com designação vigente para a versão: somente leitura, e só depois de a versão sair de rascunho;
//  - qualquer outro caso (inclusive outra escola ou versão inexistente): 404 uniforme.
// Para escrita trava a linha de `atividades` com FOR SHARE (primeira trava da ordem da proposta) e lê de novo, de modo que
// "mais recente" e "em rascunho" valem até o fim da transação (o G1 repete a regra no banco).
export async function carregarVersao(versaoId: string, modo: 'ler' | 'escrever'): Promise<VersaoAlvo> {
  const { tx, escola, vinculo, ator, papel } = contexto();
  if (modo === 'escrever' && papel !== 'professor') throw naoEncontrado();
  const consultar = () => {
    const escopo =
      papel === 'professor'
        ? tx.$queryRaw<Linha[]>`SELECT v.id, v.atividade_id AS "atividadeId", v.status::text AS status,
             (SELECT x.id FROM atividade_versoes x WHERE x.atividade_id = a.id AND x.numero = a.ultima_versao) AS "atualId"
             FROM atividade_versoes v JOIN atividades a ON a.id = v.atividade_id AND a.instituicao_id = v.instituicao_id
            WHERE v.id = ${versaoId}::uuid AND v.instituicao_id = ${escola}::uuid
              AND a.autor_id = ${ator}::uuid AND a.autor_vinculo_id = ${vinculo}::uuid`
        : papel === 'psicologo'
          ? tx.$queryRaw<Linha[]>`SELECT v.id, v.atividade_id AS "atividadeId", v.status::text AS status,
             (SELECT x.id FROM atividade_versoes x WHERE x.atividade_id = a.id AND x.numero = a.ultima_versao) AS "atualId"
             FROM atividade_versoes v JOIN atividades a ON a.id = v.atividade_id AND a.instituicao_id = v.instituicao_id
            WHERE v.id = ${versaoId}::uuid AND v.instituicao_id = ${escola}::uuid AND v.status <> 'rascunho'
              AND EXISTS (SELECT 1 FROM designacoes_curadoria d WHERE d.instituicao_id = v.instituicao_id AND d.versao_id = v.id
                           AND d.vinculo_psicologo_id = ${vinculo}::uuid AND d.inicio_em <= now() AND (d.fim_em IS NULL OR d.fim_em > now()))`
          : Promise.resolve<Linha[]>([]);
    return escopo;
  };
  const primeira = (await consultar())[0];
  if (!primeira) throw naoEncontrado();
  if (modo === 'ler') return primeira;
  await tx.$queryRaw`SELECT id FROM atividades WHERE id = ${primeira.atividadeId}::uuid AND instituicao_id = ${escola}::uuid FOR SHARE`;
  const v = (await consultar())[0];
  if (!v) throw naoEncontrado();
  return v;
}
type Linha = VersaoAlvo;

// 409 VERSAO_DESATUALIZADA com a versão atual quando a versão deixou de ser a mais recente ou saiu de rascunho.
export function exigirRascunhoAtual(v: VersaoAlvo): void {
  if (v.id !== v.atualId || v.status !== 'rascunho') throw erroVersaoDesatualizada(v.atualId);
}

export type Executor = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;

export async function listarItens(tx: Executor, escola: string, versaoId: string, quem: Leitor): Promise<ItemDeAnexo[]> {
  const linhas = await tx.$queryRaw<LinhaDeItem[]>`
    SELECT va.id, va.nome, o.mime, o.bytes, o.estado, va.alternativo, va.slot, va.operacao
      FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
     WHERE va.versao_id = ${versaoId}::uuid AND va.instituicao_id = ${escola}::uuid AND va.removido_em IS NULL
     ORDER BY va.slot`;
  return linhas.map((l) => paraItem(l, quem));
}

export async function itemPorId(tx: Executor, escola: string, versaoId: string, itemId: string, quem: Leitor): Promise<ItemDeAnexo | undefined> {
  const linhas = await tx.$queryRaw<LinhaDeItem[]>`
    SELECT va.id, va.nome, o.mime, o.bytes, o.estado, va.alternativo, va.slot, va.operacao
      FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
     WHERE va.id = ${itemId}::uuid AND va.versao_id = ${versaoId}::uuid AND va.instituicao_id = ${escola}::uuid AND va.removido_em IS NULL`;
  return linhas[0] ? paraItem(linhas[0], quem) : undefined;
}
