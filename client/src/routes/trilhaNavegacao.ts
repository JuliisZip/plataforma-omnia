/** Hierarquia de navegação, não histórico de cliques. Só aponta para rotas existentes. */
export type PerfilTrilha = 'aluno' | 'professor' | 'psicologo' | 'admin';
export type ItemTrilha = { rotulo: string; rota?: string };
type Nivel = readonly [padrao: string, rotulo: string];

const PAINEIS: Record<PerfilTrilha, Nivel> = {
  aluno: ['/aluno/painel', 'Painel do aluno'],
  professor: ['/professor/painel', 'Painel do professor'],
  psicologo: ['/psicologo/curadoria', 'Curadoria'],
  admin: ['/administracao', 'Administração'],
};

const turmas: Nivel = ['/professor/turmas', 'Minhas turmas'];
const turma: Nivel = ['/professor/turmas/:id', 'Detalhes da turma'];
const atividades: Nivel = ['/professor/atividades', 'Minhas atividades'];
const atividade: Nivel = ['/professor/atividades/:id', 'Detalhes da atividade'];
const aplicar: Nivel = ['/professor/atividades/:id/aplicar', 'Aplicar atividade'];
const revisao: Nivel = ['/psicologo/curadoria/:id', 'Revisar atividade'];
const biblioteca: Nivel = ['/biblioteca', 'Biblioteca'];

const ROTAS: readonly (readonly Nivel[])[] = [
  [turmas], [turmas, turma], [turmas, turma, ['/professor/turmas/:id/alunos/:alunoId', 'Detalhes do aluno']],
  [['/professor/acompanhamento', 'Acompanhamento de alunos']],
  [atividades], [atividades, atividade],
  [atividades, atividade, ['/professor/atividades/:id/editar', 'Editar atividade']],
  [atividades, atividade, ['/professor/atividades/:id/historico-curadoria', 'Histórico de curadoria']],
  [atividades, atividade, ['/professor/atividades/:id/ajustes', 'Ajustar atividade']],
  [atividades, atividade, aplicar],
  [atividades, atividade, aplicar, ['/professor/atividades/:id/aplicar/sucesso', 'Confirmação de envio']],
  [atividades, atividade, aplicar, ['/professor/atividades/:id/aplicar/erro', 'Erro no envio']],
  [revisao], [revisao, ['/psicologo/curadoria/:id/ajustes', 'Solicitar ajustes']],
  [['/psicologo/historico', 'Histórico de validações']],
  [['/aluno/atividades/:id/executar', 'Escolher atividade']],
  [['/aluno/atividades/:id/feedback', 'Escolher atividade para feedback']],
  [['/aluno/aplicacoes/:id/executar', 'Executar atividade']],
  [['/aluno/aplicacoes/:id/feedback', 'Feedback da atividade']],
  [biblioteca], [biblioteca, ['/biblioteca/assistente', 'Assistente de pesquisa']],
  [['/recomendacoes', 'Recomendações']], [['/perfil', 'Perfil e conta']],
  [['/notificacoes', 'Central de notificações']], [['/conversas', 'Conversas']],
];

function partes(rota: string): string[] {
  return rota.replace(/\/+$/, '').split('/').slice(1);
}

function corresponde(padrao: string, caminho: string[]): boolean {
  const segmentos = partes(padrao);
  return segmentos.length === caminho.length && segmentos.every((seg, i) =>
    seg.startsWith(':') ? Boolean(caminho[i]) : seg.toLowerCase() === caminho[i].toLowerCase());
}

export function obterTrilhaInterna(pathname: string, perfil: PerfilTrilha, assistenteAtivo: boolean): ItemTrilha[] {
  const caminho = partes(pathname);
  const [painel, titulo] = PAINEIS[perfil];
  if (corresponde(painel, caminho) || corresponde('/painel', caminho)) return [{ rotulo: titulo }];
  const niveis = ROTAS.find(n => corresponde(n[n.length - 1][0], caminho));
  const itens: ItemTrilha[] = [{ rotulo: titulo, rota: painel }];
  if (!niveis || (!assistenteAtivo && corresponde('/biblioteca/assistente', caminho))) {
    return [...itens, { rotulo: 'Página não encontrada' }];
  }
  for (const [padrao, rotulo] of niveis) {
    const rota = '/' + caminho.slice(0, partes(padrao).length).join('/');
    itens.push({ rotulo, rota });
  }
  // O nível atual não é um link: evita recarregar a própria página.
  return itens.map((item, i) => i === itens.length - 1 ? { rotulo: item.rotulo } : item);
}
