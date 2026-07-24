import api from "./api";

import {
  mockAtividadesRevisao,
  mockFilaCuradoria,
} from "../mocks/curadoriaMocks";

import type {
  AtividadeRevisaoCuradoria,
  AvaliacaoCriterioCuradoria,
  FiltrosFilaCuradoria,
  ItemFilaCuradoria,
  RegistroValidacaoCuradoria,
} from "../types/curadoria.types";

interface RespostaFilaCuradoria {
  success: boolean;
  data: ItemFilaCuradoria[];
  message?: string;
}

interface RespostaAtividadeRevisao {
  success: boolean;
  data: AtividadeRevisaoCuradoria;
  message?: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_VALIDACOES_MOCK =
  "omnia:validacoes-curadoria";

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

function getValidacoesMock():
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

function saveValidacaoMock(
  registro:
    RegistroValidacaoCuradoria,
): void {
  const registros =
    getValidacoesMock();

  localStorage.setItem(
    CHAVE_VALIDACOES_MOCK,
    JSON.stringify([
      registro,
      ...registros,
    ]),
  );
}

function getHistoricoAtividadeMock(
  atividadeId: string,
): RegistroValidacaoCuradoria[] {
  return getValidacoesMock()
    .filter(
      (registro) =>
        registro.atividadeId ===
        atividadeId,
    )
    .sort(
      (registroA, registroB) =>
        new Date(
          registroB.validadoEm,
        ).getTime() -
        new Date(
          registroA.validadoEm,
        ).getTime(),
    );
}

function atividadePossuiDecisao(
  atividadeId: string,
): boolean {
  return getValidacoesMock().some(
    (registro) =>
      registro.atividadeId ===
      atividadeId,
  );
}

function filtrarFilaMock(
  filtros:
    FiltrosFilaCuradoria,
): ItemFilaCuradoria[] {
  return mockFilaCuradoria
    .filter(
      (item) =>
        !atividadePossuiDecisao(
          item.atividadeId,
        ),
    )

    .filter((item) => {
      if (
        !filtros.atipicidade ||
        filtros.atipicidade ===
          "todas"
      ) {
        return true;
      }

      return (
        item.atipicidade ===
        filtros.atipicidade
      );
    })

    .sort(
      (itemA, itemB) =>
        new Date(
          itemA.enviadoEm,
        ).getTime() -
        new Date(
          itemB.enviadoEm,
        ).getTime(),
    );
}

function validarPareceres(
  avaliacoes:
    AvaliacaoCriterioCuradoria[],
): void {
  const possuiParecerVazio =
    avaliacoes.some(
      (avaliacao) =>
        !avaliacao.parecer.trim(),
    );

  if (possuiParecerVazio) {
    throw new Error(
      "PARECERES_OBRIGATORIOS",
    );
  }
}

function criarRegistroMock(
  atividade:
    AtividadeRevisaoCuradoria,

  avaliacoes:
    AvaliacaoCriterioCuradoria[],

  decisao:
    RegistroValidacaoCuradoria["decisao"],
): RegistroValidacaoCuradoria {
  return {
    id: crypto.randomUUID(),

    atividadeId:
      atividade.atividadeId,

    tituloAtividade:
      atividade.titulo,

    decisao,

    avaliacoesCriterios:
      avaliacoes,

    responsavelNome:
      "Equipe de Curadoria Omnia",

    validadoEm:
      new Date().toISOString(),

    rodada:
      atividade.quantidadeReenvios +
      1,
  };
}

export async function getFilaCuradoria(
  filtros:
    FiltrosFilaCuradoria = {},
): Promise<ItemFilaCuradoria[]> {
  if (USAR_MOCK) {
    await aguardar(500);

    return filtrarFilaMock(
      filtros,
    );
  }

  const response =
    await api.get<RespostaFilaCuradoria>(
      "/curadoria/fila",
      {
        params: filtros,
      },
    );

  return response.data.data;
}

export async function getAtividadeParaRevisao(
  atividadeId: string,
): Promise<AtividadeRevisaoCuradoria> {
  if (USAR_MOCK) {
    await aguardar(400);

    const atividade =
      mockAtividadesRevisao.find(
        (item) =>
          item.atividadeId ===
          atividadeId,
      );

    if (!atividade) {
      throw new Error(
        "ATIVIDADE_NAO_ENCONTRADA",
      );
    }

    return {
      ...atividade,

      historicoRevisoes:
        getHistoricoAtividadeMock(
          atividadeId,
        ),
    };
  }

  const response =
    await api.get<RespostaAtividadeRevisao>(
      `/curadoria/atividades/${atividadeId}`,
    );

  return response.data.data;
}

export async function aprovarAtividade(
  atividade:
    AtividadeRevisaoCuradoria,

  avaliacoes:
    AvaliacaoCriterioCuradoria[],
): Promise<void> {
  validarPareceres(
    avaliacoes,
  );

  const todosAtendidos =
    avaliacoes.every(
      (avaliacao) =>
        avaliacao.atendido,
    );

  if (!todosAtendidos) {
    throw new Error(
      "APROVACAO_INVALIDA",
    );
  }

  if (USAR_MOCK) {
    await aguardar(600);

    saveValidacaoMock(
      criarRegistroMock(
        atividade,
        avaliacoes,
        "aprovada",
      ),
    );

    return;
  }

  await api.post(
    `/curadoria/${atividade.atividadeId}/aprovar`,
    {
      avaliacoesCriterios:
        avaliacoes,
    },
  );
}

export async function solicitarAjustesAtividade(
  atividade:
    AtividadeRevisaoCuradoria,

  avaliacoes:
    AvaliacaoCriterioCuradoria[],
): Promise<void> {
  validarPareceres(
    avaliacoes,
  );

  const quantidadeAtendidos =
    avaliacoes.filter(
      (avaliacao) =>
        avaliacao.atendido,
    ).length;

  if (
    quantidadeAtendidos === 0 ||
    quantidadeAtendidos ===
      avaliacoes.length
  ) {
    throw new Error(
      "SOLICITACAO_AJUSTES_INVALIDA",
    );
  }

  if (USAR_MOCK) {
    await aguardar(600);

    saveValidacaoMock(
      criarRegistroMock(
        atividade,
        avaliacoes,
        "ajustes_solicitados",
      ),
    );

    return;
  }

  await api.post(
    `/curadoria/${atividade.atividadeId}/solicitar-ajustes`,
    {
      avaliacoesCriterios:
        avaliacoes,
    },
  );
}

export async function recusarAtividade(
  atividade:
    AtividadeRevisaoCuradoria,

  avaliacoes:
    AvaliacaoCriterioCuradoria[],
): Promise<void> {
  validarPareceres(
    avaliacoes,
  );

  const nenhumAtendido =
    avaliacoes.every(
      (avaliacao) =>
        !avaliacao.atendido,
    );

  if (!nenhumAtendido) {
    throw new Error(
      "RECUSA_INVALIDA",
    );
  }

  if (USAR_MOCK) {
    await aguardar(600);

    saveValidacaoMock(
      criarRegistroMock(
        atividade,
        avaliacoes,
        "recusada",
      ),
    );

    return;
  }

  await api.post(
    `/curadoria/${atividade.atividadeId}/recusar`,
    {
      avaliacoesCriterios:
        avaliacoes,
    },
  );
}