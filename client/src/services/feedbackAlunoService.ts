/*
 * Serviço responsável pelos feedbacks enviados pelo aluno.
 *
 * Durante o desenvolvimento com mocks:
 * - armazena os feedbacks no localStorage;
 * - mantém somente um feedback por aluno e atividade;
 * - registra o feedback como enviado no progresso do aluno.
 *
 * Posteriormente, o mesmo fluxo será integrado à API.
 */

import api from "./api";

import {
  mockAlunoAtual,
} from "../mocks/alunoMocks";

import {
  marcarFeedbackEnviadoAtividadeAluno,
} from "./progressoAlunoService";

import type {
  EnviarFeedbackAtividadeAlunoPayload,
  FeedbackAtividadeAluno,
} from "../types/aluno.types";

interface RespostaFeedbackAluno {
  success: boolean;

  data:
    FeedbackAtividadeAluno;

  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_FEEDBACKS_ALUNO_MOCK =
  "omnia:feedbacks-aluno";

/* Simula o tempo de resposta da API. */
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

/* Lê todos os feedbacks armazenados no localStorage. */
function getFeedbacksMock():
  FeedbackAtividadeAluno[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_FEEDBACKS_ALUNO_MOCK,
      );

    if (!dados) {
      return [];
    }

    return JSON.parse(
      dados,
    ) as FeedbackAtividadeAluno[];
  } catch {
    return [];
  }
}

/* Salva todos os feedbacks no localStorage. */
function setFeedbacksMock(
  feedbacks:
    FeedbackAtividadeAluno[],
): void {
  localStorage.setItem(
    CHAVE_FEEDBACKS_ALUNO_MOCK,
    JSON.stringify(
      feedbacks,
    ),
  );
}

/* Busca o feedback já enviado para uma atividade. */
export async function getFeedbackAtividadeAluno(
  atividadeId: string,
): Promise<
  FeedbackAtividadeAluno | null
> {
  if (USAR_MOCK) {
    await aguardar(
      120,
    );

    return (
      getFeedbacksMock()
        .find(
          (feedback) =>
            feedback.alunoId ===
              mockAlunoAtual.id &&
            feedback.atividadeId ===
              atividadeId,
        ) ??
      null
    );
  }

  try {
    const response =
      await api.get<RespostaFeedbackAluno>(
        `/aluno/atividades/${atividadeId}/feedback`,
      );

    return response.data.data;
  } catch {
    return null;
  }
}

/* Envia e persiste o feedback pós-atividade. */
export async function enviarFeedbackAtividadeAluno(
  payload:
    EnviarFeedbackAtividadeAlunoPayload,
): Promise<FeedbackAtividadeAluno> {
  if (USAR_MOCK) {
    await aguardar(
      250,
    );

    const feedbacks =
      getFeedbacksMock();

    const existente =
      feedbacks.find(
        (feedback) =>
          feedback.alunoId ===
            mockAlunoAtual.id &&
          feedback.atividadeId ===
            payload.atividadeId,
      );

    /*
     * Caso o feedback já exista, devolve o registro anterior.
     * Assim evitamos duplicidade durante testes ou duplo clique.
     */
    if (existente) {
      await marcarFeedbackEnviadoAtividadeAluno(
        payload.atividadeId,
      );

      return existente;
    }

    const novoFeedback:
      FeedbackAtividadeAluno = {
        id:
          `feedback-${mockAlunoAtual.id}-${payload.atividadeId}-${Date.now()}`,

        alunoId:
          mockAlunoAtual.id,

        atividadeId:
          payload.atividadeId,

        sentimento:
          payload.sentimento,

        nivelAjuda:
          payload.nivelAjuda,

        recursosAjudaram:
          payload.recursosAjudaram,

        comentario:
          payload.comentario
            ?.trim() ||
          undefined,

        enviadoEm:
          new Date()
            .toISOString(),
      };

    feedbacks.push(
      novoFeedback,
    );

    setFeedbacksMock(
      feedbacks,
    );

    await marcarFeedbackEnviadoAtividadeAluno(
      payload.atividadeId,
    );

    return novoFeedback;
  }

  const response =
    await api.post<RespostaFeedbackAluno>(
      `/aluno/atividades/${payload.atividadeId}/feedback`,
      payload,
    );

  return response.data.data;
}