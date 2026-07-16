import type { Turma } from "../types/turma.types";

export const mockTurmas: Turma[] = [
  {
    id: "turma-1",
    nome: "5º Ano A",
    anoLetivo: 2026,
    quantidadeAlunos: 4,
    alunos: [
      {
        id: "aluno-1",
        nome: "Lucas Martins",
      },
      {
        id: "aluno-2",
        nome: "Mariana Oliveira",
      },
      {
        id: "aluno-3",
        nome: "Gabriel Souza",
      },
      {
        id: "aluno-4",
        nome: "Ana Clara Lima",
      },
    ],
  },
  {
    id: "turma-2",
    nome: "5º Ano B",
    anoLetivo: 2026,
    quantidadeAlunos: 3,
    alunos: [
      {
        id: "aluno-5",
        nome: "Pedro Henrique",
      },
      {
        id: "aluno-6",
        nome: "Beatriz Alves",
      },
      {
        id: "aluno-7",
        nome: "Rafael Santos",
      },
    ],
  },
  {
    id: "turma-3",
    nome: "6º Ano A",
    anoLetivo: 2026,
    quantidadeAlunos: 3,
    alunos: [
      {
        id: "aluno-8",
        nome: "Sofia Costa",
      },
      {
        id: "aluno-9",
        nome: "Matheus Rocha",
      },
      {
        id: "aluno-10",
        nome: "Laura Ferreira",
      },
    ],
  },
];