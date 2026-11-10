/*
 * Serviço responsável pelos dados da área do aluno.
 *
 * Durante o desenvolvimento com mocks:
 * - utiliza um aluno de teste;
 * - utiliza atividades demonstrativas;
 * - reconhece aplicações armazenadas no localStorage;
 * - consulta os dados completos da atividade pelo atividadeService;
 * - calcula status e progresso.
 *
 * A estrutura já fica preparada para receber posteriormente as atividades
 * aplicadas diretamente pelo professor.
 */

import api from "./api";

import {
  getAtividadeById,
} from "./atividadeService";

import {
  getMockAplicacoesAluno,
  mockAlunoAtual,
  type AplicacaoAlunoMock,
} from "../mocks/alunoMocks";

import type {
  TipoDestinatario,
} from "../types/atividade.types";

import type {
  AtividadeAlunoResumo,
  PainelAluno,
  RegistroProgressoAluno,
  StatusAtividadeAluno,
} from "../types/aluno.types";

interface RespostaPainelAluno {
  success: boolean;
  data: PainelAluno;
  message?: string;
}

/*
 * Formato esperado para uma aplicação salva pelo fluxo do professor.
 *
 * A persistência desse registro será ligada ao fluxo de aplicação
 * na subetapa de integração.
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

  enviarNotificacao: boolean;

  aplicadaEm: string;

  professorNome?: string;
}

const USAR_MOCK =
  import.meta.env
    .VITE_USE_MOCK ===
  "true";

const CHAVE_APLICACOES_MOCK =
  "omnia:aplicacoes-atividades";

const CHAVE_PROGRESSO_ALUNO_MOCK =
  "omnia:progresso-aluno";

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

/* Lê aplicações criadas pelo fluxo do professor. */
function getAplicacoesSalvasMock():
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

/* Lê o progresso salvo do aluno. */
function getProgressoAlunoMock():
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

/* Verifica se uma aplicação foi destinada ao aluno atual. */
function aplicacaoPertenceAoAluno(
  aplicacao:
    AplicacaoAlunoMock,
): boolean {
  if (
    aplicacao.tipoDestinatario ===
    "turma_completa"
  ) {
    return (
      aplicacao.turmaId ===
      mockAlunoAtual.turmaId
    );
  }

  return (
    aplicacao.alunosIds.includes(
      mockAlunoAtual.id,
    )
  );
}

/* Converte aplicações persistidas para o formato da área do aluno. */
function converterAplicacaoSalvaMock(
  aplicacao:
    AplicacaoAtividadeSalvaMock,
): AplicacaoAlunoMock {
  return {
    id:
      aplicacao.id,

    atividadeId:
      aplicacao.atividadeId,

    turmaId:
      aplicacao.turmaId,

    tipoDestinatario:
      aplicacao.tipoDestinatario,

    alunosIds:
      aplicacao.alunosIds,

    professorNome:
      aplicacao.professorNome ??
      "Ana Martins",

    dataInicio:
      aplicacao.dataInicio,

    dataEncerramento:
      aplicacao.dataEncerramento,

    observacoes:
      aplicacao.observacoes,

    aplicadaEm:
      aplicacao.aplicadaEm,
  };
}

/*
 * Remove aplicações duplicadas da mesma atividade.
 *
 * Caso uma atividade tenha sido aplicada novamente,
 * mantém somente a aplicação mais recente.
 */
function removerAplicacoesDuplicadas(
  aplicacoes:
    AplicacaoAlunoMock[],
): AplicacaoAlunoMock[] {
  const porAtividade =
    new Map<
      string,
      AplicacaoAlunoMock
    >();

  aplicacoes.forEach(
    (aplicacao) => {
      const atual =
        porAtividade.get(
          aplicacao.atividadeId,
        );

      if (
        !atual ||
        new Date(
          aplicacao.aplicadaEm,
        ).getTime() >
          new Date(
            atual.aplicadaEm,
          ).getTime()
      ) {
        porAtividade.set(
          aplicacao.atividadeId,
          aplicacao,
        );
      }
    },
  );

  return Array.from(
    porAtividade.values(),
  );
}

/* Retorna todas as aplicações visíveis para o aluno atual. */
function getAplicacoesAlunoMock():
  AplicacaoAlunoMock[] {
  const demonstrativas =
    getMockAplicacoesAluno();

  const salvas =
    getAplicacoesSalvasMock()
      .map(
        converterAplicacaoSalvaMock,
      );

  return removerAplicacoesDuplicadas(
    [
      ...demonstrativas,
      ...salvas,
    ].filter(
      aplicacaoPertenceAoAluno,
    ),
  );
}

/* Retorna o status da atividade conforme o progresso salvo. */
function getStatusAtividadeAluno(
  progresso:
    RegistroProgressoAluno |
    undefined,
): StatusAtividadeAluno {
  if (
    progresso?.concluida
  ) {
    return "concluida";
  }

  if (
    progresso &&
    progresso.passoAtual >
      0
  ) {
    return "em_andamento";
  }

  return "pendente";
}

/* Calcula o percentual visual de progresso da atividade. */
function getPercentualProgresso(
  progresso:
    RegistroProgressoAluno |
    undefined,

  totalPassos: number,
): number {
  if (
    progresso?.concluida
  ) {
    return 100;
  }

  if (
    !progresso ||
    progresso.passoAtual <=
      0
  ) {
    return 0;
  }

  const percentual =
    Math.round(
      (
        progresso.passoAtual /
        Math.max(
          totalPassos,
          1,
        )
      ) *
        100,
    );

  return Math.min(
    percentual,
    99,
  );
}

/* Monta o resumo de uma atividade aplicada ao aluno. */
async function criarResumoAtividadeAlunoMock(
  aplicacao:
    AplicacaoAlunoMock,

  progressos:
    RegistroProgressoAluno[],
): Promise<
  AtividadeAlunoResumo |
  null
> {
  try {
    const atividade =
      await getAtividadeById(
        aplicacao.atividadeId,
      );

    const totalPassos =
      Math.max(
        atividade
          .instrucoesAplicacao
          .length,
        1,
      );

    const progresso =
      progressos.find(
        (registro) =>
          registro.alunoId ===
            mockAlunoAtual.id &&
          registro.atividadeId ===
            atividade.id,
      );

    return {
      aplicacaoId:
        aplicacao.id,

      atividadeId:
        atividade.id,

      titulo:
        atividade.titulo,

      disciplina:
        atividade.disciplina,

      tempoEstimadoMinutos:
        atividade
          .tempoEstimadoMinutos,

      atipicidade:
        atividade.atipicidade,

      professorNome:
        aplicacao.professorNome,

      dataInicio:
        aplicacao.dataInicio,

      dataEncerramento:
        aplicacao.dataEncerramento,

      observacoesProfessor:
        aplicacao.observacoes,

      status:
        getStatusAtividadeAluno(
          progresso,
        ),

      progressoPercentual:
        getPercentualProgresso(
          progresso,
          totalPassos,
        ),

      passoAtual:
        progresso?.passoAtual ??
        0,

      totalPassos,

      feedbackEnviado:
        progresso
          ?.feedbackEnviado ??
        false,
    };
  } catch {
    return null;
  }
}

/* Ordena atividades pendentes primeiro e concluídas por último. */
function ordenarAtividadesAluno(
  atividades:
    AtividadeAlunoResumo[],
): AtividadeAlunoResumo[] {
  const prioridadeStatus:
    Record<
      StatusAtividadeAluno,
      number
    > = {
      pendente: 0,
      em_andamento: 1,
      concluida: 2,
    };

  return [
    ...atividades,
  ].sort(
    (
      atividadeA,
      atividadeB,
    ) => {
      const diferencaStatus =
        prioridadeStatus[
          atividadeA.status
        ] -
        prioridadeStatus[
          atividadeB.status
        ];

      if (
        diferencaStatus !==
        0
      ) {
        return diferencaStatus;
      }

      return (
        new Date(
          atividadeA.dataEncerramento,
        ).getTime() -
        new Date(
          atividadeB.dataEncerramento,
        ).getTime()
      );
    },
  );
}

/* Busca o painel completo do aluno. */
export async function getPainelAluno():
  Promise<PainelAluno> {
  if (USAR_MOCK) {
    await aguardar(
      350,
    );

    const aplicacoes =
      getAplicacoesAlunoMock();

    const progressos =
      getProgressoAlunoMock();

    const resultados =
      await Promise.all(
        aplicacoes.map(
          (aplicacao) =>
            criarResumoAtividadeAlunoMock(
              aplicacao,
              progressos,
            ),
        ),
      );

    const atividades =
      ordenarAtividadesAluno(
        resultados.filter(
          (
            atividade,
          ): atividade is AtividadeAlunoResumo =>
            atividade !==
            null,
        ),
      );

    const pendentes =
      atividades.filter(
        (atividade) =>
          atividade.status ===
          "pendente",
      ).length;

    const emAndamento =
      atividades.filter(
        (atividade) =>
          atividade.status ===
          "em_andamento",
      ).length;

    const concluidas =
      atividades.filter(
        (atividade) =>
          atividade.status ===
          "concluida",
      ).length;

    const progressoGeralPercentual =
      atividades.length ===
      0
        ? 0
        : Math.round(
            atividades.reduce(
              (
                total,
                atividade,
              ) =>
                total +
                atividade
                  .progressoPercentual,
              0,
            ) /
              atividades.length,
          );

    return {
      aluno:
        mockAlunoAtual,

      atividades,

      resumo: {
        totalAtividades:
          atividades.length,

        pendentes,

        emAndamento,

        concluidas,

        progressoGeralPercentual,
      },
    };
  }

  const response =
    await api.get<RespostaPainelAluno>(
      "/aluno/painel",
    );

  return response.data.data;
}