/*
 * Serviço responsável pelas respostas produzidas pelo aluno.
 *
 * Durante o desenvolvimento com mocks:
 * - salva texto e anexos no localStorage;
 * - permite edição enquanto a atividade estiver em andamento;
 * - bloqueia alterações depois que a atividade é finalizada;
 * - mantém os arquivos disponíveis após atualizar a página.
 */

import api from "./api";

import {
  mockAlunoAtual,
} from "../mocks/alunoMocks";

import type {
  RespostaAtividadeAluno,
  SalvarRespostaAtividadeAlunoPayload,
} from "../types/aluno.types";

interface RespostaApiRespostaAluno {
  success: boolean;

  data:
    RespostaAtividadeAluno;

  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_RESPOSTAS_ALUNO =
  "omnia:respostas-aluno";

/* Simula um pequeno tempo de resposta da API. */
function aguardar(
  tempoMilissegundos: number,
): Promise<void> {
  return new Promise(
    (resolve) => {
      window.setTimeout(
        resolve,
        tempoMilissegundos,
      );
    },
  );
}

/* Lê as respostas armazenadas no localStorage. */
function getRespostasMock():
  RespostaAtividadeAluno[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_RESPOSTAS_ALUNO,
      );

    if (!dados) {
      return [];
    }

    return JSON.parse(
      dados,
    ) as RespostaAtividadeAluno[];
  } catch {
    return [];
  }
}

/* Persiste as respostas no localStorage. */
function setRespostasMock(
  respostas:
    RespostaAtividadeAluno[],
): void {
  localStorage.setItem(
    CHAVE_RESPOSTAS_ALUNO,
    JSON.stringify(
      respostas,
    ),
  );
}

/* Busca a resposta do aluno para uma atividade. */
export async function getRespostaAtividadeAluno(
  atividadeId: string,
): Promise<
  RespostaAtividadeAluno | null
> {
  if (USAR_MOCK) {
    await aguardar(
      100,
    );

    return (
      getRespostasMock()
        .find(
          (resposta) =>
            resposta.alunoId ===
              mockAlunoAtual.id &&
            resposta.atividadeId ===
              atividadeId,
        ) ??
      null
    );
  }

  try {
    const response =
      await api.get<RespostaApiRespostaAluno>(
        `/aluno/atividades/${atividadeId}/resposta`,
      );

    return response.data.data;
  } catch {
    return null;
  }
}

/*
 * Salva a resposta enquanto a atividade ainda está em andamento.
 *
 * Uma resposta finalizada não pode ser modificada.
 */
export async function salvarRespostaAtividadeAluno(
  payload:
    SalvarRespostaAtividadeAlunoPayload,
): Promise<RespostaAtividadeAluno> {
  if (USAR_MOCK) {
    await aguardar(
      100,
    );

    const respostas =
      getRespostasMock();

    const indice =
      respostas.findIndex(
        (resposta) =>
          resposta.alunoId ===
            mockAlunoAtual.id &&
          resposta.atividadeId ===
            payload.atividadeId,
      );

    const existente =
      indice >= 0
        ? respostas[
            indice
          ]
        : null;

    if (
      existente
        ?.finalizada
    ) {
      throw new Error(
        "Esta resposta já foi finalizada.",
      );
    }

    const resposta:
      RespostaAtividadeAluno = {
        alunoId:
          mockAlunoAtual.id,

        atividadeId:
          payload.atividadeId,

        texto:
          payload.texto,

        anexos:
          payload.anexos,

        finalizada:
          false,

        atualizadoEm:
          new Date()
            .toISOString(),
      };

    if (
      indice >= 0
    ) {
      respostas[
        indice
      ] = resposta;
    } else {
      respostas.push(
        resposta,
      );
    }

    setRespostasMock(
      respostas,
    );

    return resposta;
  }

  const response =
    await api.put<RespostaApiRespostaAluno>(
      `/aluno/atividades/${payload.atividadeId}/resposta`,
      payload,
    );

  return response.data.data;
}

/* Finaliza a resposta e impede novas alterações. */
export async function finalizarRespostaAtividadeAluno(
  atividadeId: string,
): Promise<RespostaAtividadeAluno> {
  if (USAR_MOCK) {
    await aguardar(
      100,
    );

    const respostas =
      getRespostasMock();

    const indice =
      respostas.findIndex(
        (resposta) =>
          resposta.alunoId ===
            mockAlunoAtual.id &&
          resposta.atividadeId ===
            atividadeId,
      );

    const existente =
      indice >= 0
        ? respostas[
            indice
          ]
        : null;

    const resposta:
      RespostaAtividadeAluno = {
        alunoId:
          mockAlunoAtual.id,

        atividadeId,

        texto:
          existente?.texto ??
          "",

        anexos:
          existente?.anexos ??
          [],

        finalizada:
          true,

        atualizadoEm:
          new Date()
            .toISOString(),
      };

    if (
      indice >= 0
    ) {
      respostas[
        indice
      ] = resposta;
    } else {
      respostas.push(
        resposta,
      );
    }

    setRespostasMock(
      respostas,
    );

    return resposta;
  }

  const response =
    await api.patch<RespostaApiRespostaAluno>(
      `/aluno/atividades/${atividadeId}/resposta/finalizar`,
    );

  return response.data.data;
}