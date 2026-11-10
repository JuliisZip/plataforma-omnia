/*
 * Serviço responsável pelo progresso do aluno durante uma atividade.
 *
 * Durante o desenvolvimento com mocks:
 * - registra quando uma atividade é iniciada;
 * - salva a etapa mais avançada alcançada;
 * - mantém o progresso no localStorage;
 * - registra a conclusão da atividade;
 * - registra quando o feedback foi enviado.
 *
 * O mesmo registro é utilizado pelo Dashboard do Aluno para identificar
 * atividades pendentes, em andamento e concluídas.
 */

import api from "./api";

import {
  mockAlunoAtual,
} from "../mocks/alunoMocks";

import type {
  RegistroProgressoAluno,
} from "../types/aluno.types";

interface RespostaProgressoAluno {
  success: boolean;

  data:
    RegistroProgressoAluno;

  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_PROGRESSO_ALUNO_MOCK =
  "omnia:progresso-aluno";

const EVENTO_PROGRESSO_ALUNO_ATUALIZADO =
  "omnia:progresso-aluno-atualizado";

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

/* Lê todos os registros de progresso armazenados no localStorage. */
function getProgressosMock():
  RegistroProgressoAluno[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_PROGRESSO_ALUNO_MOCK,
      );

    if (!dados) {
      return [];
    }

    return JSON.parse(
      dados,
    ) as RegistroProgressoAluno[];
  } catch {
    return [];
  }
}

/* Salva todos os registros de progresso no localStorage. */
function setProgressosMock(
  progressos:
    RegistroProgressoAluno[],
): void {
  localStorage.setItem(
    CHAVE_PROGRESSO_ALUNO_MOCK,
    JSON.stringify(
      progressos,
    ),
  );
}

/* Informa aos componentes que o progresso do aluno foi atualizado. */
function dispararEventoAtualizacao():
  void {
  window.dispatchEvent(
    new CustomEvent(
      EVENTO_PROGRESSO_ALUNO_ATUALIZADO,
    ),
  );
}

/* Limita o número da etapa aos valores válidos da atividade. */
function normalizarPassoAtual(
  passoAtual: number,
  totalPassos: number,
): number {
  const totalSeguro =
    Math.max(
      totalPassos,
      1,
    );

  return Math.min(
    Math.max(
      passoAtual,
      1,
    ),
    totalSeguro,
  );
}

/* Localiza o progresso do aluno atual em uma atividade. */
function getProgressoMock(
  atividadeId: string,
): RegistroProgressoAluno |
  undefined {
  return getProgressosMock()
    .find(
      (registro) =>
        registro.alunoId ===
          mockAlunoAtual.id &&
        registro.atividadeId ===
          atividadeId,
    );
}

/* Cria ou atualiza um registro de progresso no localStorage. */
function salvarProgressoMock(
  registro:
    RegistroProgressoAluno,
): void {
  const progressos =
    getProgressosMock();

  const indiceExistente =
    progressos.findIndex(
      (item) =>
        item.alunoId ===
          registro.alunoId &&
        item.atividadeId ===
          registro.atividadeId,
    );

  if (
    indiceExistente >=
    0
  ) {
    progressos[
      indiceExistente
    ] = registro;
  } else {
    progressos.push(
      registro,
    );
  }

  setProgressosMock(
    progressos,
  );

  dispararEventoAtualizacao();
}

/* Inicia a atividade ou retorna o progresso já existente. */
export async function iniciarOuObterProgressoAtividadeAluno(
  atividadeId: string,
  totalPassos: number,
): Promise<RegistroProgressoAluno> {
  if (USAR_MOCK) {
    await aguardar(
      150,
    );

    const existente =
      getProgressoMock(
        atividadeId,
      );

    if (existente) {
      const atualizado:
        RegistroProgressoAluno = {
          ...existente,

          totalPassos:
            Math.max(
              totalPassos,
              1,
            ),

          passoAtual:
            normalizarPassoAtual(
              existente.passoAtual,
              totalPassos,
            ),
        };

      salvarProgressoMock(
        atualizado,
      );

      return atualizado;
    }

    const novoRegistro:
      RegistroProgressoAluno = {
        alunoId:
          mockAlunoAtual.id,

        atividadeId,

        passoAtual:
          1,

        totalPassos:
          Math.max(
            totalPassos,
            1,
          ),

        concluida:
          false,

        feedbackEnviado:
          false,

        atualizadoEm:
          new Date()
            .toISOString(),
      };

    salvarProgressoMock(
      novoRegistro,
    );

    return novoRegistro;
  }

  const response =
    await api.post<RespostaProgressoAluno>(
      `/aluno/atividades/${atividadeId}/iniciar`,
      {
        totalPassos,
      },
    );

  return response.data.data;
}

/* Salva a etapa mais avançada alcançada pelo aluno. */
export async function salvarPassoAtualAtividadeAluno(
  atividadeId: string,
  passoAtual: number,
  totalPassos: number,
): Promise<RegistroProgressoAluno> {
  if (USAR_MOCK) {
    await aguardar(
      120,
    );

    const existente =
      getProgressoMock(
        atividadeId,
      );

    const passoNormalizado =
      normalizarPassoAtual(
        passoAtual,
        totalPassos,
      );

    const maiorPasso =
      Math.max(
        existente
          ?.passoAtual ??
          1,

        passoNormalizado,
      );

    const registro:
      RegistroProgressoAluno = {
        alunoId:
          mockAlunoAtual.id,

        atividadeId,

        passoAtual:
          maiorPasso,

        totalPassos:
          Math.max(
            totalPassos,
            1,
          ),

        concluida:
          existente
            ?.concluida ??
          false,

        feedbackEnviado:
          existente
            ?.feedbackEnviado ??
          false,

        atualizadoEm:
          new Date()
            .toISOString(),
      };

    salvarProgressoMock(
      registro,
    );

    return registro;
  }

  const response =
    await api.patch<RespostaProgressoAluno>(
      `/aluno/atividades/${atividadeId}/progresso`,
      {
        passoAtual,
        totalPassos,
      },
    );

  return response.data.data;
}

/* Marca a atividade como concluída pelo aluno. */
export async function concluirAtividadeAluno(
  atividadeId: string,
  totalPassos: number,
): Promise<RegistroProgressoAluno> {
  if (USAR_MOCK) {
    await aguardar(
      180,
    );

    const existente =
      getProgressoMock(
        atividadeId,
      );

    const registro:
      RegistroProgressoAluno = {
        alunoId:
          mockAlunoAtual.id,

        atividadeId,

        passoAtual:
          Math.max(
            totalPassos,
            1,
          ),

        totalPassos:
          Math.max(
            totalPassos,
            1,
          ),

        concluida:
          true,

        feedbackEnviado:
          existente
            ?.feedbackEnviado ??
          false,

        atualizadoEm:
          new Date()
            .toISOString(),
      };

    salvarProgressoMock(
      registro,
    );

    return registro;
  }

  const response =
    await api.patch<RespostaProgressoAluno>(
      `/aluno/atividades/${atividadeId}/concluir`,
    );

  return response.data.data;
}

/* Marca o feedback da atividade como enviado. */
export async function marcarFeedbackEnviadoAtividadeAluno(
  atividadeId: string,
): Promise<RegistroProgressoAluno> {
  if (USAR_MOCK) {
    await aguardar(
      120,
    );

    const existente =
      getProgressoMock(
        atividadeId,
      );

    if (
      !existente ||
      !existente.concluida
    ) {
      throw new Error(
        "A atividade precisa estar concluída antes do feedback.",
      );
    }

    const atualizado:
      RegistroProgressoAluno = {
        ...existente,

        feedbackEnviado:
          true,

        atualizadoEm:
          new Date()
            .toISOString(),
      };

    salvarProgressoMock(
      atualizado,
    );

    return atualizado;
  }

  const response =
    await api.patch<RespostaProgressoAluno>(
      `/aluno/atividades/${atividadeId}/feedback-enviado`,
    );

  return response.data.data;
}

export {
  EVENTO_PROGRESSO_ALUNO_ATUALIZADO,
};