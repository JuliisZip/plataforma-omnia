import { z, uuidSchema } from '../../shared/validation.js';

export const criterios = {
  perfil: 'Adequação ao perfil indicado', instrucoes: 'Clareza das instruções',
  carga_cognitiva: 'Carga cognitiva adequada', objetivos: 'Coerência com os objetivos pedagógicos', adaptacoes: 'Adaptações propostas adequadas',
} as const;
const criterioId = z.enum(['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes']);
const texto = z.string().trim().min(1).max(4000);
const lista = z.array(z.string().trim().min(1).max(1000)).min(1).max(50);
export const conteudo = z.object({
  titulo: z.string().trim().min(1).max(200), disciplina: z.string().trim().min(1).max(100), nivelEnsino: z.string().trim().min(1).max(80),
  tempoEstimadoMinutos: z.number().refine(Number.isInteger, 'Expected integer, received float').min(1).max(1440), atipicidade: z.enum(['tdah','tea','dislexia','geral']),
  descricao: texto, objetivosAprendizagem: lista, instrucoesAplicacao: lista,
  adaptacoesPropostas: z.array(z.string().trim().min(1).max(1000)).max(50).default([]),
}).strict();
export const versao = z.object({ versaoId: uuidSchema }).strict();
export const edicao = conteudo.extend({ versaoId: uuidSchema });
export const reenvio = versao.extend({
  respostasAjustes: z.array(z.object({ criterioId, titulo: z.string().max(200).optional(), resposta: texto }).strict()).min(1).max(5),
  conteudoAtualizado: conteudo.pick({ descricao: true, objetivosAprendizagem: true, instrucoesAplicacao: true }),
});
export const parecer = versao.extend({ avaliacoesCriterios: z.array(z.object({
  criterioId, titulo: z.string().max(200).optional(), atendido: z.boolean(), parecer: texto,
}).strict()).length(5).refine(items => new Set(items.map(i => i.criterioId)).size === 5, 'Avalie cada critério uma única vez.') });
export type Conteudo = z.infer<typeof conteudo>;
export type Parecer = z.infer<typeof parecer>;
export type Reenvio = z.infer<typeof reenvio>;
