import api from "./api";
import type { Atividade, AtividadeDetalhada, Atipicidade, FiltrosAtividade, AplicacaoAtividade, AplicarAtividadePayload, TipoDestinatario } from "../types/atividade.types";

export interface CriarAtividadeRascunhoPayload {
  titulo: string; disciplina: string; nivelEnsino: string; tempoEstimadoMinutos: number;
  atipicidade: Atipicidade; descricao: string; objetivosAprendizagem: string[]; instrucoesAplicacao: string[];
  adaptacoesPropostas?: string[];
}
// Compatibilidade das telas até o módulo de aplicações. Nenhuma publicação fictícia é criada.
export interface AplicacaoAtividadeSalvaMock {
  id: string; atividadeId: string; versaoId: string; turmaId: string; tipoDestinatario: TipoDestinatario;
  alunosIds: string[]; dataInicio: string; dataEncerramento: string; observacoes?: string;
  enviarNotificacao: boolean; aplicadaEm: string; professorNome: string;
}
export async function criarAtividadeRascunho(payload: CriarAtividadeRascunhoPayload): Promise<AtividadeDetalhada> {
  return (await api.post('/atividades', payload)).data.data;
}
export async function enviarAtividadeParaCuradoria(atividade: AtividadeDetalhada): Promise<AtividadeDetalhada> {
  return (await api.patch(`/atividades/${atividade.id}/enviar-curadoria`, { versaoId: atividade.versaoId })).data.data;
}
export async function editarAtividade(id: string, versaoId: string, payload: CriarAtividadeRascunhoPayload): Promise<AtividadeDetalhada> {
  return (await api.patch(`/atividades/${id}`, { ...payload, versaoId })).data.data;
}
export async function getAtividades(filtros: FiltrosAtividade = {}): Promise<Atividade[]> {
  return (await api.get('/atividades', { params: filtros })).data.data;
}
export async function getAtividadeById(id: string): Promise<AtividadeDetalhada> {
  return (await api.get(`/atividades/${id}`)).data.data;
}
export async function getVersoesAtividade(id: string): Promise<AtividadeDetalhada[]> {
  return (await api.get(`/atividades/${id}/versoes`)).data.data;
}
// Todas as distribuições da atividade, da mais recente para a mais antiga (ordem devolvida pelo servidor).
export async function getAplicacoesAtividade(id: string): Promise<AplicacaoAtividadeSalvaMock[]> {
  const rows = (await api.get<{data: AplicacaoAtividadeSalvaMock[]}>('/aplicacoes',{params:{atividadeId:id}})).data.data;
  return rows.filter(row => row.atividadeId === id);
}
export async function getIdsAtividadesPublicadas(): Promise<string[]> { return [...new Set((await api.get<{data: AplicacaoAtividadeSalvaMock[]}>('/aplicacoes')).data.data.map(row => row.atividadeId))]; }
export async function getAtividadesPublicadas(): Promise<Atividade[]> {
  const ids = new Set(await getIdsAtividadesPublicadas());
  return (await getAtividades()).filter(activity => ids.has(activity.id));
}
export async function applyAtividade(payload: AplicarAtividadePayload): Promise<AplicacaoAtividade> {
  const activity = await getAtividadeById(payload.atividadeId);
  if (!activity.versaoId) throw new Error('Versão atual da atividade indisponível.');
  return (await api.post('/aplicacoes', { ...payload, versaoId: activity.versaoId })).data.data;
}
