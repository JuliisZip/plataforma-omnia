/*
 * Serviço responsável pelos alunos disponíveis
 * para vínculo com uma turma.
 *
 * Este arquivo simula a futura busca de usuários
 * com perfil de aluno já cadastrados no sistema.
 *
 * Importante:
 * - este serviço NÃO cria contas;
 * - não cria usuários;
 * - não define senha;
 * - apenas disponibiliza alunos existentes
 *   para que o professor possa vinculá-los.
 *
 * O vínculo propriamente dito é realizado pelo
 * turmaService, garantindo que toda a Gestão de
 * Turmas utilize uma única fonte de dados.
 */

import {
  adicionarAlunoNaTurma as adicionarAlunoNaTurmaService,
  getTurmaPorId,
} from "./turmaService";

import type {
  AlunoResumo,
} from "../types/turma.types";

/*
 * Aluno disponível utiliza exatamente a mesma
 * estrutura dos demais alunos do sistema.
 *
 * A matrícula já faz parte de AlunoResumo,
 * portanto não precisamos criar outro formato
 * incompatível com a Gestão de Turmas.
 */
export interface AlunoDisponivel
  extends AlunoResumo {
  matricula: string;
}

/*
 * Simula alunos que já possuem perfil cadastrado,
 * mas ainda poderão ser associados às turmas.
 *
 * Futuramente esta lista será substituída por
 * uma consulta ao backend.
 */
const ALUNOS_DISPONIVEIS: AlunoDisponivel[] = [
  {
    id: "aluno-disponivel-1",
    nome: "Pedro Henrique",
    matricula: "20260018",
    atipicidade: "tdah",
    emAcompanhamento: false,
  },
  {
    id: "aluno-disponivel-2",
    nome: "Júlia Mendes",
    matricula: "20260024",
    atipicidade: "tea",
    emAcompanhamento: false,
  },
  {
    id: "aluno-disponivel-3",
    nome: "Rafael Nogueira",
    matricula: "20260031",
    atipicidade: "dislexia",
    emAcompanhamento: false,
  },
  {
    id: "aluno-disponivel-4",
    nome: "Sofia Carvalho",
    matricula: "20260037",
    atipicidade: "tdah",
    emAcompanhamento: false,
  },
];

/*
 * Retorna todos os alunos que representam
 * usuários já cadastrados no sistema.
 */
export async function getAlunosDisponiveis(): Promise<
  AlunoDisponivel[]
> {
  return [
    ...ALUNOS_DISPONIVEIS,
  ];
}

/*
 * Retorna os alunos disponíveis que ainda
 * não pertencem à turma informada.
 *
 * Isso impede que um aluno seja adicionado
 * duas vezes à mesma turma.
 */
export async function getAlunosDisponiveisParaTurma(
  turmaId: string,
): Promise<
  AlunoDisponivel[]
> {
  const turma =
    await getTurmaPorId(
      turmaId,
    );

  if (!turma) {
    return [];
  }

  const idsAlunosDaTurma =
    new Set(
      turma.alunos.map(
        (aluno) =>
          aluno.id,
      ),
    );

  return ALUNOS_DISPONIVEIS.filter(
    (aluno) =>
      !idsAlunosDaTurma.has(
        aluno.id,
      ),
  );
}

/*
 * Retorna, entre os alunos disponíveis,
 * aqueles que atualmente pertencem à turma.
 *
 * Mantemos esta função para compatibilidade
 * com a página de detalhes da turma.
 */
export async function getAlunosVinculadosTurma(
  turmaId: string,
): Promise<
  AlunoDisponivel[]
> {
  const turma =
    await getTurmaPorId(
      turmaId,
    );

  if (!turma) {
    return [];
  }

  const idsDisponiveis =
    new Set(
      ALUNOS_DISPONIVEIS.map(
        (aluno) =>
          aluno.id,
      ),
    );

  return turma.alunos.filter(
    (aluno) =>
      idsDisponiveis.has(
        aluno.id,
      ),
  ) as AlunoDisponivel[];
}

/*
 * Vincula o aluno existente à turma.
 *
 * A persistência é delegada ao turmaService,
 * fazendo com que o aluno passe a funcionar
 * exatamente como os demais alunos da turma.
 */
export async function adicionarAlunoNaTurma(
  turmaId: string,
  alunoId: string,
): Promise<boolean> {
  const aluno =
    ALUNOS_DISPONIVEIS.find(
      (item) =>
        item.id ===
        alunoId,
    );

  if (!aluno) {
    return false;
  }

  return adicionarAlunoNaTurmaService(
    turmaId,
    aluno,
  );
}