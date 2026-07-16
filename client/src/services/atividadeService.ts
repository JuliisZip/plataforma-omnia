import api from "./api";

import {
  mockAtividades,
  mockAtividadesDetalhadas,
} from "../mocks/atividadeMocks";

import type {
  AplicacaoAtividade,
  AplicarAtividadePayload,
  Atividade,
  AtividadeDetalhada,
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

interface RespostaAtividade {
  success: boolean;
  data: AtividadeDetalhada;
  message?: string;
}

export async function getAtividadeById(
  id: string,
): Promise<AtividadeDetalhada> {
  if (USAR_MOCK) {
    await aguardar(400);

    const atividade =
      mockAtividadesDetalhadas.find(
        (item) => item.id === id,
      );

    if (!atividade) {
      throw new Error(
        "ATIVIDADE_NAO_ENCONTRADA",
      );
    }

    return atividade;
  }

  const response =
    await api.get<RespostaAtividade>(
      `/atividades/${id}`,
    );

  return response.data.data;
}

const SIMULAR_ERRO_APLICACAO =
  import.meta.env.VITE_SIMULAR_ERRO_APLICACAO === "true";

interface RespostaAplicacaoAtividade {
  success: boolean;
  data: AplicacaoAtividade;
  message?: string;
}

export async function applyAtividade(
  payload: AplicarAtividadePayload,
): Promise<AplicacaoAtividade> {
  if (USAR_MOCK) {
    await aguardar(700);

    if (
      SIMULAR_ERRO_APLICACAO
    ) {
      throw new Error(
        "ERRO_SIMULADO_APLICACAO",
      );
    }

    return {
      id: crypto.randomUUID(),
      atividadeId: payload.atividadeId,
      turmaId: payload.turmaId,
      aplicadaEm: new Date().toISOString(),
    };
  }

  const response =
    await api.post<RespostaAplicacaoAtividade>(
      `/atividades/${payload.atividadeId}/aplicacoes`,
      payload,
    );

  return response.data.data;
}