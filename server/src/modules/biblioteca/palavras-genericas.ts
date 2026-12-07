// Palavras genéricas da busca da biblioteca: uma consulta só com elas (por exemplo, "atividades") não diz o que procurar e termina em
// "reformular". Fonte ÚNICA da lista: pesquisa.ts a usa em soGenericas() e a reexporta; o módulo de disciplina e nível do assistente a
// usa para decidir se sobrou tema. A comparação com a consulta é feita no banco, com public.biblioteca_dobrar_pt nos dois lados
// (exercicio = exercício = EXERCÍCIOS). Arquivo sem dependências, para poder ser importado por módulos puros sem abrir conexão.
export const genericas: readonly string[] = ['atividade', 'atividades', 'material', 'materiais', 'exercício', 'exercícios'];
