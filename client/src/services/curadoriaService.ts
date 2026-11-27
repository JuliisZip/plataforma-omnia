import api from "./api";
import type { AtividadeRevisaoCuradoria, AvaliacaoCriterioCuradoria, FiltrosFilaCuradoria, ItemFilaCuradoria, ReenviarAtividadePayload, SolicitacaoAjustesProfessor } from "../types/curadoria.types";
export async function getFilaCuradoria(filtros: FiltrosFilaCuradoria = {}): Promise<ItemFilaCuradoria[]> {
  return (await api.get('/curadoria/fila', { params: filtros })).data.data;
}
export async function getAtividadeParaRevisao(id: string): Promise<AtividadeRevisaoCuradoria> {
  return (await api.get(`/curadoria/atividades/${id}`)).data.data;
}
export async function getSolicitacaoAjustesProfessor(id: string): Promise<SolicitacaoAjustesProfessor | null> {
  return (await api.get(`/atividades/${id}/ajustes-pendentes`)).data.data;
}
async function decidir(path: string, atividade: AtividadeRevisaoCuradoria, avaliacoes: AvaliacaoCriterioCuradoria[]) {
  await api.post(`/curadoria/${atividade.atividadeId}/${path}`, { versaoId: atividade.versaoId,
    avaliacoesCriterios: avaliacoes.map(({ criterioId, titulo, atendido, parecer }) => ({ criterioId, titulo, atendido, parecer })) });
}
export function aprovarAtividade(a: AtividadeRevisaoCuradoria, c: AvaliacaoCriterioCuradoria[]) { return decidir('aprovar', a, c); }
export function solicitarAjustesAtividade(a: AtividadeRevisaoCuradoria, c: AvaliacaoCriterioCuradoria[]) { return decidir('solicitar-ajustes', a, c); }
export function recusarAtividade(a: AtividadeRevisaoCuradoria, c: AvaliacaoCriterioCuradoria[]) { return decidir('recusar', a, c); }
export async function reenviarAtividadeAjustada(payload: ReenviarAtividadePayload): Promise<void> {
  await api.post(`/atividades/${payload.atividadeId}/reenviar`, { versaoId: payload.versaoId, respostasAjustes: payload.respostasAjustes, conteudoAtualizado: payload.conteudoAtualizado });
}
