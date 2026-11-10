/*
 * Serviço responsável por consultar o histórico de validações da curadoria.
 * Durante o desenvolvimento com mocks, utiliza os registros armazenados no
 * localStorage. Quando os mocks forem desativados, utiliza a API do Omnia.
 */

import api from "./api";

import type {
  RegistroValidacaoCuradoria,
} from "../types/curadoria.types";

interface RespostaHistoricoValidacoes {
  success: boolean;
  data: RegistroValidacaoCuradoria[];
  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_VALIDACOES_MOCK =
  "omnia:validacoes-curadoria";

/* Simula o tempo de resposta da API. */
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

/* Lê o histórico salvo no localStorage. */
function getHistoricoMock():
  RegistroValidacaoCuradoria[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_VALIDACOES_MOCK,
      );

    if (!dados) {
      return [];
    }

    return JSON.parse(
      dados,
    ) as RegistroValidacaoCuradoria[];
  } catch {
    return [];
  }
}

/* Ordena o histórico da revisão mais recente para a mais antiga. */
function ordenarHistorico(
  registros:
    RegistroValidacaoCuradoria[],
): RegistroValidacaoCuradoria[] {
  return [...registros].sort(
    (registroA, registroB) =>
      new Date(
        registroB.validadoEm,
      ).getTime() -
      new Date(
        registroA.validadoEm,
      ).getTime(),
  );
}

/* Busca o histórico completo de validações. */
export async function getHistoricoValidacoes(): Promise<
  RegistroValidacaoCuradoria[]
> {
  if (USAR_MOCK) {
    await aguardar(400);

    return ordenarHistorico(
      getHistoricoMock(),
    );
  }

  const response =
    await api.get<RespostaHistoricoValidacoes>(
      "/curadoria/historico",
    );

  return ordenarHistorico(
    response.data.data,
  );
}