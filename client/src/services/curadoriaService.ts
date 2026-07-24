import api from "./api";

import {
  mockFilaCuradoria,
} from "../mocks/curadoriaMocks";

import type {
  FiltrosFilaCuradoria,
  ItemFilaCuradoria,
} from "../types/curadoria.types";

interface RespostaFilaCuradoria {
  success: boolean;
  data: ItemFilaCuradoria[];
  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK === "true";

function aguardar(
  tempoMilissegundos: number,
): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(
      resolve,
      tempoMilissegundos,
    );
  });
}

function filtrarFilaMock(
  filtros: FiltrosFilaCuradoria,
): ItemFilaCuradoria[] {
  return mockFilaCuradoria
    .filter((item) => {
      if (
        !filtros.atipicidade ||
        filtros.atipicidade === "todas"
      ) {
        return true;
      }

      return (
        item.atipicidade ===
        filtros.atipicidade
      );
    })
    .sort(
      (itemA, itemB) =>
        new Date(
          itemA.enviadoEm,
        ).getTime() -
        new Date(
          itemB.enviadoEm,
        ).getTime(),
    );
}

export async function getFilaCuradoria(
  filtros: FiltrosFilaCuradoria = {},
): Promise<ItemFilaCuradoria[]> {
  if (USAR_MOCK) {
    await aguardar(500);

    return filtrarFilaMock(filtros);
  }

  const response =
    await api.get<RespostaFilaCuradoria>(
      "/curadoria/fila",
      {
        params: filtros,
      },
    );

  return response.data.data;
}