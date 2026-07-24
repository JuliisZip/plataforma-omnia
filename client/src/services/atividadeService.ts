import api from "./api";

import {
  mockAtividades,
  mockAtividadesDetalhadas,
} from "../mocks/atividadeMocks";

import {
  getConteudoAtualizadoAtividadeMock,
  getStatusAtividadePeloFluxoMock,
} from "./curadoriaService";

import type {
  AplicacaoAtividade,
  AplicarAtividadePayload,
  Atividade,
  AtividadeDetalhada,
  FiltrosAtividade,
} from "../types/atividade.types";

interface RespostaAtividades {
  success: boolean;
  data: Atividade[];
  message?: string;
}

interface RespostaAtividadeDetalhada {
  success: boolean;
  data: AtividadeDetalhada;
  message?: string;
}

interface RespostaAplicacao {
  success: boolean;
  data: AplicacaoAtividade;
  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const SIMULAR_ERRO_APLICACAO =
  import.meta.env
    .VITE_SIMULAR_ERRO_APLICACAO ===
  "true";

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

function aplicarFluxoCuradoria(
  atividade: Atividade,
): Atividade {
  const statusFluxo =
    getStatusAtividadePeloFluxoMock(
      atividade.id,
    );

  if (!statusFluxo) {
    return atividade;
  }

  return {
    ...atividade,
    status: statusFluxo,
  };
}

function aplicarFluxoCuradoriaDetalhado(
  atividade:
    AtividadeDetalhada,
): AtividadeDetalhada {
  const statusFluxo =
    getStatusAtividadePeloFluxoMock(
      atividade.id,
    );

  const conteudoAtualizado =
    getConteudoAtualizadoAtividadeMock(
      atividade.id,
    );

  return {
    ...atividade,

    status:
      statusFluxo ??
      atividade.status,

    descricao:
      conteudoAtualizado
        ?.descricao ??
      atividade.descricao,

    objetivosAprendizagem:
      conteudoAtualizado
        ?.objetivosAprendizagem ??
      atividade
        .objetivosAprendizagem,

    instrucoesAplicacao:
      conteudoAtualizado
        ?.instrucoesAplicacao ??
      atividade
        .instrucoesAplicacao,
  };
}

function filtrarAtividadesMock(
  filtros:
    FiltrosAtividade,
): Atividade[] {
  return mockAtividades
    .map(
      aplicarFluxoCuradoria,
    )

    .filter((atividade) => {
      if (
        filtros.status &&
        filtros.status !==
          "todas" &&
        atividade.status !==
          filtros.status
      ) {
        return false;
      }

      if (filtros.busca) {
        const busca =
          filtros.busca
            .trim()
            .toLowerCase();

        if (
          busca &&
          !atividade.titulo
            .toLowerCase()
            .includes(busca) &&
          !atividade.disciplina
            .toLowerCase()
            .includes(busca)
        ) {
          return false;
        }
      }

      return true;
    });
}

export async function getAtividades(
  filtros:
    FiltrosAtividade = {},
): Promise<Atividade[]> {
  if (USAR_MOCK) {
    await aguardar(500);

    return filtrarAtividadesMock(
      filtros,
    );
  }

  const response =
    await api.get<RespostaAtividades>(
      "/atividades",
      {
        params: filtros,
      },
    );

  return response.data.data;
}

export async function getAtividadeById(
  id: string,
): Promise<AtividadeDetalhada> {
  if (USAR_MOCK) {
    await aguardar(400);

    const atividade =
      mockAtividadesDetalhadas.find(
        (item) =>
          item.id === id,
      );

    if (!atividade) {
      throw new Error(
        "ATIVIDADE_NAO_ENCONTRADA",
      );
    }

    return aplicarFluxoCuradoriaDetalhado(
      atividade,
    );
  }

  const response =
    await api.get<RespostaAtividadeDetalhada>(
      `/atividades/${id}`,
    );

  return response.data.data;
}

export async function applyAtividade(
  payload:
    AplicarAtividadePayload,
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

      atividadeId:
        payload.atividadeId,

      turmaId:
        payload.turmaId,

      aplicadaEm:
        new Date().toISOString(),
    };
  }

  const response =
    await api.post<RespostaAplicacao>(
      `/atividades/${payload.atividadeId}/aplicacoes`,
      payload,
    );

  return response.data.data;
}