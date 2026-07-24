import type {
  ItemFilaCuradoria,
} from "../types/curadoria.types";

export const mockFilaCuradoria:
  ItemFilaCuradoria[] = [
    {
      id: "curadoria-1",
      atividadeId: "1",
      titulo:
        "Ciclo da água — adaptado para TDAH",
      professorNome: "Ana Martins",
      disciplina: "Ciências",
      atipicidade: "tdah",
      enviadoEm:
        "2026-07-23T14:30:00.000Z",
    },
    {
      id: "curadoria-2",
      atividadeId: "2",
      titulo:
        "Leitura guiada — apoio para dislexia",
      professorNome: "Carlos Mendes",
      disciplina: "Português",
      atipicidade: "dislexia",
      enviadoEm:
        "2026-07-22T16:00:00.000Z",
    },
    {
      id: "curadoria-3",
      atividadeId: "6",
      titulo:
        "Rotina visual e organização diária",
      professorNome: "Fernanda Alves",
      disciplina: "Projeto de Vida",
      atipicidade: "tea",
      enviadoEm:
        "2026-07-21T10:20:00.000Z",
    },
    {
      id: "curadoria-4",
      atividadeId: "7",
      titulo:
        "Sequência lógica com apoio visual",
      professorNome: "Marcos Ribeiro",
      disciplina: "Matemática",
      atipicidade: "tdah",
      enviadoEm:
        "2026-07-20T13:15:00.000Z",
    },
  ];