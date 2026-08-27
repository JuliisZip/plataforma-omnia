/*
 * Serviço responsável pelas atividades.
 *
 * Durante o desenvolvimento com mocks:
 * - consulta atividades;
 * - aplica os estados definidos pela curadoria;
 * - recupera conteúdos corrigidos;
 * - aplica atividades para turmas ou alunos;
 * - persiste aplicações para consumo da área do aluno;
 * - cria notificações para alunos quando solicitado.
 */

import api from "./api";

import {
  mockAtividades,
  mockAtividadesDetalhadas,
} from "../mocks/atividadeMocks";

import {
  getConteudoAtualizadoAtividadeMock,
  getStatusAtividadePeloFluxoMock,
} from "./curadoriaService";

import {
  criarNotificacaoAtividadeDisponibilizadaAlunoMock,
} from "./notificacaoService";

import type {
  AplicacaoAtividade,
  AplicarAtividadePayload,
  Atividade,
  AtividadeDetalhada,
  FiltrosAtividade,
  TipoDestinatario,
} from "../types/atividade.types";

interface RespostaAtividades {
  success: boolean;

  data:
    Atividade[];

  message?: string;
}

interface RespostaAtividadeDetalhada {
  success: boolean;

  data:
    AtividadeDetalhada;

  message?: string;
}

interface RespostaAplicacao {
  success: boolean;

  data:
    AplicacaoAtividade;

  message?: string;
}

/*
 * Formato persistido para que o Dashboard do Aluno
 * consiga identificar a atividade aplicada.
 */
interface AplicacaoAtividadeSalvaMock {
  id: string;

  atividadeId: string;
  turmaId: string;

  tipoDestinatario:
    TipoDestinatario;

  alunosIds: string[];

  dataInicio: string;
  dataEncerramento: string;

  observacoes?: string;

  enviarNotificacao:
    boolean;

  aplicadaEm: string;

  professorNome: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const SIMULAR_ERRO_APLICACAO =
  import.meta.env
    .VITE_SIMULAR_ERRO_APLICACAO ===
  "true";

const CHAVE_APLICACOES_MOCK =
  "omnia:aplicacoes-atividades";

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

/* Lê as aplicações já realizadas pelo professor. */
function getAplicacoesMock():
  AplicacaoAtividadeSalvaMock[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_APLICACOES_MOCK,
      );

    if (!dados) {
      return [];
    }

    return JSON.parse(
      dados,
    ) as AplicacaoAtividadeSalvaMock[];
  } catch {
    return [];
  }
}

/* Persiste uma nova aplicação realizada pelo professor. */
function salvarAplicacaoMock(
  aplicacao:
    AplicacaoAtividadeSalvaMock,
): void {
  const aplicacoes =
    getAplicacoesMock();

  aplicacoes.push(
    aplicacao,
  );

  localStorage.setItem(
    CHAVE_APLICACOES_MOCK,
    JSON.stringify(
      aplicacoes,
    ),
  );
}

/* Aplica o status mais recente definido pelo fluxo da curadoria. */
function aplicarFluxoCuradoria(
  atividade:
    Atividade,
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

    status:
      statusFluxo,
  };
}

/* Aplica status e conteúdo corrigido aos detalhes da atividade. */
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
      atividade.objetivosAprendizagem,

    instrucoesAplicacao:
      conteudoAtualizado
        ?.instrucoesAplicacao ??
      atividade.instrucoesAplicacao,
  };
}

/* Aplica busca e filtros na listagem mock do professor. */
function filtrarAtividadesMock(
  filtros:
    FiltrosAtividade,
): Atividade[] {
  return mockAtividades
    .map(
      aplicarFluxoCuradoria,
    )
    .filter(
      (atividade) => {
        if (
          filtros.status &&
          filtros.status !==
            "todas" &&
          atividade.status !==
            filtros.status
        ) {
          return false;
        }

        if (
          filtros.busca
        ) {
          const busca =
            filtros.busca
              .trim()
              .toLowerCase();

          if (
            busca &&
            !atividade.titulo
              .toLowerCase()
              .includes(
                busca,
              ) &&
            !atividade.disciplina
              .toLowerCase()
              .includes(
                busca,
              )
          ) {
            return false;
          }
        }

        return true;
      },
    );
}

/* Busca a listagem de atividades. */
export async function getAtividades(
  filtros:
    FiltrosAtividade = {},
): Promise<Atividade[]> {
  if (USAR_MOCK) {
    await aguardar(
      500,
    );

    return filtrarAtividadesMock(
      filtros,
    );
  }

  const response =
    await api.get<RespostaAtividades>(
      "/atividades",
      {
        params:
          filtros,
      },
    );

  return response.data.data;
}

/* Busca os detalhes completos de uma atividade. */
export async function getAtividadeById(
  id: string,
): Promise<AtividadeDetalhada> {
  if (USAR_MOCK) {
    await aguardar(
      400,
    );

    const atividade =
      mockAtividadesDetalhadas
        .find(
          (item) =>
            item.id ===
            id,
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

/*
 * Aplica uma atividade.
 *
 * No mock:
 * 1. valida a simulação de erro;
 * 2. cria a aplicação;
 * 3. persiste todos os dados necessários;
 * 4. disponibiliza a aplicação para a Área do Aluno;
 * 5. cria notificação quando essa opção foi marcada.
 */
export async function applyAtividade(
  payload:
    AplicarAtividadePayload,
): Promise<AplicacaoAtividade> {
  if (USAR_MOCK) {
    await aguardar(
      700,
    );

    if (
      SIMULAR_ERRO_APLICACAO
    ) {
      throw new Error(
        "ERRO_SIMULADO_APLICACAO",
      );
    }

    const aplicadaEm =
      new Date()
        .toISOString();

    const aplicacaoId =
      crypto.randomUUID();

    const aplicacao:
      AplicacaoAtividadeSalvaMock = {
        id:
          aplicacaoId,

        atividadeId:
          payload.atividadeId,

        turmaId:
          payload.turmaId,

        tipoDestinatario:
          payload.tipoDestinatario,

        alunosIds:
          payload.alunosIds,

        dataInicio:
          payload.dataInicio,

        dataEncerramento:
          payload.dataEncerramento,

        observacoes:
          payload.observacoes,

        enviarNotificacao:
          payload.enviarNotificacao,

        aplicadaEm,

        /*
         * Enquanto não existe autenticação real,
         * o perfil professor utilizado pelo mock é Ana Martins.
         */
        professorNome:
          "Ana Martins",
      };

    salvarAplicacaoMock(
      aplicacao,
    );

    /*
     * A notificação somente é criada quando:
     * - o professor marcou a opção;
     * - a turma ou seleção inclui o aluno atual.
     */
    if (
      payload.enviarNotificacao
    ) {
      const atividade =
        mockAtividades.find(
          (item) =>
            item.id ===
            payload.atividadeId,
        );

      criarNotificacaoAtividadeDisponibilizadaAlunoMock(
        {
          aplicacaoId,

          atividadeId:
            payload.atividadeId,

          tituloAtividade:
            atividade?.titulo ??
            "Nova atividade",

          turmaId:
            payload.turmaId,

          tipoDestinatario:
            payload.tipoDestinatario,

          alunosIds:
            payload.alunosIds,

          criadaEm:
            aplicadaEm,
        },
      );
    }

    return {
      id:
        aplicacaoId,

      atividadeId:
        payload.atividadeId,

      turmaId:
        payload.turmaId,

      aplicadaEm,
    };
  }

  const response =
    await api.post<RespostaAplicacao>(
      `/atividades/${payload.atividadeId}/aplicacoes`,
      payload,
    );

  return response.data.data;
}