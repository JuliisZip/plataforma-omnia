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
  [turmas, ['/professor/acompanhamento', 'Acompanhamento de alunos']],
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
  [biblioteca], [['/biblioteca/assistente', 'Assistente de pesquisa']],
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
    const rota = '/' + partes(padrao).map((seg, i) => seg.startsWith(':') ? caminho[i] : seg).join('/');
    itens.push({ rotulo: padrao === '/biblioteca/assistente' && perfil === 'aluno' ? 'Recomendações' : rotulo, rota });
  }
  // O nível atual não é um link: evita recarregar a própria página.
  return itens.map((item, i) => i === itens.length - 1 ? { rotulo: item.rotulo } : item);
}

/** Uma única seção ativa para os dois menus e os atalhos do cabeçalho.
 * Usa as rotas registradas, não a ordem dos cliques nem prefixos ambíguos. */
export function obterSecaoAtiva(pathname: string, perfil: PerfilTrilha, assistenteAtivo: boolean): string | null {
  const caminho = partes(pathname);
  const [painel] = PAINEIS[perfil];
  if (corresponde(painel, caminho) || corresponde('/painel', caminho)) return painel;
  const niveis = ROTAS.find(n => corresponde(n[n.length - 1][0], caminho));
  if (!niveis) return null;
  const rota = niveis[niveis.length - 1][0];
  if (rota === '/perfil' || rota === '/notificacoes') return rota;
  if (rota === '/biblioteca') return perfil === 'aluno' || perfil === 'professor' ? rota : null;
  if (rota === '/biblioteca/assistente' || rota === '/recomendacoes') {
    if (perfil !== 'aluno' && perfil !== 'professor') return null;
    if (assistenteAtivo) return '/biblioteca/assistente';
    return rota === '/recomendacoes' && perfil === 'aluno' ? rota : null;
  }
  if (perfil === 'aluno' && rota.startsWith('/aluno/')) return painel;
  if (perfil === 'professor') {
    if (rota.startsWith('/professor/turmas') || rota === '/professor/acompanhamento') return '/professor/turmas';
    if (rota.startsWith('/professor/atividades')) return '/professor/atividades';
    if (rota === '/conversas') return rota;
  }
  if (perfil === 'psicologo' && rota.startsWith('/psicologo/curadoria')) return painel;
  if (perfil === 'psicologo' && rota === '/psicologo/historico') return rota;
  return null;
}
