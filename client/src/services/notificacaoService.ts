/*
 * Serviço responsável pela Central de Notificações.
 *
 * Durante o uso de mocks:
 * - persiste notificações no localStorage;
 * - sincroniza decisões da curadoria para o professor;
 * - registra reenvios destinados ao psicólogo;
 * - registra atividades aplicadas destinadas ao aluno;
 * - controla leitura individual e leitura em massa;
 * - atualiza o contador do cabeçalho através de evento.
 */

import api from "./api";

import {
  mockAlunoAtual,
} from "../mocks/alunoMocks";

import type {
  TipoDestinatario,
} from "../types/atividade.types";

import type {
  RegistroValidacaoCuradoria,
} from "../types/curadoria.types";

import type {
  Notificacao,
  PerfilDestinoNotificacao,
} from "../types/notificacao.types";

interface RespostaNotificacoes {
  success: boolean;

  data:
    Notificacao[];

  message?: string;
}

interface RespostaNotificacao {
  success: boolean;

  data:
    Notificacao;

  message?: string;
}

interface CriarNotificacaoAtividadeAlunoPayload {
  aplicacaoId: string;

  atividadeId: string;
  tituloAtividade: string;

  turmaId: string;

  tipoDestinatario:
    TipoDestinatario;

  alunosIds: string[];

  criadaEm: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_NOTIFICACOES =
  "omnia:notificacoes";

const CHAVE_VALIDACOES =
  "omnia:validacoes-curadoria";

export const EVENTO_NOTIFICACOES_ATUALIZADAS =
  "omnia:notificacoes-atualizadas";

/* Lê as notificações persistidas no mock. */
function getNotificacoesMock():
  Notificacao[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_NOTIFICACOES,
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

/* Persiste as notificações do mock. */
function setNotificacoesMock(
  notificacoes:
    Notificacao[],
): void {
  localStorage.setItem(
    CHAVE_NOTIFICACOES,
    JSON.stringify(
      notificacoes,
    ),
  );
}

/* Lê o histórico de validações da curadoria. */
function getValidacoesMock():
  RegistroValidacaoCuradoria[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_VALIDACOES,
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

/* Atualiza componentes que exibem contadores de notificações. */
function dispararEventoAtualizacao():
  void {
  window.dispatchEvent(
    new CustomEvent(
      EVENTO_NOTIFICACOES_ATUALIZADAS,
    ),
  );
}

/* Ordena as notificações mais recentes primeiro. */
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

/* Converte uma validação da curadoria em notificação para o professor. */
function criarNotificacaoProfessorPorValidacao(
  registro:
    RegistroValidacaoCuradoria,
): Notificacao {
  if (
    registro.decisao ===
    "aprovada"
  ) {
    return {
      id:
        `curadoria-professor-${registro.id}`,

      perfilDestino:
        "professor",

      tipo:
        "atividade_aprovada",

      titulo:
        "Atividade aprovada",

      mensagem:
        `A atividade "${registro.tituloAtividade}" foi aprovada pela curadoria e está disponível para aplicação.`,

      atividadeId:
        registro.atividadeId,

      lida:
        false,

      criadaEm:
        registro.validadoEm,
    };
  }

  if (
    registro.decisao ===
    "recusada"
  ) {
    return {
      id:
        `curadoria-professor-${registro.id}`,

      perfilDestino:
        "professor",

      tipo:
        "atividade_recusada",

      titulo:
        "Atividade recusada",

      mensagem:
        `A atividade "${registro.tituloAtividade}" foi recusada pela curadoria. Consulte os detalhes e o histórico da validação.`,

      atividadeId:
        registro.atividadeId,

      lida:
        false,

      criadaEm:
        registro.validadoEm,
    };
  }

  return {
    id:
      `curadoria-professor-${registro.id}`,

    perfilDestino:
      "professor",

    tipo:
      "ajustes_solicitados",

    titulo:
      "Ajustes solicitados",

    mensagem:
      `A curadoria solicitou ajustes na atividade "${registro.tituloAtividade}". Consulte os pareceres antes de reenviar.`,

    atividadeId:
      registro.atividadeId,

    lida:
      false,

    criadaEm:
      registro.validadoEm,
  };
}

/*
 * Garante que cada validação da curadoria possua
 * uma notificação correspondente para o professor.
 */
function sincronizarNotificacoesProfessorMock():
  void {
  const notificacoes =
    getNotificacoesMock();

  const validacoes =
    getValidacoesMock();

  let houveAlteracao =
    false;

  validacoes.forEach(
    (registro) => {
      const idNotificacao =
        `curadoria-professor-${registro.id}`;

      const jaExiste =
        notificacoes.some(
          (notificacao) =>
            notificacao.id ===
            idNotificacao,
        );

      if (jaExiste) {
        return;
      }

      notificacoes.push(
        criarNotificacaoProfessorPorValidacao(
          registro,
        ),
      );

      houveAlteracao =
        true;
    },
  );

  if (
    houveAlteracao
  ) {
    setNotificacoesMock(
      notificacoes,
    );

    dispararEventoAtualizacao();
  }
}

/*
 * Verifica se a aplicação realizada pelo professor
 * pertence ao aluno atualmente simulado.
 */
function aplicacaoPertenceAoAlunoAtual(
  payload:
    CriarNotificacaoAtividadeAlunoPayload,
): boolean {
  if (
    payload.tipoDestinatario ===
    "turma_completa"
  ) {
    return (
      payload.turmaId ===
      mockAlunoAtual.turmaId
    );
  }

  return payload.alunosIds.includes(
    mockAlunoAtual.id,
  );
}

/*
 * Cria uma notificação para o aluno quando o professor
 * disponibiliza uma atividade para ele.
 *
 * A função é utilizada apenas pelo fluxo mock.
 */
export function criarNotificacaoAtividadeDisponibilizadaAlunoMock(
  payload:
    CriarNotificacaoAtividadeAlunoPayload,
): Notificacao | null {
  if (
    !USAR_MOCK ||
    !aplicacaoPertenceAoAlunoAtual(
      payload,
    )
  ) {
    return null;
  }

  const notificacoes =
    getNotificacoesMock();

  const idNotificacao =
    `aplicacao-aluno-${payload.aplicacaoId}`;

  const existente =
    notificacoes.find(
      (notificacao) =>
        notificacao.id ===
        idNotificacao,
    );

  if (existente) {
    return existente;
  }

  const novaNotificacao:
    Notificacao = {
      id:
        idNotificacao,

      perfilDestino:
        "aluno",

      tipo:
        "atividade_disponibilizada",

      titulo:
        "Nova atividade disponível",

      mensagem:
        `A atividade "${payload.tituloAtividade}" foi disponibilizada para você.`,

      atividadeId:
        payload.atividadeId,

      lida:
        false,

      criadaEm:
        payload.criadaEm,
    };

  notificacoes.push(
    novaNotificacao,
  );

  setNotificacoesMock(
    notificacoes,
  );

  dispararEventoAtualizacao();

  return novaNotificacao;
}

/* Busca todas as notificações ou somente as de um perfil. */
export async function getNotificacoes(
  perfilDestino?:
    PerfilDestinoNotificacao,
): Promise<Notificacao[]> {
  if (USAR_MOCK) {
    sincronizarNotificacoesProfessorMock();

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
        params:
          perfilDestino
            ? {
                perfilDestino,
              }
            : undefined,
      },
    );

  return response.data.data;
}

/* Retorna a quantidade de notificações não lidas do perfil. */
export async function getQuantidadeNotificacoesNaoLidas(
  perfilDestino:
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

/* Marca uma notificação como lida. */
export async function marcarNotificacaoComoLida(
  notificacaoId: string,
): Promise<Notificacao> {
  if (USAR_MOCK) {
    const notificacoes =
      getNotificacoesMock();

    const indice =
      notificacoes.findIndex(
        (notificacao) =>
          notificacao.id ===
          notificacaoId,
      );

    if (
      indice < 0
    ) {
      throw new Error(
        "NOTIFICACAO_NAO_ENCONTRADA",
      );
    }

    const atualizada:
      Notificacao = {
        ...notificacoes[
          indice
        ],

        lida:
          true,
      };

    notificacoes[
      indice
    ] = atualizada;

    setNotificacoesMock(
      notificacoes,
    );

    dispararEventoAtualizacao();

    return atualizada;
  }

  const response =
    await api.patch<RespostaNotificacao>(
      `/notificacoes/${notificacaoId}/lida`,
    );

  return response.data.data;
}

/* Marca todas as notificações de um perfil como lidas. */
export async function marcarTodasNotificacoesComoLidas(
  perfilDestino:
    PerfilDestinoNotificacao,
): Promise<void> {
  if (USAR_MOCK) {
    const notificacoes =
      getNotificacoesMock()
        .map(
          (notificacao) => {
            if (
              notificacao.perfilDestino !==
              perfilDestino
            ) {
              return notificacao;
            }

            return {
              ...notificacao,

              lida:
                true,
            };
          },
        );

    setNotificacoesMock(
      notificacoes,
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
}