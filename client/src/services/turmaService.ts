/*
 * Service responsável pelos dados de turmas e alunos.
 *
 * Este arquivo centraliza:
 * - listagem de turmas;
 * - busca de uma turma;
 * - busca de um aluno;
 * - agrupamento das turmas por série;
 * - alunos em acompanhamento;
 * - alteração do estado de acompanhamento;
 * - vínculo de alunos existentes às turmas.
 *
 * Quando os mocks estão habilitados, alterações realizadas
 * pelo professor são persistidas no localStorage.
 */

import api from "./api";

import {
  mockTurmas,
} from "../mocks/turmaMocks";

import type {
  AlunoResumo,
  SerieComTurmas,
  Turma,
} from "../types/turma.types";

/*
 * Estrutura esperada da API real para listagem de turmas.
 */
interface RespostaTurmas {
  success: boolean;

  data: Turma[];
}

/*
 * Estrutura retornada ao localizar um aluno.
 *
 * Mantemos a referência da turma porque as telas
 * individuais precisam apresentar "5º Ano A",
 * sem repetir separadamente "5º Ano".
 */
export interface AlunoComTurma {
  aluno:
    AlunoResumo;

  turma:
    Turma;
}

/*
 * Define se o projeto utiliza os mocks locais.
 */
const USAR_MOCK =
  import.meta.env.VITE_USE_MOCK ===
  "true";

/*
 * Chave utilizada para persistir alterações
 * realizadas na Gestão de Turmas.
 */
const STORAGE_KEY =
  "omnia:turmas";

/*
 * Simula o tempo de resposta da API.
 */
function aguardar(
  tempoMilissegundos:
    number,
) {
  return new Promise<void>(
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

/*
 * Cria uma cópia dos mocks.
 */
function copiarMockTurmas():
  Turma[] {
  return JSON.parse(
    JSON.stringify(
      mockTurmas,
    ),
  ) as Turma[];
}

/*
 * Lê as turmas persistidas no navegador.
 *
 * Caso ainda não exista nenhuma informação salva,
 * inicializa o armazenamento utilizando os mocks.
 */
function lerTurmasMock():
  Turma[] {
  const valorSalvo =
    window.localStorage.getItem(
      STORAGE_KEY,
    );

  if (valorSalvo) {
    try {
      const turmas =
        JSON.parse(
          valorSalvo,
        ) as Turma[];

      return turmas;
    } catch {
      /*
       * Caso o armazenamento esteja inválido,
       * recriamos os dados a partir dos mocks.
       */
    }
  }

  const turmasIniciais =
    copiarMockTurmas();

  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(
      turmasIniciais,
    ),
  );

  return turmasIniciais;
}

/*
 * Salva as turmas no armazenamento local.
 */
function salvarTurmasMock(
  turmas:
    Turma[],
): void {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(
      turmas,
    ),
  );
}

/*
 * Retorna todas as turmas disponíveis.
 */
export async function getTurmas():
  Promise<Turma[]> {
  if (USAR_MOCK) {
    await aguardar(
      300,
    );

    return lerTurmasMock();
  }

  const response =
    await api.get<RespostaTurmas>(
      "/turmas",
    );

  return response.data.data;
}

/*
 * Retorna uma turma específica pelo ID.
 */
export async function getTurmaPorId(
  turmaId:
    string,
): Promise<
  Turma | null
> {
  if (USAR_MOCK) {
    await aguardar(
      200,
    );

    const turmas =
      lerTurmasMock();

    return (
      turmas.find(
        (
          turma,
        ) =>
          turma.id ===
          turmaId,
      ) ?? null
    );
  }

  try {
    const response =
      await api.get<{
        success: boolean;
        data: Turma;
      }>(
        `/turmas/${turmaId}`,
      );

    return response.data.data;
  } catch {
    return null;
  }
}

/*
 * Localiza um aluno em qualquer turma.
 *
 * Como os alunos adicionados agora são incorporados
 * à própria turma, esta função funciona igualmente
 * para alunos originais e adicionados posteriormente.
 */
export async function getAlunoPorId(
  alunoId:
    string,
): Promise<
  AlunoComTurma | null
> {
  const turmas =
    await getTurmas();

  for (
    const turma
    of turmas
  ) {
    const aluno =
      turma.alunos.find(
        (
          item,
        ) =>
          item.id ===
          alunoId,
      );

    if (aluno) {
      return {
        aluno,
        turma,
      };
    }
  }

  return null;
}

/*
 * Adiciona à turma um aluno que já possui
 * cadastro no sistema.
 *
 * No ambiente mock, o aluno é incorporado à própria
 * turma persistida no localStorage.
 *
 * Dessa forma:
 * - Ver aluno funciona;
 * - acompanhamento funciona;
 * - contadores funcionam;
 * - F5 mantém o vínculo;
 * - as demais telas enxergam o mesmo aluno.
 */
export async function adicionarAlunoNaTurma(
  turmaId: string,
  aluno: AlunoResumo,
): Promise<boolean> {
  /*
   * Quando o backend estiver disponível,
   * esta rota realizará o vínculo real.
   */
  if (!USAR_MOCK) {
    try {
      await api.post(
        `/turmas/${turmaId}/alunos`,
        {
          alunoId:
            aluno.id,
        },
      );

      return true;
    } catch {
      return false;
    }
  }

  await aguardar(
    200,
  );

  const turmas =
    lerTurmasMock();

  const turmaExiste =
    turmas.some(
      (turma) =>
        turma.id ===
        turmaId,
    );

  if (!turmaExiste) {
    return false;
  }

  const novasTurmas =
    turmas.map(
      (turma) => {
        if (
          turma.id !==
          turmaId
        ) {
          return turma;
        }

        /*
         * Impede duplicidade dentro da mesma turma.
         */
        const jaExiste =
          turma.alunos.some(
            (item) =>
              item.id ===
              aluno.id,
          );

        if (jaExiste) {
          return turma;
        }

        const novosAlunos = [
          ...turma.alunos,
          {
            ...aluno,
          },
        ];

        return {
          ...turma,

          quantidadeAlunos:
            novosAlunos.length,

          alunos:
            novosAlunos,
        };
      },
    );

  salvarTurmasMock(
    novasTurmas,
  );

  return true;
}

/*
 * Organiza as turmas por série.
 */
export async function getTurmasPorSerie():
  Promise<
    SerieComTurmas[]
  > {
  const turmas =
    await getTurmas();

  const mapaSeries =
    new Map<
      string,
      Turma[]
    >();

  turmas.forEach(
    (
      turma,
    ) => {
      const turmasDaSerie =
        mapaSeries.get(
          turma.serie,
        ) ?? [];

      turmasDaSerie.push(
        turma,
      );

      mapaSeries.set(
        turma.serie,
        turmasDaSerie,
      );
    },
  );

  return Array.from(
    mapaSeries.entries(),
  ).map(
    ([
      serie,
      turmasDaSerie,
    ]) => {
      const quantidadeAlunos =
        turmasDaSerie.reduce(
          (
            total,
            turma,
          ) =>
            total +
            turma.alunos.length,
          0,
        );

      return {
        serie,

        quantidadeTurmas:
          turmasDaSerie.length,

        quantidadeAlunos,

        turmas:
          turmasDaSerie,
      };
    },
  );
}

/*
 * Retorna somente os alunos marcados
 * pelo professor como "Em acompanhamento".
 */
export async function getAlunosEmAcompanhamento():
  Promise<
    AlunoComTurma[]
  > {
  const turmas =
    await getTurmas();

  return turmas.flatMap(
    (
      turma,
    ) =>
      turma.alunos
        .filter(
          (
            aluno,
          ) =>
            aluno.emAcompanhamento,
        )
        .map(
          (
            aluno,
          ) => ({
            aluno,
            turma,
          }),
        ),
  );
}

/*
 * Retorna a quantidade atual de alunos
 * marcados como "Em acompanhamento".
 */
export async function getQuantidadeAlunosEmAcompanhamento():
  Promise<number> {
  const alunos =
    await getAlunosEmAcompanhamento();

  return alunos.length;
}

/*
 * Marca ou desmarca um aluno para acompanhamento.
 */
export async function atualizarAcompanhamentoAluno(
  alunoId:
    string,

  emAcompanhamento:
    boolean,
): Promise<
  AlunoComTurma | null
> {
  if (!USAR_MOCK) {
    try {
      const response =
        await api.patch<{
          success: boolean;

          data:
            AlunoComTurma;
        }>(
          `/alunos/${alunoId}/acompanhamento`,
          {
            emAcompanhamento,
          },
        );

      return response.data.data;
    } catch {
      return null;
    }
  }

  await aguardar(
    200,
  );

  const turmas =
    lerTurmasMock();

  let encontrouAluno =
    false;

  const novasTurmas =
    turmas.map(
      (
        turma,
      ) => {
        const novosAlunos =
          turma.alunos.map(
            (
              aluno,
            ) => {
              if (
                aluno.id !==
                alunoId
              ) {
                return aluno;
              }

              encontrouAluno =
                true;

              return {
                ...aluno,

                emAcompanhamento,
              };
            },
          );

        return {
          ...turma,

          quantidadeAlunos:
            novosAlunos.length,

          alunos:
            novosAlunos,
        };
      },
    );

  if (!encontrouAluno) {
    return null;
  }

  salvarTurmasMock(
    novasTurmas,
  );

  return getAlunoPorId(
    alunoId,
  );
}