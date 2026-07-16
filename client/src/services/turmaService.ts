import api from "./api";

import { mockTurmas } from "../mocks/turmaMocks";

import type { Turma } from "../types/turma.types";

interface RespostaTurmas {
  success: boolean;
  data: Turma[];
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK === "true";

function aguardar(tempoMilissegundos: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, tempoMilissegundos);
  });
}

export async function getTurmas(): Promise<Turma[]> {
  if (USAR_MOCK) {
    await aguardar(300);

    return mockTurmas;
  }

  const response =
    await api.get<RespostaTurmas>("/turmas");

  return response.data.data;
}