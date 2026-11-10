import api from './api';

/** Contrato proposto para o backend de aprovação institucional. */
export type PerfilSolicitacao = 'professor' | 'psicologo';
export type StatusSolicitacao = 'pendente' | 'aprovada' | 'recusada';

export interface SolicitacaoAcesso {
  id: string;
  nome: string;
  email: string;
  perfil: PerfilSolicitacao;
  status: StatusSolicitacao;
  criadoEm: string;
  motivoRecusa?: string | null;
}

interface RespostaSolicitacoes {
  success: true;
  data: SolicitacaoAcesso[];
}

/** GET /api/administracao/solicitacoes-acesso (requer sessão de administrador). */
export async function getSolicitacoesAcesso(): Promise<SolicitacaoAcesso[]> {
  const resposta = await api.get<RespostaSolicitacoes>('/administracao/solicitacoes-acesso');
  return resposta.data.data;
}

/** PATCH /api/administracao/solicitacoes-acesso/:id/aprovar */
export async function aprovarSolicitacaoAcesso(id: string): Promise<void> {
  await api.patch(`/administracao/solicitacoes-acesso/${encodeURIComponent(id)}/aprovar`);
}

/** PATCH /api/administracao/solicitacoes-acesso/:id/recusar */
export async function recusarSolicitacaoAcesso(id: string, motivo: string): Promise<void> {
  await api.patch(`/administracao/solicitacoes-acesso/${encodeURIComponent(id)}/recusar`, { motivo });
}
