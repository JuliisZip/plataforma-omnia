/*
 * Define os tipos utilizados pela Central de Notificações do Omnia.
 *
 * As notificações informam os diferentes perfis sobre acontecimentos
 * importantes no fluxo das atividades, como reenvios, solicitações
 * de ajustes, aprovações e recusas.
 */

export type PerfilDestinoNotificacao =
  | "professor"
  | "psicologo"
  | "aluno";

export type TipoNotificacao =
  | "atividade_reenviada"
  | "ajustes_solicitados"
  | "atividade_aprovada"
  | "atividade_recusada";

export interface Notificacao {
  id: string;

  perfilDestino:
    PerfilDestinoNotificacao;

  tipo:
    TipoNotificacao;

  titulo: string;
  mensagem: string;

  atividadeId?: string;

  lida: boolean;
  criadaEm: string;
}