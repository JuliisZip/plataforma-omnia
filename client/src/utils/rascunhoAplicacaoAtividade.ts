import type { AplicarAtividadePayload } from '../types/atividade.types';

type ResumoEnvio = Pick<AplicarAtividadePayload, 'dataInicio' | 'dataEncerramento' | 'tipoDestinatario'> & {
  turmaNome: string;
  quantidade: number;
};
let usuario: string | null = null;
let escola: string | null = null;
const rascunhos = new Map<string, AplicarAtividadePayload>();
const envios = new Map<string, ResumoEnvio>();
export function definirEscopoRascunhos(ator: string | null, instituicao: string | null) {
  if (ator !== usuario || instituicao !== escola) {
    rascunhos.clear();
    envios.clear();
  }
  usuario = ator;
  escola = instituicao;
}
export function saveRascunhoAplicacao(payload: AplicarAtividadePayload) {
  if (usuario && escola) rascunhos.set(payload.atividadeId, structuredClone(payload));
}
export function getRascunhoAplicacao(id: string) {
  return rascunhos.get(id) ?? null;
}
export function deleteRascunhoAplicacao(id: string) {
  rascunhos.delete(id);
}
export function registrarEnvio(p: AplicarAtividadePayload, turmaNome: string) {
  if (usuario && escola)
    envios.set(p.atividadeId, {
      dataInicio: p.dataInicio,
      dataEncerramento: p.dataEncerramento,
      tipoDestinatario: p.tipoDestinatario,
      quantidade: p.alunosIds.length,
      turmaNome,
    });
}
export function getResumoEnvio(id: string) {
  return envios.get(id);
}
export function removerLegado() {
  const chaves = [
    'token',
    'omnia:respostas-aluno',
    'omnia:progresso-aluno',
    'omnia:feedbacks-aluno',
    'omnia:notificacoes',
    'omnia:validacoes-curadoria',
    'omnia:aplicacoes-atividades',
  ];
  for (const armazenamento of [localStorage, sessionStorage])
    for (const k of Object.keys(armazenamento))
      if (chaves.includes(k) || k.startsWith('omnia:rascunho-aplicacao:')) armazenamento.removeItem(k);
}
