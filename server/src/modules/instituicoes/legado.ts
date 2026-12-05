import { Prisma } from '@prisma/client';
import { z, uuidSchema as uuid } from '../../shared/validation.js';
import { AppError } from '../../shared/errors.js';
import { contexto } from './contexto.js';

// Somente o importador operacional grava candidatos. O corpo HTTP de aprovação
// jamais fornece tabela, chaves ou instituição a aplicar.
const chave = z.object({ id: uuid }).strict();
const porAluno = z.object({ aplicacaoId: uuid, alunoId: uuid }).strict();
const vinculo = chave.extend({ vinculoId: uuid });
const acoes = {
  turma: (x: unknown, e: string) => {
    const { id } = chave.parse(x);
    return Prisma.sql`UPDATE turmas t SET instituicao_id=${e}::uuid WHERE id=${id}::uuid AND instituicao_id IS NULL AND NOT EXISTS (SELECT FROM turmas outra WHERE outra.instituicao_id=${e}::uuid AND (outra.professor_id,outra.nome,outra.ano_letivo)=(t.professor_id,t.nome,t.ano_letivo))`;
  },
  atividade: (x: unknown, e: string) => {
    const { id, vinculoId } = vinculo.parse(x);
    return Prisma.sql`UPDATE atividades a SET instituicao_id=${e}::uuid,autor_vinculo_id=v.id FROM vinculos_institucionais v WHERE a.id=${id}::uuid AND a.instituicao_id IS NULL AND v.id=${vinculoId}::uuid AND v.usuario_id=a.autor_id AND v.instituicao_id=${e}::uuid AND v.confirmado_em<=a.criado_em AND tstzrange(v.inicio_em,v.fim_em,'[)') @> a.criado_em`;
  },
  versao: (x: unknown, e: string) => {
    const { id } = chave.parse(x);
    return Prisma.sql`UPDATE atividade_versoes SET instituicao_id=${e}::uuid WHERE id=${id}::uuid AND instituicao_id IS NULL`;
  },
  parecer: (x: unknown, e: string) => {
    const { id, designacaoId } = chave.extend({ designacaoId: uuid }).parse(x);
    return Prisma.sql`UPDATE curadorias c SET instituicao_id=${e}::uuid,designacao_id=d.id FROM designacoes_curadoria d WHERE c.id=${id}::uuid AND c.instituicao_id IS NULL AND d.id=${designacaoId}::uuid AND tstzrange(d.inicio_em,d.fim_em,'[)') @> c.criado_em`;
  },
  aplicacao: (x: unknown, e: string) => {
    const { id, responsabilidadeId } = chave.extend({ responsabilidadeId: uuid }).parse(x);
    return Prisma.sql`UPDATE aplicacoes a SET instituicao_id=${e}::uuid,responsabilidade_id=r.id FROM responsabilidades_docentes r WHERE a.id=${id}::uuid AND a.instituicao_id IS NULL AND r.id=${responsabilidadeId}::uuid AND tstzrange(r.inicio_em,r.fim_em,'[)') @> a.aplicada_em`;
  },
  destinatario: (x: unknown, e: string) => {
    const { aplicacaoId, alunoId, periodoId } = porAluno.extend({ periodoId: uuid }).parse(x);
    return Prisma.sql`UPDATE aplicacao_alunos d SET instituicao_id=${e}::uuid,turma_id=a.turma_id,periodo_matricula_id=p.id FROM aplicacoes a,periodos_matricula p WHERE d.aplicacao_id=${aplicacaoId}::uuid AND d.aluno_id=${alunoId}::uuid AND d.instituicao_id IS NULL AND a.id=d.aplicacao_id AND a.instituicao_id=${e}::uuid AND p.id=${periodoId}::uuid AND tstzrange(p.inicio_em,p.fim_em,'[)') @> a.aplicada_em`;
  },
  progresso: (x: unknown, e: string) => individual('progresso_atividades', x, e),
  resposta: (x: unknown, e: string) => individual('respostas', x, e),
  feedback: (x: unknown, e: string) => individual('feedbacks', x, e),
  favorito: (x: unknown, e: string) => {
    const { usuarioId, atividadeId } = z.object({ usuarioId: uuid, atividadeId: uuid }).strict().parse(x);
    return Prisma.sql`UPDATE favoritos f SET instituicao_id=${e}::uuid FROM atividades a WHERE a.id=${atividadeId}::uuid AND a.autor_id=${usuarioId}::uuid AND f.usuario_id=a.autor_id AND f.atividade_id=a.id AND f.instituicao_id IS NULL`;
  },
  aviso: (x: unknown, e: string) => {
    const { id, aplicacaoId } = chave.extend({ aplicacaoId: uuid }).parse(x);
    return Prisma.sql`UPDATE notificacoes n SET instituicao_id=${e}::uuid,aplicacao_id=a.id FROM aplicacoes a JOIN atividade_versoes v ON v.id=a.versao_id WHERE n.id=${id}::uuid AND n.instituicao_id IS NULL AND a.id=${aplicacaoId}::uuid AND n.atividade_id=v.atividade_id`;
  },
};
function individual(tabela: 'progresso_atividades' | 'feedbacks' | 'respostas', x: unknown, e: string) {
  const { alunoId, aplicacaoId } = porAluno.parse(x);
  return Prisma.sql`UPDATE ${Prisma.raw(tabela)} SET instituicao_id=${e}::uuid WHERE aluno_id=${alunoId}::uuid AND aplicacao_id=${aplicacaoId}::uuid AND instituicao_id IS NULL`;
}

export async function aprovarLote(lote: string) {
  const { tx, escola, ator, vinculo } = contexto();
  const itens = await tx.conciliacao_legado.findMany({
    where: { lote_id: lote, instituicao_candidata_id: escola },
  });
  if (!itens.length) throw new AppError(404, 'NOT_FOUND', 'Lote não encontrado.');
  if (itens.every((i) => i.estado === 'confirmado')) return 0;
  const ordem = Object.keys(acoes);
  for (const i of itens.sort((a, b) => ordem.indexOf(a.tabela_origem) - ordem.indexOf(b.tabela_origem))) {
    if (i.estado !== 'pendente' || !i.referencia_fonte || !Object.hasOwn(acoes, i.tabela_origem))
      throw new AppError(409, 'UNRESOLVED', 'Lote requer conciliação.');
    const comando = acoes[i.tabela_origem as keyof typeof acoes](JSON.parse(i.chave_origem), escola);
    if ((await tx.$executeRaw(comando)) !== 1)
      throw new AppError(409, 'UNRESOLVED', 'Registro sem correspondência comprovada.');
    await tx.conciliacao_legado.update({
      where: { id: i.id },
      data: { estado: 'confirmado', revisor_id: ator },
    });
  }
  await tx.eventos_gestao.create({
    data: {
      instituicao_id: escola,
      ator_usuario_id: ator,
      ator_vinculo_id: vinculo,
      operacao: 'aprovar',
      entidade: 'lote',
      chave_recurso: lote,
      motivo: 'Conciliação institucional confirmada',
      referencia_lote: lote,
    },
  });
  return itens.length;
}
