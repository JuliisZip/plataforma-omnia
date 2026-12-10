// Termos que podem SAIR do servidor na busca externa (fase 5, fatia 2). Módulo PURO: sem banco, sem rede, sem log.
//
// REGRA CENTRAL: a fonte externa nunca recebe o texto digitado. Recebe só palavras que estão NESTA lista, na forma canônica daqui (nunca a
// forma digitada). Qualquer outra palavra (nomes de pessoas, de escolas, de turmas, números, siglas, termos de saúde individuais, palavras
// desconhecidas) é descartada em silêncio e só aparece como CONTAGEM ("N palavras não foram enviadas"), nunca como texto.
//
// A lista é de VOCABULÁRIO PEDAGÓGICO: disciplinas, conteúdos do ensino fundamental, metodologias e temas de inclusão. Nomes de condições
// (TDAH, autismo, dislexia...) estão aqui só como TEMA de estudo (a doc da etapa 551 prevê consultas como "estratégias inclusivas para TDAH").
// Quando a consulta fala de UMA pessoa com uma condição ("meu aluno com TDAH"), ela é recusada pelo filtro de saúde
// (padroes-dados-pessoais.ts) e nunca chega aqui. Termos de saúde gerais (saúde, doença, remédio, diagnóstico...) NÃO estão na lista.
//
// Cada entrada é uma palavra só, em minúsculas e com acento. A comparação ignora acento e maiúsculas e aceita as flexões de plural
// geradas por pluralizar() (fração, frações; animal, animais; jovem, jovens).

const LISTA: readonly string[] = [
  // áreas e disciplinas
  'matemática', 'português', 'língua', 'portuguesa', 'linguagem', 'ciência', 'ciências', 'história', 'geografia', 'arte', 'artes',
  'educação', 'física', 'química', 'biologia', 'inglês', 'literatura', 'música', 'ensino', 'aprendizagem', 'escola', 'escolar', 'sala',
  'aula', 'aulas', 'disciplina', 'conteúdo', 'currículo', 'curricular', 'interdisciplinar', 'transdisciplinar',
  // níveis
  'fundamental', 'infantil', 'médio', 'básica', 'ano', 'anos', 'iniciais', 'finais', 'alfabetização', 'letramento', 'numeramento',
  // matemática
  'fração', 'porcentagem', 'percentual', 'decimal', 'número', 'numeral', 'operação', 'adição', 'subtração', 'multiplicação', 'divisão',
  'equação', 'inequação', 'primeiro', 'segundo', 'grau', 'expressão', 'algébrica', 'álgebra', 'geometria', 'plana', 'espacial',
  'triângulo', 'quadrado', 'retângulo', 'círculo', 'circunferência', 'ângulo', 'área', 'perímetro', 'volume', 'medida', 'grandeza',
  'proporção', 'razão', 'regra', 'potência', 'raiz', 'função', 'gráfico', 'tabela', 'estatística', 'probabilidade', 'média', 'mediana',
  'problema', 'resolução', 'cálculo', 'aritmética', 'simetria', 'polígono', 'sólido', 'cartesiano', 'reta', 'sistema', 'incógnita',
  'juros', 'mmc', 'mdc', 'múltiplo', 'divisor', 'primo', 'inteiro', 'racional', 'real', 'pitágoras', 'teorema', 'lógica', 'pensamento',
  'computacional', 'robótica', 'programação', 'matemático',
  // língua portuguesa
  'leitura', 'escrita', 'texto', 'interpretação', 'compreensão', 'produção', 'gênero', 'textual', 'narrativa', 'poema', 'poesia', 'conto',
  'crônica', 'notícia', 'reportagem', 'gramática', 'ortografia', 'vocabulário', 'fonologia', 'consciência', 'fonológica', 'redação',
  'leitor', 'oralidade', 'argumentação', 'coesão', 'coerência', 'verbo', 'substantivo', 'adjetivo', 'pontuação', 'história em quadrinhos',
  'quadrinhos', 'fábula', 'lenda', 'biblioteca', 'livro', 'livros',
  // ciências
  'fotossíntese', 'planta', 'célula', 'ecossistema', 'ambiente', 'ambiental', 'sustentabilidade', 'reciclagem', 'água', 'ciclo',
  'hidrológico', 'solo', 'ar', 'clima', 'tempo', 'solar', 'planeta', 'sol', 'lua', 'terra', 'estrela', 'universo', 'astronomia', 'energia',
  'matéria', 'corpo', 'humano', 'animal', 'vegetal', 'cadeia', 'alimentar', 'biodiversidade', 'poluição', 'lixo', 'experimento',
  'experimental', 'científico', 'alfabetização científica', 'microscópio', 'eletricidade', 'magnetismo', 'luz', 'som', 'calor',
  'temperatura', 'mudança', 'estado', 'misturas', 'reprodução', 'ecologia', 'natureza', 'recursos', 'naturais',
  // geografia e história
  'região', 'brasil', 'brasileiro', 'brasileira', 'nordeste', 'sudeste', 'sul', 'norte', 'centro', 'oeste', 'colônia', 'colonial',
  'colonização', 'império', 'república', 'independência', 'escravidão', 'indígena', 'povos', 'cultura', 'sociedade', 'território',
  'população', 'paisagem', 'mapa', 'cartografia', 'urbanização', 'relevo', 'hidrografia', 'bioma', 'cerrado', 'amazônia', 'caatinga',
  'mata', 'atlântica', 'pantanal', 'pampa', 'revolução', 'industrial', 'idade', 'antiga', 'moderna', 'contemporânea', 'guerra', 'mundial',
  'cidadania', 'democracia', 'direitos', 'humanos', 'migração', 'comércio', 'trabalho', 'economia', 'cidade', 'campo', 'rural', 'urbano',
  'francesa', 'egito', 'grécia', 'roma', 'europa', 'áfrica', 'américa', 'ásia', 'oceania', 'mesopotâmia', 'maia', 'asteca', 'inca', 'tupi',
  'guarani', 'medieval', 'feudalismo', 'renascimento', 'iluminismo', 'portugueses', 'africanos', 'cana', 'açúcar', 'ouro', 'mineração', 'bandeirantes', 'abolição',
  // didática e metodologias
  'avaliação', 'formativa', 'diagnóstica', 'somativa', 'adaptação', 'adaptações', 'plano', 'sequência', 'didática', 'metodologia',
  'estratégia', 'estratégias', 'ativa', 'ativas', 'projeto', 'projetos', 'baseada', 'gamificação', 'jogo', 'jogos', 'lúdico', 'brincadeira',
  'tecnologia', 'digital', 'engajamento', 'motivação', 'formação', 'docente', 'professor', 'professora', 'estudante', 'aluno', 'aluna',
  'criança', 'adolescente', 'competência', 'habilidade', 'bncc', 'base', 'nacional', 'comum', 'atividade', 'atividades', 'exercício',
  'material', 'recurso', 'prática', 'práticas', 'colaborativa', 'cooperativa', 'investigação', 'resolução de problemas', 'criatividade',
  'feedback', 'rubrica', 'portfólio', 'planejamento', 'intervenção', 'pedagógica', 'pedagógico', 'educacional', 'educativo', 'família',
  // inclusão e acessibilidade (temas de estudo; condições só como tema, ver cabeçalho)
  'inclusão', 'inclusiva', 'inclusivo', 'inclusivas', 'especial', 'tdah', 'tea', 'autismo', 'autista', 'dislexia', 'discalculia',
  'disgrafia', 'deficiência', 'visual', 'auditiva', 'intelectual', 'múltipla', 'surdez', 'cegueira', 'libras', 'braille', 'assistiva',
  'acessibilidade', 'acessível', 'comunicação', 'alternativa', 'aee', 'atendimento', 'especializado', 'neurodiversidade', 'neurodivergente',
  'superdotação', 'habilidades', 'down', 'síndrome', 'diferenciação', 'universal', 'desenho', 'diversidade', 'equidade', 'apoio',
  'dificuldade', 'dificuldades', 'transtorno', 'transtornos', 'espectro', 'altas',
];

export const TAMANHO_MAXIMO_TERMO = 30;
export const MAXIMO_DE_TERMOS = 8;

// Conectivos que não contam como "palavra não enviada" (não carregam tema).
const CONECTIVOS = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no', 'nas', 'nos', 'e', 'ou', 'para', 'pra',
  'por', 'com', 'sem', 'sobre', 'ao', 'aos', 'à', 'às', 'que', 'se', 'como', 'mais', 'menos', 'muito', 'bem', 'entre', 'pelo', 'pela',
  'ate', 'ser', 'ter', 'fazer', 'preciso', 'quero', 'busco', 'procuro', 'material', 'ideias', 'ideia', 'sugestao', 'sugestoes', 'dicas',
]);

export const sinal = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

// Plurais regulares do português, sobre a forma SEM acento. Cobre fração/frações, animal/animais, jovem/jovens, mulher/mulheres, luz/luzes.
export function pluralizar(base: string): string[] {
  const f = new Set<string>([base, `${base}s`, `${base}es`]);
  if (base.endsWith('ao')) f.add(`${base.slice(0, -2)}oes`).add(`${base.slice(0, -2)}aes`);
  if (base.endsWith('al')) f.add(`${base.slice(0, -2)}ais`);
  if (base.endsWith('el')) f.add(`${base.slice(0, -2)}eis`);
  if (base.endsWith('m')) f.add(`${base.slice(0, -1)}ns`);
  if (base.endsWith('l') && !base.endsWith('al') && !base.endsWith('el')) f.add(`${base.slice(0, -1)}is`);
  return [...f];
}

// forma sem acento (e flexões) -> forma canônica da lista. Entradas com espaço ficam de fora do mapa por palavra (são frases): as palavras
// delas já estão listadas sozinhas.
const MAPA = new Map<string, string>();
for (const canonico of LISTA) {
  if (/\s/.test(canonico) || canonico.length > TAMANHO_MAXIMO_TERMO) continue;
  for (const forma of pluralizar(sinal(canonico))) if (!MAPA.has(forma)) MAPA.set(forma, canonico);
}

export const palavraPermitida = (palavra: string): string | undefined => MAPA.get(sinal(palavra));

// Compatível com avisoNomeProvavel(): uma "lista de palavras ignoradas" que também reconhece as flexões e ignora acento.
export const PALAVRAS_PERMITIDAS_SEM_ACENTO: ReadonlySet<string> = new Set(MAPA.keys());
export const dobrarSemAcento = (palavra: string): string => sinal(palavra);

const PALAVRA = /[\p{L}\p{M}]+/gu;

export interface TermosDerivados {
  termos: string[]; // forma canônica, sem repetição, no máximo MAXIMO_DE_TERMOS, na ordem em que aparecem na busca
  naoEnviados: number; // quantas palavras com sentido de tema foram descartadas (só a contagem)
}

export function derivarTermosExternos(busca: string): TermosDerivados {
  const termos: string[] = [];
  let naoEnviados = 0;
  for (const p of busca.normalize('NFC').match(PALAVRA) ?? []) {
    const minuscula = sinal(p);
    if (CONECTIVOS.has(minuscula) && !MAPA.has(minuscula)) continue;
    if (minuscula.length < 2) continue;
    const canonico = MAPA.get(minuscula);
    if (!canonico) {
      naoEnviados++;
      continue;
    }
    if (!termos.includes(canonico)) {
      if (termos.length >= MAXIMO_DE_TERMOS) naoEnviados++;
      else termos.push(canonico);
    }
  }
  return { termos, naoEnviados };
}

// Contexto pessoal, escolar ou de menores: NÃO recusa a consulta (a busca interna segue), mas bloqueia a saída para a fonte externa.
// Atua sobre o texto sem acento e em minúsculas. É redução de risco, não anonimização: a barreira principal é a lista acima.
const SUJEITO = '(?:aluno|aluna|alunos|alunas|filho|filha|filhos|filhas|estudante|estudantes|crianca|criancas|menino|menina|sobrinho|sobrinha|neto|neta|colega)';
const PADROES_CONTEXTO: readonly RegExp[] = [
  // possessivo + pessoa ("meu aluno", "minha filha", "nossa turma")
  new RegExp(`\\b(?:meu|minha|meus|minhas|nosso|nossa|nossos|nossas)\\s+(?:\\w+\\s+){0,2}?(?:${SUJEITO}|turma|sala|escola|colegio|professor|professora)\\b`),
  new RegExp(`\\b${SUJEITO}\\s+(?:meu|minha|dele|dela)\\b`),
  // dados escolares individuais
  /\b(?:turma|matricula|boletim|historico escolar|prontuario|responsavel|nascimento|aniversario|endereco|cep|rg)\b/,
  // série com letra de turma ("6ºB", "7 o a")
  /\b\d{1,2}\s*[ºo°]\s*[a-e]\b/,
  // idade de uma pessoa
  /\b\d{1,2}\s*anos?\s*de\s*idade\b/,
  new RegExp(`\\b${SUJEITO}\\s+de\\s+\\d{1,2}\\s*anos?\\b`),
  /\bidade\s*(?:de\s*)?\d{1,2}\b/,
  // "o aluno X", "a aluna X" com artigo + papel (nome próprio vem a seguir: não dá para saber pela forma sem acento)
  /\b(?:o|a)\s+(?:aluno|aluna|menino|menina|crianca)\s+(?:chamad[oa]|de nome)\b/,
];

export type MotivoDeBloqueioExterno = 'contexto_pessoal';

export function bloqueioDeContexto(busca: string): MotivoDeBloqueioExterno | null {
  const t = sinal(busca.normalize('NFKC'));
  return PADROES_CONTEXTO.some((p) => p.test(t)) ? 'contexto_pessoal' : null;
}
