/*
 * Dados simulados utilizados na Gestão de Turmas.
 *
 * Estes alunos e turmas são compartilhados com:
 * - aplicação de atividades;
 * - Gestão de Turmas;
 * - acompanhamento dos alunos;
 * - futuramente, histórico de atividades publicadas.
 *
 * Os IDs existentes foram preservados para não quebrar
 * os fluxos já implementados no projeto.
 */

import type {
  Turma,
} from "../types/turma.types";

/*
 * Turmas simuladas do professor.
 */
export const mockTurmas: Turma[] = [
  {
    id: "turma-1",

    nome: "5º Ano A",

    serie: "5º Ano",

    anoLetivo: 2026,

    quantidadeAlunos: 4,

    alunos: [
      {
        id: "aluno-1",

        nome: "Lucas Martins",

        atipicidade:
          "tdah",

        emAcompanhamento:
          true,
      },

      {
        id: "aluno-2",

        nome:
          "Mariana Oliveira",

        atipicidade:
          "dislexia",

        emAcompanhamento:
          false,
      },

      {
        id: "aluno-3",

        nome:
          "Gabriel Souza",

        atipicidade:
          "tea",

        emAcompanhamento:
          true,
      },

      {
        id: "aluno-4",

        nome:
          "Ana Clara Lima",

        atipicidade:
          "tdah",

        emAcompanhamento:
          false,
      },
    ],
  },

  {
    id: "turma-2",

    nome: "5º Ano B",

    serie: "5º Ano",

    anoLetivo: 2026,

    quantidadeAlunos: 3,

    alunos: [
      {
        id: "aluno-5",

        nome:
          "Pedro Henrique",

        atipicidade:
          "tea",

        emAcompanhamento:
          false,
      },

      {
        id: "aluno-6",

        nome:
          "Beatriz Alves",

        atipicidade:
          "dislexia",

        emAcompanhamento:
          true,
      },

      {
        id: "aluno-7",

        nome:
          "Rafael Santos",

        atipicidade:
          "tdah",

        emAcompanhamento:
          false,
      },
    ],
  },

  {
    id: "turma-3",

    nome: "6º Ano A",

    serie: "6º Ano",

    anoLetivo: 2026,

    quantidadeAlunos: 3,

    alunos: [
      {
        id: "aluno-8",

        nome:
          "Sofia Costa",

        atipicidade:
          "dislexia",

        emAcompanhamento:
          false,
      },

      {
        id: "aluno-9",

        nome:
          "Matheus Rocha",

        atipicidade:
          "tea",

        emAcompanhamento:
          true,
      },

      {
        id: "aluno-10",

        nome:
          "Laura Ferreira",

        atipicidade:
          "tdah",

        emAcompanhamento:
          false,
      },
    ],
  },
];