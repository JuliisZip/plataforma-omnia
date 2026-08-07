/*
 * Serviço responsável pelo gerenciamento das notificações do Omnia.
 *
 * Durante o desenvolvimento com mocks, as notificações são armazenadas
 * no localStorage.
 *
 * O serviço permite:
 * - buscar notificações;
 * - filtrar notificações por perfil;
 * - contar notificações não lidas;
 * - marcar uma notificação como lida;
 * - marcar todas as notificações como lidas.
 */

import api from "./api";

import type {
  Notificacao,
  PerfilDestinoNotificacao,
} from "../types/notificacao.types";

interface RespostaNotificacoes {
  success: boolean;
  data: Notificacao[];
  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_NOTIFICACOES_MOCK =
  "omnia:notificacoes";

const EVENTO_NOTIFICACOES_ATUALIZADAS =
  "omnia:notificacoes-atualizadas";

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

/* Lê as notificações armazenadas no localStorage. */
function getNotificacoesMock():
  Notificacao[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_NOTIFICACOES_MOCK,
      );

    if (!dados) {
      return [];
    }

    return JSON.parse(
      dados,
    ) as Notificacao[];
  } catch {
    return [];
  }
}

/* Salva a lista de notificações no localStorage. */
function setNotificacoesMock(
  notificacoes:
    Notificacao[],
): void {
  localStorage.setItem(
    CHAVE_NOTIFICACOES_MOCK,
    JSON.stringify(
      notificacoes,
    ),
  );
}

/* Informa aos componentes que a lista de notificações foi atualizada. */
function dispararEventoAtualizacao():
  void {
  window.dispatchEvent(
    new CustomEvent(
      EVENTO_NOTIFICACOES_ATUALIZADAS,
    ),
  );
}

/* Ordena as notificações da mais recente para a mais antiga. */
function ordenarNotificacoes(
  notificacoes:
    Notificacao[],
): Notificacao[] {
  return [
    ...notificacoes,
  ].sort(
    (
      notificacaoA,
      notificacaoB,
    ) =>
      new Date(
        notificacaoB.criadaEm,
      ).getTime() -
      new Date(
        notificacaoA.criadaEm,
      ).getTime(),
  );
}

/* Busca as notificações destinadas ao perfil informado. */
export async function getNotificacoes(
  perfilDestino?:
    PerfilDestinoNotificacao,
): Promise<Notificacao[]> {
  if (USAR_MOCK) {
    await aguardar(300);

    const notificacoes =
      getNotificacoesMock();

    const filtradas =
      perfilDestino
        ? notificacoes.filter(
            (notificacao) =>
              notificacao.perfilDestino ===
              perfilDestino,
          )
        : notificacoes;

    return ordenarNotificacoes(
      filtradas,
    );
  }

  const response =
    await api.get<RespostaNotificacoes>(
      "/notificacoes",
      {
        params: {
          perfilDestino,
        },
      },
    );

  return ordenarNotificacoes(
    response.data.data,
  );
}

/* Retorna a quantidade de notificações ainda não lidas. */
export async function getQuantidadeNotificacoesNaoLidas(
  perfilDestino?:
    PerfilDestinoNotificacao,
): Promise<number> {
  const notificacoes =
    await getNotificacoes(
      perfilDestino,
    );

  return notificacoes.filter(
    (notificacao) =>
      !notificacao.lida,
  ).length;
}

/* Marca uma notificação específica como lida. */
export async function marcarNotificacaoComoLida(
  notificacaoId: string,
): Promise<void> {
  if (USAR_MOCK) {
    await aguardar(150);

    const notificacoes =
      getNotificacoesMock();

    const atualizadas =
      notificacoes.map(
        (notificacao) => {
          if (
            notificacao.id !==
            notificacaoId
          ) {
            return notificacao;
          }

          return {
            ...notificacao,
            lida: true,
          };
        },
      );

    setNotificacoesMock(
      atualizadas,
    );

    dispararEventoAtualizacao();

    return;
  }

  await api.patch(
    `/notificacoes/${notificacaoId}/lida`,
  );

  dispararEventoAtualizacao();
}

/* Marca todas as notificações do perfil como lidas. */
export async function marcarTodasNotificacoesComoLidas(
  perfilDestino?:
    PerfilDestinoNotificacao,
): Promise<void> {
  if (USAR_MOCK) {
    await aguardar(200);

    const notificacoes =
      getNotificacoesMock();

    const atualizadas =
      notificacoes.map(
        (notificacao) => {
          if (
            perfilDestino &&
            notificacao.perfilDestino !==
              perfilDestino
          ) {
            return notificacao;
          }

          return {
            ...notificacao,
            lida: true,
          };
        },
      );

    setNotificacoesMock(
      atualizadas,
    );

    dispararEventoAtualizacao();

    return;
  }

  await api.patch(
    "/notificacoes/marcar-todas-lidas",
    {
      perfilDestino,
    },
  );

  dispararEventoAtualizacao();
}

export {
  EVENTO_NOTIFICACOES_ATUALIZADAS,
};