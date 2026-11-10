/*
 * Serviço responsável pelas atividades.
 *
 * Durante o desenvolvimento com mocks:
 * - consulta atividades;
 * - cria atividades em rascunho;
 * - persiste atividades criadas pelo professor;
 * - envia rascunhos para a Curadoria;
 * - aplica os estados definidos pela Curadoria;
 * - recupera conteúdos corrigidos;
 * - aplica atividades para turmas ou alunos;
 * - persiste aplicações para consumo da área do aluno;
 * - identifica atividades já publicadas;
 * - consulta os dados de publicação;
 * - impede publicação duplicada;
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
  Atipicidade,
  FiltrosAtividade,
  TipoDestinatario,
} from "../types/atividade.types";

/*
 * Dados recebidos pelo formulário de criação.
 */
export interface CriarAtividadeRascunhoPayload {
  titulo: string;

  disciplina: string;

  nivelEnsino: string;

  tempoEstimadoMinutos:
    number;

  atipicidade:
    Atipicidade;

  descricao: string;

  objetivosAprendizagem:
    string[];

  instrucoesAplicacao:
    string[];
}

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
 * Formato persistido de uma publicação/aplicação.
 */
export interface AplicacaoAtividadeSalvaMock {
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

const CHAVE_ATIVIDADES_CRIADAS_MOCK =
  "omnia:atividades-criadas";

/*
 * Simula o tempo de resposta da API.
 */
function aguardar(
  tempoMilissegundos:
    number,
): Promise<void> {
  return new Promise(
    (
      resolve,
    ) => {
      window.setTimeout(
        resolve,
        tempoMilissegundos,
      );
    },
  );
}

/* =========================================================
 * ATIVIDADES CRIADAS PELO PROFESSOR
 * ========================================================= */

/*
 * Lê as atividades criadas pelo professor.
 */
function getAtividadesCriadasMock():
  AtividadeDetalhada[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_ATIVIDADES_CRIADAS_MOCK,
      );

    if (!dados) {
      return [];
    }

    const atividades =
      JSON.parse(
        dados,
      );

    if (
      !Array.isArray(
        atividades,
      )
    ) {
      return [];
    }

    return atividades as AtividadeDetalhada[];
  } catch {
    return [];
  }
}

/*
 * Persiste todas as atividades criadas.
 */
function salvarAtividadesCriadasMock(
  atividades:
    AtividadeDetalhada[],
): void {
  localStorage.setItem(
    CHAVE_ATIVIDADES_CRIADAS_MOCK,
    JSON.stringify(
      atividades,
    ),
  );
}

/*
 * Cria uma atividade.
 *
 * Toda nova atividade nasce como rascunho.
 */
export async function criarAtividadeRascunho(
  payload:
    CriarAtividadeRascunhoPayload,
): Promise<AtividadeDetalhada> {
  if (USAR_MOCK) {
    await aguardar(
      400,
    );

    const agora =
      new Date()
        .toISOString();

    const novaAtividade:
      AtividadeDetalhada = {
        id:
          crypto.randomUUID(),

        titulo:
          payload.titulo,

        disciplina:
          payload.disciplina,

        nivelEnsino:
          payload.nivelEnsino,

        tempoEstimadoMinutos:
          payload.tempoEstimadoMinutos,

        atipicidade:
          payload.atipicidade,

        status:
          "rascunho",

        enviadaEm:
          agora,

        descricao:
          payload.descricao,

        objetivosAprendizagem:
          payload.objetivosAprendizagem,

        instrucoesAplicacao:
          payload.instrucoesAplicacao,

        anexos:
          [],
      };

    const atividades =
      getAtividadesCriadasMock();

    const novasAtividades = [
      ...atividades,
      novaAtividade,
    ];

    salvarAtividadesCriadasMock(
      novasAtividades,
    );

    return novaAtividade;
  }

  const response =
    await api.post<{
      success: boolean;

      data:
        AtividadeDetalhada;

      message?: string;
    }>(
      "/atividades",
      payload,
    );

  return response.data.data;
}

/*
 * Envia um rascunho para a Curadoria.
 *
 * Fluxo:
 *
 * rascunho
 *    ↓
 * em_analise
 *
 * No mock, a alteração é persistida no localStorage.
 */
export async function enviarAtividadeParaCuradoria(
  atividadeRecebida:
    AtividadeDetalhada,
): Promise<AtividadeDetalhada> {
  const atividadeId =
    atividadeRecebida.id;

  if (USAR_MOCK) {
    await aguardar(
      500,
    );

    const atividades =
      getAtividadesCriadasMock();

    const atividadePersistida =
      atividades.find(
        (
          atividade,
        ) =>
          atividade.id ===
          atividadeId,
      );

    /*
     * A página de detalhes já possui a atividade completa.
     * Se, por qualquer inconsistência anterior do mock, o registro
     * não estiver mais presente na coleção persistida, usamos o
     * próprio rascunho carregado pela página como fonte e o
     * persistimos novamente. Isso mantém um único ID durante todo
     * o fluxo e evita o falso ATIVIDADE_NAO_ENCONTRADA.
     */
    const atividadeAtual =
      atividadePersistida ??
      atividadeRecebida;

    if (
      atividadeAtual.status !==
      "rascunho"
    ) {
      throw new Error(
        "ATIVIDADE_NAO_E_RASCUNHO",
      );
    }

    const atividadeAtualizada:
      AtividadeDetalhada = {
        ...atividadeAtual,

        status:
          "em_analise",

        enviadaEm:
          new Date()
            .toISOString(),
      };

    const novasAtividades =
      atividadePersistida
        ? atividades.map(
            (
              atividade,
            ) =>
              atividade.id ===
              atividadeId
                ? atividadeAtualizada
                : atividade,
          )
        : [
            ...atividades,
            atividadeAtualizada,
          ];

    salvarAtividadesCriadasMock(
      novasAtividades,
    );

    return atividadeAtualizada;
  }

  const response =
    await api.patch<{
      success: boolean;

      data:
        AtividadeDetalhada;

      message?: string;
    }>(
      `/atividades/${atividadeId}/enviar-curadoria`,
    );

  return response.data.data;
}

/* =========================================================
 * APLICAÇÕES / PUBLICAÇÕES
 * ========================================================= */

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

    const aplicacoes =
      JSON.parse(
        dados,
      );

    if (
      !Array.isArray(
        aplicacoes,
      )
    ) {
      return [];
    }

    return aplicacoes as AplicacaoAtividadeSalvaMock[];
  } catch {
    return [];
  }
}

function salvarAplicacaoMock(
  aplicacao:
    AplicacaoAtividadeSalvaMock,
): void {
  const aplicacoes =
    getAplicacoesMock();

  const novasAplicacoes = [
    ...aplicacoes,
    aplicacao,
  ];

  localStorage.setItem(
    CHAVE_APLICACOES_MOCK,
    JSON.stringify(
      novasAplicacoes,
    ),
  );
}

/*
 * Retorna a publicação de uma atividade.
 */
export async function getAplicacaoAtividade(
  atividadeId:
    string,
): Promise<
  AplicacaoAtividadeSalvaMock | null
> {
  if (USAR_MOCK) {
    await aguardar(
      150,
    );

    const aplicacoes =
      getAplicacoesMock();

    return (
      aplicacoes.find(
        (
          aplicacao,
        ) =>
          aplicacao.atividadeId ===
          atividadeId,
      ) ?? null
    );
  }

  return null;
}

/*
 * Retorna os IDs das atividades publicadas.
 */
export async function getIdsAtividadesPublicadas():
  Promise<string[]> {
  if (USAR_MOCK) {
    await aguardar(
      150,
    );

    const aplicacoes =
      getAplicacoesMock();

    return Array.from(
      new Set(
        aplicacoes.map(
          (
            aplicacao,
          ) =>
            aplicacao.atividadeId,
        ),
      ),
    );
  }

  return [];
}

/*
 * Retorna somente atividades publicadas.
 */
export async function getAtividadesPublicadas():
  Promise<Atividade[]> {
  if (USAR_MOCK) {
    const [
      atividades,
      idsPublicadas,
    ] =
      await Promise.all([
        getAtividades(),
        getIdsAtividadesPublicadas(),
      ]);

    const ids =
      new Set(
        idsPublicadas,
      );

    return atividades.filter(
      (
        atividade,
      ) =>
        ids.has(
          atividade.id,
        ),
    );
  }

  return [];
}

/* =========================================================
 * CURADORIA
 * ========================================================= */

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

/* =========================================================
 * LISTAGEM
 * ========================================================= */

function getTodasAtividadesMock():
  Atividade[] {
  const atividadesCriadas =
    getAtividadesCriadasMock();

  return [
    ...mockAtividades,
    ...atividadesCriadas,
  ];
}

function filtrarAtividadesMock(
  filtros:
    FiltrosAtividade,
): Atividade[] {
  return getTodasAtividadesMock()
    .map(
      aplicarFluxoCuradoria,
    )
    .filter(
      (
        atividade,
      ) => {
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

/* =========================================================
 * DETALHES
 * ========================================================= */

export async function getAtividadeById(
  id:
    string,
): Promise<AtividadeDetalhada> {
  if (USAR_MOCK) {
    await aguardar(
      400,
    );

    /*
     * Primeiro procura entre as atividades
     * originais fornecidas pelos mocks.
     */
    const atividadeOriginal =
      mockAtividadesDetalhadas.find(
        (
          item,
        ) =>
          item.id ===
          id,
      );

    if (
      atividadeOriginal
    ) {
      return aplicarFluxoCuradoriaDetalhado(
        atividadeOriginal,
      );
    }

    /*
     * Caso não seja uma atividade original,
     * procura entre as atividades criadas
     * pelo professor.
     */
    const atividadesCriadas =
      getAtividadesCriadasMock();

    const atividadeCriada =
      atividadesCriadas.find(
        (
          item,
        ) =>
          item.id ===
          id,
      );

    if (
      !atividadeCriada
    ) {
      throw new Error(
        "ATIVIDADE_NAO_ENCONTRADA",
      );
    }

    return aplicarFluxoCuradoriaDetalhado(
      atividadeCriada,
    );
  }

  const response =
    await api.get<RespostaAtividadeDetalhada>(
      `/atividades/${id}`,
    );

  return response.data.data;
}

/* =========================================================
 * APLICAÇÃO DA ATIVIDADE
 * ========================================================= */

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

    /*
     * Impede que uma mesma atividade
     * seja publicada duas vezes.
     */
    const aplicacaoExistente =
      getAplicacoesMock()
        .find(
          (
            aplicacao,
          ) =>
            aplicacao.atividadeId ===
            payload.atividadeId,
        );

    if (
      aplicacaoExistente
    ) {
      throw new Error(
        "ATIVIDADE_JA_PUBLICADA",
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

        professorNome:
          "Ana Martins",
      };

    salvarAplicacaoMock(
      aplicacao,
    );

    /*
     * Cria a notificação somente quando
     * o professor marcou essa opção.
     */
    if (
      payload.enviarNotificacao
    ) {
      const atividade =
        getTodasAtividadesMock()
          .find(
            (
              item,
            ) =>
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