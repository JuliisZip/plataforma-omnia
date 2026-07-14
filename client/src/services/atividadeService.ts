import api from "./api";

import { mockAtividades } from "../mocks/atividadeMocks";

import type {
  Atividade,
  FiltrosAtividade,
} from "../types/atividade.types";

interface RespostaListaAtividades {
  success: boolean;
  data: Atividade[];
  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK === "true";

function aguardar(tempoMilissegundos: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, tempoMilissegundos);
  });
}

function filtrarAtividadesMock(
  filtros: FiltrosAtividade,
): Atividade[] {
  const buscaNormalizada =
    filtros.busca?.trim().toLowerCase() ?? "";

  return mockAtividades.filter((atividade) => {
    const correspondeStatus =
      !filtros.status ||
      filtros.status === "todas" ||
      atividade.status === filtros.status;

    const correspondeBusca =
      !buscaNormalizada ||
      atividade.titulo
        .toLowerCase()
        .includes(buscaNormalizada) ||
      atividade.disciplina
        .toLowerCase()
        .includes(buscaNormalizada);

    return correspondeStatus && correspondeBusca;
  });
}

export async function getAtividades(
  filtros: FiltrosAtividade = {},
): Promise<Atividade[]> {
  if (USAR_MOCK) {
    await aguardar(400);

    return filtrarAtividadesMock(filtros);
  }

  const response =
    await api.get<RespostaListaAtividades>(
      "/atividades",
      {
        params: filtros,
      },
    );

  return response.data.data;
}