import { AppError } from '../../shared/errors.js';
import { estadoPublico, type Executor } from './anexos.base.js';

// Herança entre versões (proposta, "Herança entre versões"), dentro de locked(), na ordem: versão N+1 criada em rascunho,
// ultima_versao incrementada e só então as linhas herdadas. Os objetos dos itens ativos da versão anterior são travados com
// ORDER BY id FOR SHARE antes de filtrar: um bloqueio concorrente faz o item ser PULADO (M2), em vez de abortar a transação.
// O item herdado aponta para o mesmo objeto e preserva slot, nome, texto alternativo e a chave de operação.
export async function herdarAnexos(tx: Executor, escola: string, deVersaoId: string, paraVersaoId: string): Promise<number> {
  await tx.$queryRaw`SELECT o.id FROM anexo_objetos o
    WHERE o.instituicao_id = ${escola}::uuid
      AND o.id IN (SELECT va.objeto_id FROM versao_anexos va WHERE va.versao_id = ${deVersaoId}::uuid AND va.removido_em IS NULL)
    ORDER BY o.id FOR SHARE`;
  return tx.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, herdado_de, slot, nome, alternativo)
    SELECT va.instituicao_id, ${paraVersaoId}::uuid, va.objeto_id, va.operacao, va.id, va.slot, va.nome, va.alternativo
      FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
     WHERE va.versao_id = ${deVersaoId}::uuid AND va.removido_em IS NULL AND o.estado IN ('quarentena', 'liberado')`;
}

interface LinhaDoPortao {
  id: string;
  nome: string;
  mime: string;
  estado: string;
  alternativo: string | null;
}

// Portão de enviar-curadoria e reenviar (proposta, "Portões de enviar-curadoria e de distribuição"), no serviço e ANTES do G3:
// itens ativos listados com ORDER BY id FOR SHARE em anexo_objetos; algum objeto não liberado: 409 ANEXO_PENDENTE com a lista;
// imagem sem texto alternativo: 422 TEXTO_ALTERNATIVO_OBRIGATORIO. Atividade sem anexos passa direto, sem mudar de comportamento.
export async function exigirAnexosProntos(tx: Executor, escola: string, versaoId: string): Promise<void> {
  const itens = await tx.$queryRaw<LinhaDoPortao[]>`
    SELECT va.id, va.nome, o.mime, o.estado, va.alternativo
      FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
     WHERE va.versao_id = ${versaoId}::uuid AND va.instituicao_id = ${escola}::uuid AND va.removido_em IS NULL
     ORDER BY o.id FOR SHARE OF o`;
  const pendentes = itens.filter((i) => i.estado !== 'liberado');
  if (pendentes.length)
    throw new AppError(409, 'ANEXO_PENDENTE', 'Há anexos ainda em verificação ou bloqueados. Aguarde, corrija ou remova o item.', {
      itens: pendentes.map((i) => ({ id: i.id, nome: i.nome, estado: estadoPublico(i.estado, 'autor') })),
    });
  const semTexto = itens.filter((i) => /^image\/(png|jpeg)$/.test(i.mime) && !i.alternativo?.trim());
  if (semTexto.length)
    throw new AppError(422, 'TEXTO_ALTERNATIVO_OBRIGATORIO', 'Descreva cada imagem (texto alternativo) antes de enviar à curadoria.', {
      itens: semTexto.map((i) => ({ id: i.id, nome: i.nome })),
    });
}

// A2 em POST /api/aplicacoes: nova distribuição de versão com algum anexo ativo não liberado é recusada com 409
// ANEXO_INDISPONIVEL (ORDER BY id FOR SHARE nos objetos). Distribuições já feitas continuam válidas.
export async function exigirAnexosDisponiveis(tx: Executor, escola: string, versaoId: string): Promise<void> {
  const itens = await tx.$queryRaw<{ estado: string }[]>`
    SELECT o.estado
      FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
     WHERE va.versao_id = ${versaoId}::uuid AND va.instituicao_id = ${escola}::uuid AND va.removido_em IS NULL
     ORDER BY o.id FOR SHARE OF o`;
  if (itens.some((i) => i.estado !== 'liberado'))
    throw new AppError(409, 'ANEXO_INDISPONIVEL', 'A versão tem anexos indisponíveis. Corrija a atividade em uma nova versão antes de distribuir.');
}
