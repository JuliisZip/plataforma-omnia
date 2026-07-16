export interface AlunoResumo {
  id: string;
  nome: string;
}

export interface Turma {
  id: string;
  nome: string;
  anoLetivo: number;
  quantidadeAlunos: number;
  alunos: AlunoResumo[];
}