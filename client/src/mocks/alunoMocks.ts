/*
 * Mocks responsáveis pelos dados básicos da área do aluno.
 *
 * O aluno de teste pertence à mesma turma utilizada
 * nos mocks de turmas do professor.
 *
 * As atividades não são mais adicionadas automaticamente:
 * elas passam a surgir a partir do fluxo real de aplicação
 * realizado pelo professor.
 */

import type {
  TipoDestinatario,
} from "../types/atividade.types";

import type {
  AlunoAtual,
} from "../types/aluno.types";

export interface AplicacaoAlunoMock {
  id: string;

  atividadeId: string;
  turmaId: string;

  tipoDestinatario:
    TipoDestinatario;

  alunosIds: string[];

  professorNome: string;

  dataInicio: string;
  dataEncerramento: string;

  observacoes?: string;

  aplicadaEm: string;
}

export const mockAlunoAtual:
  AlunoAtual = {
    id:
      "aluno-1",

    nome:
      "Lucas Martins",

    turmaId:
      "turma-1",

    turmaNome:
      "5º Ano A",
  };

/*
 * Não existem mais aplicações demonstrativas fixas.
 *
 * As aplicações serão criadas pelo professor e persistidas
 * em "omnia:aplicacoes-atividades".
 */
export function getMockAplicacoesAluno():
  AplicacaoAlunoMock[] {
  return [];
}