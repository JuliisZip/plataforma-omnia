import api from "./api";

import {
  mockAtividadesRevisao,
  mockFilaCuradoria,
} from "../mocks/curadoriaMocks";

import type {
  AtividadeRevisaoCuradoria,
  AvaliacaoCriterioCuradoria,
  ConteudoAtividadeReenviado,
  FiltrosFilaCuradoria,
  ItemFilaCuradoria,
  ReenviarAtividadePayload,
  RegistroReenvioProfessor,
  RegistroValidacaoCuradoria,
  SolicitacaoAjustesProfessor,
} from "../types/curadoria.types";

import type {
  AtividadeDetalhada,
  StatusAtividade,
} from "../types/atividade.types";

interface RespostaFilaCuradoria {
  success: boolean;
  data: ItemFilaCuradoria[];
  message?: string;
}

interface RespostaAtividadeRevisao {
  success: boolean;

  data:
    AtividadeRevisaoCuradoria;

  message?: string;
}

interface RespostaSolicitacaoAjustes {
  success: boolean;

  data:
    SolicitacaoAjustesProfessor | null;

  message?: string;
}

interface NotificacaoMock {
  id: string;

  perfilDestino:
    "psicologo";

  tipo:
    "atividade_reenviada";

  titulo: string;
  mensagem: string;

  atividadeId: string;

  lida: boolean;
  criadaEm: string;
}

const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

const CHAVE_VALIDACOES_MOCK =
  "omnia:validacoes-curadoria";

const CHAVE_REENVIOS_MOCK =
  "omnia:reenvios-professor";

const CHAVE_NOTIFICACOES_MOCK =
  "omnia:notificacoes";

/*
 * Mesma chave utilizada pelo atividadeService para persistir
 * as atividades criadas pelo professor. A Curadoria precisa
 * consumir essa coleção para que novos envios apareçam na fila.
 */
const CHAVE_ATIVIDADES_CRIADAS_MOCK =
  "omnia:atividades-criadas";

function getAtividadesCriadasProfessorMock():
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
      JSON.parse(dados);

    return Array.isArray(atividades)
      ? (atividades as AtividadeDetalhada[])
      : [];
  } catch {
    return [];
  }
}

function getFilaAtividadesCriadasMock():
  ItemFilaCuradoria[] {
  return getAtividadesCriadasProfessorMock()
    .filter(
      (atividade) =>
        atividade.status === "em_analise",
    )
    .map(
      (atividade) => ({
        id: `curadoria-criada-${atividade.id}`,
        atividadeId: atividade.id,
        titulo: atividade.titulo,
        professorNome: "Ana Martins",
        disciplina: atividade.disciplina,
        atipicidade: atividade.atipicidade,
        enviadoEm: atividade.enviadaEm,
        quantidadeReenvios:
          getQuantidadeReenviosMock(atividade.id),
      }),
    );
}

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

function ordenarPorDataDescendente<
  T extends object,
>(
  itens: T[],
  campo: keyof T,
): T[] {
  return [...itens].sort(
    (itemA, itemB) => {
      const dataA = new Date(
        String(itemA[campo]),
      ).getTime();

      const dataB = new Date(
        String(itemB[campo]),
      ).getTime();

      return dataB - dataA;
    },
  );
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

function setValidacoesMock(
  registros:
    RegistroValidacaoCuradoria[],
): void {
  localStorage.setItem(
    CHAVE_VALIDACOES_MOCK,
    JSON.stringify(registros),
  );
}

function saveValidacaoMock(
  registro:
    RegistroValidacaoCuradoria,
): void {
  const registros =
    getValidacoesMock();

  setValidacoesMock([
    registro,
    ...registros,
  ]);
}

function getReenviosMock():
  RegistroReenvioProfessor[] {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_REENVIOS_MOCK,
      );

    if (!dados) {
      return [];
    }

    return JSON.parse(
      dados,
    ) as RegistroReenvioProfessor[];
  } catch {
    return [];
  }
}

function saveReenvioMock(
  registro:
    RegistroReenvioProfessor,
): void {
  const registros =
    getReenviosMock();

  localStorage.setItem(
    CHAVE_REENVIOS_MOCK,
    JSON.stringify([
      registro,
      ...registros,
    ]),
  );
}

function saveNotificacaoMock(
  notificacao:
    NotificacaoMock,
): void {
  try {
    const dados =
      localStorage.getItem(
        CHAVE_NOTIFICACOES_MOCK,
      );

    const notificacoes =
      dados
        ? (JSON.parse(
            dados,
          ) as NotificacaoMock[])
        : [];

    localStorage.setItem(
      CHAVE_NOTIFICACOES_MOCK,
      JSON.stringify([
        notificacao,
        ...notificacoes,
      ]),
    );
  } catch {
    localStorage.setItem(
      CHAVE_NOTIFICACOES_MOCK,
      JSON.stringify([
        notificacao,
      ]),
    );
  }
}

function getValidacoesAtividadeMock(
  atividadeId: string,
): RegistroValidacaoCuradoria[] {
  const registros =
    getValidacoesMock().filter(
      (registro) =>
        registro.atividadeId ===
        atividadeId,
    );

  return ordenarPorDataDescendente(
    registros,
    "validadoEm",
  );
}

function getReenviosAtividadeMock(
  atividadeId: string,
): RegistroReenvioProfessor[] {
  const registros =
    getReenviosMock().filter(
      (registro) =>
        registro.atividadeId ===
        atividadeId,
    );

  return ordenarPorDataDescendente(
    registros,
    "reenviadoEm",
  );
}

function getUltimaValidacaoMock(
  atividadeId: string,
): RegistroValidacaoCuradoria | null {
  return (
    getValidacoesAtividadeMock(
      atividadeId,
    )[0] ?? null
  );
}

function getUltimoReenvioMock(
  atividadeId: string,
): RegistroReenvioProfessor | null {
  return (
    getReenviosAtividadeMock(
      atividadeId,
    )[0] ?? null
  );
}

function getQuantidadeReenviosMock(
  atividadeId: string,
): number {
  return getReenviosAtividadeMock(
    atividadeId,
  ).length;
}

function reenvioAconteceuDepoisDaValidacao(
  atividadeId: string,
): boolean {
  const ultimaValidacao =
    getUltimaValidacaoMock(
      atividadeId,
    );

  const ultimoReenvio =
    getUltimoReenvioMock(
      atividadeId,
    );

  if (
    !ultimaValidacao ||
    !ultimoReenvio
  ) {
    return false;
  }

  return (
    new Date(
      ultimoReenvio.reenviadoEm,
    ).getTime() >
    new Date(
      ultimaValidacao.validadoEm,
    ).getTime()
  );
}

function deveAparecerNaFilaMock(
  atividadeId: string,
): boolean {
  const ultimaValidacao =
    getUltimaValidacaoMock(
      atividadeId,
    );

  if (!ultimaValidacao) {
    return true;
  }

  if (
    ultimaValidacao.decisao ===
      "aprovada" ||
    ultimaValidacao.decisao ===
      "recusada"
  ) {
    return false;
  }

  return reenvioAconteceuDepoisDaValidacao(
    atividadeId,
  );
}

function filtrarFilaMock(
  filtros:
    FiltrosFilaCuradoria,
): ItemFilaCuradoria[] {
  const filaCompleta = [
    ...mockFilaCuradoria,
    ...getFilaAtividadesCriadasMock(),
  ];

  return filaCompleta
    .filter((item) =>
      deveAparecerNaFilaMock(
        item.atividadeId,
      ),
    )

    .map((item) => {
      const ultimoReenvio =
        getUltimoReenvioMock(
          item.atividadeId,
        );

      return {
        ...item,

        enviadoEm:
          ultimoReenvio
            ?.reenviadoEm ??
          item.enviadoEm,

        quantidadeReenvios:
          getQuantidadeReenviosMock(
            item.atividadeId,
          ),
      };
    })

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

function getSolicitacaoPendenteMock(
  atividadeId: string,
): SolicitacaoAjustesProfessor | null {
  const ultimaValidacao =
    getUltimaValidacaoMock(
      atividadeId,
    );

  if (
    !ultimaValidacao ||
    ultimaValidacao.decisao !==
      "ajustes_solicitados"
  ) {
    return null;
  }

  if (
    reenvioAconteceuDepoisDaValidacao(
      atividadeId,
    )
  ) {
    return null;
  }

  return {
    registroValidacaoId:
      ultimaValidacao.id,

    atividadeId,

    tituloAtividade:
      ultimaValidacao.tituloAtividade,

    solicitadoEm:
      ultimaValidacao.validadoEm,

    rodada:
      ultimaValidacao.rodada,

    criteriosPendentes:
      ultimaValidacao.avaliacoesCriterios.filter(
        (avaliacao) =>
          !avaliacao.atendido,
      ),
  };
}

export function getStatusAtividadePeloFluxoMock(
  atividadeId: string,
): StatusAtividade | null {
  const ultimaValidacao =
    getUltimaValidacaoMock(
      atividadeId,
    );

  if (!ultimaValidacao) {
    /*
     * Se a atividade já está presente na fila da Curadoria,
     * ela não pode continuar aparecendo como rascunho para
     * o professor. Isso também sincroniza os mocks estáticos
     * antigos, que já estavam na fila antes da persistência
     * das atividades criadas pelo professor.
     */
    const estaNaFilaEstatica =
      mockFilaCuradoria.some(
        (item) =>
          item.atividadeId ===
          atividadeId,
      );

    const estaNaFilaCriada =
      getAtividadesCriadasProfessorMock()
        .some(
          (atividade) =>
            atividade.id === atividadeId &&
            atividade.status === "em_analise",
        );

    if (
      estaNaFilaEstatica ||
      estaNaFilaCriada
    ) {
      return "em_analise";
    }

    return null;
  }

  if (
    ultimaValidacao.decisao ===
    "aprovada"
  ) {
    return "validada";
  }

  if (
    ultimaValidacao.decisao ===
    "recusada"
  ) {
    return "recusada";
  }

  if (
    reenvioAconteceuDepoisDaValidacao(
      atividadeId,
    )
  ) {
    return "em_analise";
  }

  return "ajustes_solicitados";
}

export function getConteudoAtualizadoAtividadeMock(
  atividadeId: string,
): ConteudoAtividadeReenviado | null {
  return (
    getUltimoReenvioMock(
      atividadeId,
    )?.conteudoAtualizado ??
    null
  );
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

    let atividadeBase =
      mockAtividadesRevisao.find(
        (item) =>
          item.atividadeId ===
          atividadeId,
      );

    /*
     * Atividades criadas pelo professor não fazem parte dos
     * mocks estáticos. Quando uma delas chega à Curadoria,
     * convertemos seus próprios dados para o formato de revisão.
     */
    if (!atividadeBase) {
      const atividadeCriada =
        getAtividadesCriadasProfessorMock()
          .find(
            (item) =>
              item.id === atividadeId,
          );

      if (atividadeCriada) {
        atividadeBase = {
          id: `curadoria-criada-${atividadeCriada.id}`,
          atividadeId: atividadeCriada.id,
          titulo: atividadeCriada.titulo,
          professorNome: "Ana Martins",
          disciplina: atividadeCriada.disciplina,
          atipicidade: atividadeCriada.atipicidade,
          enviadoEm: atividadeCriada.enviadaEm,
          quantidadeReenvios:
            getQuantidadeReenviosMock(atividadeCriada.id),
          nivelEnsino: atividadeCriada.nivelEnsino,
          tempoEstimadoMinutos:
            atividadeCriada.tempoEstimadoMinutos,
          descricao: atividadeCriada.descricao,
          objetivosAprendizagem:
            atividadeCriada.objetivosAprendizagem,
          instrucoesAplicacao:
            atividadeCriada.instrucoesAplicacao,
          adaptacoesPropostas: [],
          anexos: atividadeCriada.anexos,
          historicoRevisoes:
            getValidacoesAtividadeMock(atividadeCriada.id),
        };
      }
    }

    if (!atividadeBase) {
      throw new Error(
        "ATIVIDADE_NAO_ENCONTRADA",
      );
    }

    const conteudoAtualizado =
      getConteudoAtualizadoAtividadeMock(
        atividadeId,
      );

    const ultimoReenvio =
      getUltimoReenvioMock(
        atividadeId,
      );

    return {
      ...atividadeBase,

      descricao:
        conteudoAtualizado
          ?.descricao ??
        atividadeBase.descricao,

      objetivosAprendizagem:
        conteudoAtualizado
          ?.objetivosAprendizagem ??
        atividadeBase
          .objetivosAprendizagem,

      instrucoesAplicacao:
        conteudoAtualizado
          ?.instrucoesAplicacao ??
        atividadeBase
          .instrucoesAplicacao,

      enviadoEm:
        ultimoReenvio
          ?.reenviadoEm ??
        atividadeBase.enviadoEm,

      quantidadeReenvios:
        getQuantidadeReenviosMock(
          atividadeId,
        ),

      historicoRevisoes:
        getValidacoesAtividadeMock(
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

export async function getSolicitacaoAjustesProfessor(
  atividadeId: string,
): Promise<SolicitacaoAjustesProfessor | null> {
  if (USAR_MOCK) {
    await aguardar(350);

    return getSolicitacaoPendenteMock(
      atividadeId,
    );
  }

  const response =
    await api.get<RespostaSolicitacaoAjustes>(
      `/atividades/${atividadeId}/ajustes-pendentes`,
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

export async function reenviarAtividadeAjustada(
  payload:
    ReenviarAtividadePayload,
): Promise<void> {
  const respostasInvalidas =
    payload.respostasAjustes.some(
      (resposta) =>
        !resposta.resposta.trim(),
    );

  const conteudoInvalido =
    !payload.conteudoAtualizado
      .descricao.trim() ||
    payload.conteudoAtualizado
      .objetivosAprendizagem
      .length === 0 ||
    payload.conteudoAtualizado
      .instrucoesAplicacao
      .length === 0;

  if (
    respostasInvalidas ||
    conteudoInvalido
  ) {
    throw new Error(
      "REENVIO_INVALIDO",
    );
  }

  if (USAR_MOCK) {
    await aguardar(700);

    const solicitacao =
      getSolicitacaoPendenteMock(
        payload.atividadeId,
      );

    if (!solicitacao) {
      throw new Error(
        "SOLICITACAO_AJUSTES_NAO_ENCONTRADA",
      );
    }

    const respostasPorCriterio =
      new Map(
        payload.respostasAjustes.map(
          (resposta) => [
            resposta.criterioId,
            resposta.resposta.trim(),
          ],
        ),
      );

    const possuiRespostaFaltante =
      solicitacao.criteriosPendentes.some(
        (criterio) =>
          !respostasPorCriterio.get(
            criterio.criterioId,
          ),
      );

    if (possuiRespostaFaltante) {
      throw new Error(
        "RESPOSTAS_OBRIGATORIAS",
      );
    }

    const validacoes =
      getValidacoesMock();

    const validacoesAtualizadas =
      validacoes.map(
        (registro) => {
          if (
            registro.id !==
            solicitacao.registroValidacaoId
          ) {
            return registro;
          }

          return {
            ...registro,

            avaliacoesCriterios:
              registro.avaliacoesCriterios.map(
                (avaliacao) => {
                  const resposta =
                    respostasPorCriterio.get(
                      avaliacao.criterioId,
                    );

                  if (!resposta) {
                    return avaliacao;
                  }

                  return {
                    ...avaliacao,
                    respostaProfessor:
                      resposta,
                  };
                },
              ),
          };
        },
      );

    setValidacoesMock(
      validacoesAtualizadas,
    );

    const numeroReenvio =
      getQuantidadeReenviosMock(
        payload.atividadeId,
      ) + 1;

    const reenviadoEm =
      new Date().toISOString();

    saveReenvioMock({
      id: crypto.randomUUID(),

      atividadeId:
        payload.atividadeId,

      professorNome:
        payload.professorNome,

      respostasAjustes:
        payload.respostasAjustes.map(
          (resposta) => ({
            ...resposta,
            resposta:
              resposta.resposta.trim(),
          }),
        ),

      conteudoAtualizado:
        payload.conteudoAtualizado,

      reenviadoEm,
      numeroReenvio,
    });

    const atividade =
      mockAtividadesRevisao.find(
        (item) =>
          item.atividadeId ===
          payload.atividadeId,
      );

    saveNotificacaoMock({
      id: crypto.randomUUID(),

      perfilDestino:
        "psicologo",

      tipo:
        "atividade_reenviada",

      titulo:
        "Atividade reenviada para validação",

      mensagem:
        `${payload.professorNome} reenviou “${
          atividade?.titulo ??
          solicitacao.tituloAtividade
        }” após realizar os ajustes solicitados.`,

      atividadeId:
        payload.atividadeId,

      lida: false,
      criadaEm: reenviadoEm,
    });

    return;
  }

  await api.post(
    `/atividades/${payload.atividadeId}/reenviar`,
    payload,
  );
}