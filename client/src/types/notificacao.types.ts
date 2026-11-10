/*
 * Define os tipos utilizados pela Central de Notificações.
 *
 * As notificações podem ser direcionadas aos perfis:
 * - professor;
 * - psicólogo;
 * - aluno.
 */

export type PerfilDestinoNotificacao =
  | "professor"
  | "psicologo"
  | "aluno";

export type TipoNotificacao =
  | "atividade_reenviada"
  | "ajustes_solicitados"
  | "atividade_aprovada"
  | "atividade_recusada"
  | "atividade_disponibilizada";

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