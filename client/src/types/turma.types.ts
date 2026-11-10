/*
 * Tipos relacionados à Gestão de Turmas.
 *
 * Este arquivo define:
 * - alunos;
 * - turmas;
 * - neurodivergências dos alunos;
 * - situação de acompanhamento;
 * - matrícula;
 * - dados necessários para organização por série.
 *
 * A estrutura também é reutilizada pelo fluxo de Aplicação
 * de Atividades, evitando cadastros duplicados de alunos.
 */

import type {
  Atipicidade,
} from "./atividade.types";

/*
 * Representa um aluno pertencente a uma turma.
 *
 * O aluno possui uma neurodivergência principal utilizada
 * para identificação visual no sistema.
 *
 * O campo emAcompanhamento indica se o professor marcou
 * aquele aluno para acompanhamento individual.
 *
 * matricula:
 * Identificação acadêmica do aluno.
 *
 * O campo permanece opcional temporariamente para manter
 * compatibilidade com dados mock antigos já armazenados
 * no navegador.
 */
export interface AlunoResumo {
  id: string;

  nome: string;

  matricula?: string;

  atipicidade:
    Atipicidade;

  emAcompanhamento:
    boolean;
}

/*
 * Representa uma turma do professor.
 *
 * serie:
 * Agrupamento acadêmico utilizado na tela de Gestão de Turmas,
 * por exemplo "5º Ano".
 *
 * nome:
 * Identificação completa da turma,
 * por exemplo "5º Ano A".
 */
export interface Turma {
  id: string;

  nome: string;

  serie: string;

  anoLetivo: number;

  quantidadeAlunos:
    number;

  alunos:
    AlunoResumo[];
}

/*
 * Representa uma série e suas respectivas turmas.
 *
 * Este tipo será utilizado pela página Minhas Turmas
 * para apresentar a estrutura:
 *
 * 5º Ano
 * ├── 5º Ano A
 * └── 5º Ano B
 */
export interface SerieComTurmas {
  serie: string;

  quantidadeTurmas:
    number;

  quantidadeAlunos:
    number;

  turmas:
    Turma[];
}