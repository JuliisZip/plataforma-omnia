import { creditoDaCopia } from '../biblioteca/origem.js';
import type { Prisma, Perfil, AtividadeVersao, Curadoria } from '@prisma/client';
import { contexto, vigente, confirmado } from '../instituicoes/contexto.js';
import { exigirAnexosProntos, herdarAnexos } from '../anexos/anexos.heranca.js';
import { AppError } from '../../shared/errors.js';
import { criterios, type Conteudo, type Parecer, type Reenvio } from './atividades.schemas.js';

type Actor = { id: string; perfil: Perfil };
const include = {
  autor: { select: { id: true, nome: true } },
  versoes: {
    orderBy: { numero: 'desc' as const },
    take: 1,
    include: { parecer: { include: { psicologo: { select: { nome: true } } } } },
  },
};
type Full = Prisma.AtividadeGetPayload<{ include: typeof include }>;
const conflito = () =>
  new AppError(409, 'INVALID_STATE', 'A versão ou o estado mudou. Recarregue a atividade.');
const naoEncontrada = () => new AppError(404, 'NOT_FOUND', 'Atividade não encontrada.');
function atual(a: Full) {
  const v = a.versoes[0];
  if (!v || v.instituicao_id !== contexto().escola || v.numero !== a.ultimaVersao) throw naoEncontrada();
  return v;
}
function dto(v: AtividadeVersao) {
  return {
    id: v.atividadeId,
    versaoId: v.id,
    numeroVersao: v.numero,
    titulo: v.titulo,
    disciplina: v.disciplina,
    nivelEnsino: v.nivelEnsino,
    tempoEstimadoMinutos: v.tempoEstimadoMinutos,
    atipicidade: v.atipicidade,
    descricao: v.descricao,
    objetivosAprendizagem: v.objetivosAprendizagem,
    instrucoesAplicacao: v.instrucoesAplicacao,
    adaptacoesPropostas: v.adaptacoesPropostas,
    status: v.status,
    enviadaEm: (v.enviadaEm ?? v.criadoEm).toISOString(),
    anexos: [],
  };
}
function detail(a: Full) {
  const v = atual(a);
  return {
    ...dto(v),
    validadaPor:
      v.status === 'validada' && v.parecer?.instituicao_id === contexto().escola
        ? v.parecer?.psicologo.nome
        : undefined,
    validadaEm:
      v.status === 'validada' && v.parecer?.instituicao_id === contexto().escola
        ? v.parecer?.criadoEm.toISOString()
        : undefined,
  };
}
function conteudo(v: AtividadeVersao): Conteudo {
  return {
    titulo: v.titulo,
    disciplina: v.disciplina,
    nivelEnsino: v.nivelEnsino,
    tempoEstimadoMinutos: v.tempoEstimadoMinutos,
    atipicidade: v.atipicidade as Conteudo['atipicidade'],
    descricao: v.descricao,
    objetivosAprendizagem: v.objetivosAprendizagem,
    instrucoesAplicacao: v.instrucoesAplicacao,
    adaptacoesPropostas: v.adaptacoesPropostas,
  };
}
function designada() {
  return { instituicao_id: contexto().escola, vinculo_psicologo_id: contexto().vinculo, ...vigente() };
}
async function buscar(actor: Actor, id: string) {
  const a = await contexto().tx.atividade.findFirst({
    where: {
      id,
      instituicao_id: contexto().escola,
      ...(actor.perfil === 'professor' ? { autorId: actor.id, autor_vinculo_id: contexto().vinculo } : {}),
    },
    include,
  });
  if (!a) throw naoEncontrada();
  if (
    actor.perfil === 'psicologo' &&
    (atual(a).status === 'rascunho' ||
      !(await contexto().tx.designacoes_curadoria.count({
        where: { ...designada(), versao_id: atual(a).id },
      })))
  )
    throw naoEncontrada();
  return a;
}
// A linha da atividade serializa edições, envios e decisões concorrentes.
async function locked<T>(
  actor: Actor,
  id: string,
  versaoId: string,
  action: (tx: Prisma.TransactionClient, a: Full) => Promise<T>,
) {
  const { tx, escola } = contexto();
  {
    await tx.$queryRaw`SELECT id FROM atividades WHERE id = ${id}::uuid AND instituicao_id = ${escola}::uuid FOR UPDATE`;
    const a = await tx.atividade.findFirst({ where: { id, instituicao_id: escola }, include });
    if (
      !a ||
      a.instituicao_id !== escola ||
      (actor.perfil === 'professor' && (a.autorId !== actor.id || a.autor_vinculo_id !== contexto().vinculo))
    )
      throw naoEncontrada();
    if (
      actor.perfil === 'psicologo' &&
      !(await tx.designacoes_curadoria.count({ where: { ...designada(), versao_id: atual(a).id } }))
    )
      throw naoEncontrada();
    if (atual(a).id !== versaoId) throw conflito();
    return action(tx, a);
  }
}
export async function criar(actor: Actor, data: Conteudo) {
  return detail(
    await contexto().tx.atividade.create({
      data: {
        instituicao_id: contexto().escola,
        autor_vinculo_id: contexto().vinculo,
        autorId: actor.id,
        versoes: { create: { instituicao_id: contexto().escola, ...data, numero: 1 } },
      },
      include,
    }),
  );
}
export async function obter(actor: Actor, id: string) {
  const a=await buscar(actor,id);
  const {tx,escola}=contexto();
  return {...detail(a),origem:await creditoDaCopia(tx,escola,a.id)};
}
export async function listar(actor: Actor, status?: string, busca?: string) {
  const atividades = await contexto().tx.atividade.findMany({
    where: { instituicao_id: contexto().escola, autor_vinculo_id: contexto().vinculo, autorId: actor.id },
    select: {
      ultimaVersao: true,
      versoes: {
        orderBy: { numero: 'desc' },
        take: 1,
        select: {
          atividadeId: true, id: true, numero: true, instituicao_id: true,
          titulo: true, disciplina: true, nivelEnsino: true, tempoEstimadoMinutos: true,
          atipicidade: true, status: true, enviadaEm: true, criadoEm: true,
        },
      },
    },
    orderBy: [{ criadoEm: 'desc' }, { id: 'asc' }],
  });
  return atividades
    .flatMap(({ ultimaVersao, versoes }) =>
      versoes.filter((v) => v.numero === ultimaVersao && v.instituicao_id === contexto().escola),
    )
    .map((v) => ({
      id: v.atividadeId,
      versaoId: v.id,
      numeroVersao: v.numero,
      titulo: v.titulo,
      disciplina: v.disciplina,
      nivelEnsino: v.nivelEnsino,
      tempoEstimadoMinutos: v.tempoEstimadoMinutos,
      atipicidade: v.atipicidade,
      status: v.status,
      enviadaEm: (v.enviadaEm ?? v.criadoEm).toISOString(),
    }))
    .filter(
      (a) =>
        (!status || status === 'todas' || a.status === status) &&
        (!busca ||
          `${a.titulo} ${a.disciplina}`
            .toLocaleLowerCase('pt-BR')
            .includes(busca.toLocaleLowerCase('pt-BR'))),
    );
}
export async function editar(actor: Actor, id: string, versaoId: string, data: Conteudo) {
  await locked(actor, id, versaoId, async (tx, a) => {
    const v = atual(a);
    // Ajustes têm fluxo próprio para exigir respostas ao parecer.
    if (!['rascunho', 'validada', 'recusada'].includes(v.status)) throw conflito();
    // Versão N+1 em rascunho, ultima_versao incrementada e SÓ ENTÃO a herança dos anexos (G1 exige versão mais recente em rascunho).
    const nova = await tx.atividadeVersao.create({
      data: { instituicao_id: contexto().escola, ...data, atividadeId: id, numero: a.ultimaVersao + 1 },
    });
    await tx.atividade.update({ where: { id }, data: { ultimaVersao: { increment: 1 } } });
    await herdarAnexos(tx, contexto().escola, v.id, nova.id);
  });
  return obter(actor, id);
}
// A nova versão precisa ser designada na instituição atual, sem alterar as regras de acesso à curadoria.
async function avisarAdministracao(tx: Prisma.TransactionClient, atividadeId: string, reenviada: boolean) {
  const escola = contexto().escola;
  const destinatarios = await tx.vinculos_institucionais.findMany({
    where: { instituicao_id: escola, papel: 'admin', ...confirmado(),
      usuarios_vinculos_institucionais_usuario_id_papelTousuarios: { ativo: true, perfil: 'admin' } },
    select: { usuario_id: true },
  });
  const usuarios = [...new Set(destinatarios.map(v => v.usuario_id))];
  if (usuarios.length) await tx.notificacao.createMany({ data: usuarios.map(usuarioId => ({
    instituicao_id: escola, usuarioId, atividadeId,
    tipo: 'curadoria_pendente',
    titulo: reenviada ? 'Atividade reenviada para curadoria' : 'Nova atividade para curadoria',
    mensagem: 'Há uma versão aguardando designação de revisor. Consulte as designações de curadoria.',
  })) });
}
export async function enviar(actor: Actor, id: string, versaoId: string) {
  await locked(actor, id, versaoId, async (tx, a) => {
    if (atual(a).status !== 'rascunho') throw conflito();
    await exigirAnexosProntos(tx, contexto().escola, versaoId); // 409 ANEXO_PENDENTE ou 422 antes do G3
    await tx.atividadeVersao.update({
      where: { id: versaoId },
      data: { status: 'em_analise', enviadaEm: new Date() },
    });
    await avisarAdministracao(tx, id, false);
  });
  return obter(actor, id);
}
function avaliacoes(p: Curadoria) {
  return p.avaliacoesCriterios as unknown as Parecer['avaliacoesCriterios'];
}
export async function ajustes(actor: Actor, id: string) {
  const a = await buscar(actor, id);
  const v = atual(a);
  if (v.status !== 'ajustes_solicitados' || !v.parecer || v.parecer.instituicao_id !== contexto().escola)
    return null;
  return {
    registroValidacaoId: v.parecer.id,
    atividadeId: id,
    versaoId: v.id,
    tituloAtividade: v.titulo,
    solicitadoEm: v.parecer.criadoEm.toISOString(),
    rodada: v.numero,
    criteriosPendentes: avaliacoes(v.parecer).filter((c) => !c.atendido),
  };
}
export async function reenviar(actor: Actor, id: string, input: Reenvio) {
  await locked(actor, id, input.versaoId, async (tx, a) => {
    const v = atual(a);
    if (v.status !== 'ajustes_solicitados' || !v.parecer || v.parecer.instituicao_id !== contexto().escola)
      throw conflito();
    const pending = avaliacoes(v.parecer)
      .filter((c) => !c.atendido)
      .map((c) => c.criterioId);
    const received = new Set(input.respostasAjustes.map((c) => c.criterioId));
    if (
      received.size !== input.respostasAjustes.length ||
      received.size !== pending.length ||
      pending.some((c) => !received.has(c))
    ) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Responda exatamente aos critérios pendentes.');
    }
    // A nova versão nasce em RASCUNHO para receber os anexos herdados (G1); só depois passa a em_analise, na mesma transação.
    const nova = await tx.atividadeVersao.create({
      data: {
        instituicao_id: contexto().escola,
        ...conteudo(v),
        ...input.conteudoAtualizado,
        atividadeId: id,
        numero: a.ultimaVersao + 1,
        respostasAjustes: input.respostasAjustes.map((c) => ({ ...c, titulo: criterios[c.criterioId] })),
      },
    });
    await tx.atividade.update({ where: { id }, data: { ultimaVersao: { increment: 1 } } });
    await herdarAnexos(tx, contexto().escola, v.id, nova.id);
    await exigirAnexosProntos(tx, contexto().escola, nova.id); // 409 ANEXO_PENDENTE ou 422 antes do G3
    await tx.atividadeVersao.update({ where: { id: nova.id }, data: { status: 'em_analise', enviadaEm: new Date() } });
    await avisarAdministracao(tx, id, true);
  });
  return obter(actor, id);
}
export async function fila(atipicidade?: string) {
  const rows = await contexto().tx.atividadeVersao.findMany({
    where: {
      instituicao_id: contexto().escola,
      status: 'em_analise',
      designacoes_curadoria: { some: designada() },
      ...(atipicidade && atipicidade !== 'todas' ? { atipicidade } : {}),
    },
    select: {
      id: true,
      atividadeId: true,
      numero: true,
      titulo: true,
      disciplina: true,
      atipicidade: true,
      enviadaEm: true,
      atividade: { select: { ultimaVersao: true, autor: { select: { nome: true } } } },
    },
    orderBy: { atividade: { criadoEm: 'asc' } },
  });
  return rows
    .filter((v) => v.numero === v.atividade.ultimaVersao)
    .map((v) => ({
      id: v.atividadeId,
      atividadeId: v.atividadeId,
      versaoId: v.id,
      titulo: v.titulo,
      disciplina: v.disciplina,
      atipicidade: v.atipicidade,
      professorNome: v.atividade.autor.nome,
      enviadoEm: v.enviadaEm!.toISOString(),
      quantidadeReenvios: v.numero - 1,
    }));
}
export async function historico(actor: Actor, atividadeId?: string) {
  const { tx, escola, vinculo } = contexto();
  let autorizadas: Prisma.AtividadeVersaoWhereInput = {
    atividade: { autorId: actor.id, autor_vinculo_id: vinculo },
  };
  if (actor.perfil === 'psicologo') {
    const designacoes = await tx.atividadeVersao.findMany({
      where: { instituicao_id: escola, atividadeId, designacoes_curadoria: { some: designada() } },
      select: { atividadeId: true, numero: true },
    });
    autorizadas = { OR: designacoes.map((v) => ({ atividadeId: v.atividadeId, numero: { lte: v.numero } })) };
  }
  const rows = await tx.curadoria.findMany({
    where: { instituicao_id: escola, versao: { instituicao_id: escola, atividadeId, ...autorizadas } },
    include: { versao: true, psicologo: { select: { nome: true } } },
    orderBy: { criadoEm: 'desc' },
  });
  return rows.map((p) => ({
    id: p.id,
    atividadeId: p.versao.atividadeId,
    versaoId: p.versaoId,
    tituloAtividade: p.versao.titulo,
    decisao: p.decisao,
    avaliacoesCriterios: p.avaliacoesCriterios,
    responsavelNome: p.psicologo.nome,
    validadoEm: p.criadoEm.toISOString(),
    rodada: p.versao.numero,
  }));
}
export async function revisao(actor: Actor, id: string) {
  const a = await buscar(actor, id);
  const v = atual(a);
  const history = await historico(actor, id);
  const respostas = v.respostasAjustes as unknown as Reenvio['respostasAjustes'];
  // Compõe a leitura da resposta sem alterar o parecer original armazenado.
  const historicoRevisoes = history.map((h, index) => ({
    ...h,
    avaliacoesCriterios: (h.avaliacoesCriterios as unknown as Parecer['avaliacoesCriterios']).map((c) => ({
      ...c,
      respostaProfessor:
        index === 0 && h.versaoId !== v.id
          ? respostas.find((r) => r.criterioId === c.criterioId)?.resposta
          : undefined,
    })),
  }));
  return {
    ...detail(a),
    atividadeId: id,
    professorNome: a.autor.nome,
    enviadoEm: v.enviadaEm!.toISOString(),
    quantidadeReenvios: v.numero - 1,
    respostasAjustes: v.respostasAjustes,
    historicoRevisoes,
  };
}
export async function decidir(
  actor: Actor,
  id: string,
  decisao: 'aprovada' | 'recusada' | 'ajustes_solicitados',
  input: Parecer,
) {
  await locked(actor, id, input.versaoId, async (tx, a) => {
    const count = input.avaliacoesCriterios.filter((c) => c.atendido).length;
    if (
      (decisao === 'aprovada' && count !== 5) ||
      (decisao === 'recusada' && count !== 0) ||
      (decisao === 'ajustes_solicitados' && (count === 0 || count === 5))
    ) {
      throw new AppError(422, 'INVALID_DECISION', 'A decisão deve corresponder aos critérios atendidos.');
    }
    if (atual(a).status !== 'em_analise') throw conflito();
    const revisao = await tx.designacoes_curadoria.findFirstOrThrow({
      where: { ...designada(), versao_id: input.versaoId },
    });
    await tx.curadoria.create({
      data: {
        instituicao_id: contexto().escola,
        designacao_id: revisao.id,
        versaoId: input.versaoId,
        psicologoId: actor.id,
        decisao,
        avaliacoesCriterios: input.avaliacoesCriterios.map((c) => ({
          ...c,
          titulo: criterios[c.criterioId],
        })),
      },
    });
    await tx.atividadeVersao.update({
      where: { id: input.versaoId },
      data: { status: decisao === 'aprovada' ? 'validada' : decisao },
    });
    // O resultado da curadoria é destinado exclusivamente ao autor da atividade,
    // na mesma instituição. A decisão e a notificação são gravadas juntas.
    const aviso = {
      aprovada: { tipo: 'atividade_aprovada', titulo: 'Atividade aprovada' },
      recusada: { tipo: 'atividade_recusada', titulo: 'Atividade recusada' },
      ajustes_solicitados: { tipo: 'ajustes_solicitados', titulo: 'Ajustes solicitados' },
    }[decisao];
    await tx.notificacao.create({
      data: {
        instituicao_id: contexto().escola,
        usuarioId: a.autorId,
        atividadeId: a.id,
        ...aviso,
        mensagem: `Consulte o parecer da curadoria para a atividade “${atual(a).titulo}”.`,
      },
    });
  });
  return (await historico(actor, id))[0];
}
export async function versoes(actor: Actor, id: string) {
  await buscar(actor, id);
  return (
    await contexto().tx.atividadeVersao.findMany({
      where: {
        instituicao_id: contexto().escola,
        atividadeId: id,
        ...(actor.perfil === 'psicologo'
          ? { status: { not: 'rascunho' as const }, designacoes_curadoria: { some: designada() } }
          : {}),
      },
      orderBy: { numero: 'desc' },
    })
  ).map(dto);
}
