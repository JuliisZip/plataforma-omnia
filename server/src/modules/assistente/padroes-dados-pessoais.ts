// Padrões rígidos de dados pessoais do assistente de pesquisa (fase 5, fatia 1). Funções puras, sem acesso a banco e sem gravar nada.
//
// Estes padrões decidem a RECUSA de uma consulta e devem receber o texto já normalizado por normalizarParaDeteccao()
// (normalizacao-deteccao.ts); o filtro faz isso. A família é a mesma que a publicação usa em biblioteca.routes.ts (e-mail, UUID e
// telefone), mas os padrões de telefone e CPF daqui são MAIS amplos e independentes dela:
//  - o padrão de telefone da publicação começa por \b antes do parêntese, e \b nunca casa entre um espaço e "(": a publicação
//    NÃO detecta "(11) 91234-5678" nem "tel:(11) 91234-5678". Aqui o limite à esquerda é (?<!\d). A publicação NÃO foi alterada
//    (fica para etapa própria);
//  - CPF não existe na publicação: com a pontuação exata (000.000.000-00) a recusa é direta; com separadores irregulares ou sem
//    separador (11 dígitos, com "." "-" ou espaço opcionais entre os grupos 3-3-3-2) exige dígitos verificadores válidos.
//
// Telefone: DDD [1-9][1-9], com ou sem parênteses; número de 8 ou 9 dígitos com separador (hífen ou espaço) e nono dígito
// opcionalmente separado ("(11) 9 1234-5678"); DDD entre parênteses e número CORRIDO de 8 ou 9 dígitos ("(11) 912345678", "(11)12345678",
// com ou sem espaço depois do parêntese); "+55" seguido de 10 ou 11 dígitos corridos, ou de DDD (com ou sem parênteses) e número corrido
// de 8 ou 9 dígitos ("+55 11 912345678"), também contam. Sem parênteses e sem "+55", dígitos corridos ("11912345678") continuam fora.
// EXCEÇÃO DE INTERVALO DE ANOS: sem parênteses e sem "+55", dois grupos de 4 dígitos que formem um intervalo de anos (1000 a 2099, o
// segundo maior ou igual ao primeiro, separados por espaço ou hífen) NÃO contam como telefone ("12 2023-2024"). RISCO RESIDUAL: um
// telefone fixo sem parênteses cuja forma coincida com um intervalo de anos (por exemplo "11 2023-2024") não é detectado.
// Ficam FORA da recusa: telefone sem DDD, telefone só com dígitos sem "+55" (11912345678, salvo se for um CPF válido), CEP, endereço,
// RG, data de nascimento e matrícula. Nada aqui reconhece nome de pessoa: isso é só um aviso (filtro-dados-pessoais.ts).
//
// SAÚDE (fatia 2): a categoria 'saude' recusa a consulta quando ela traz informação de saúde de UMA PESSOA, por sinais fortes:
//  - documento ou registro clínico: laudo, prontuário, CID (CID-10, CID F84), "diagnosticado/a", receita ou atestado médico, "medicado/a";
//  - nome de medicamento de uso psiquiátrico ou neurológico (lista curta abaixo);
//  - referência individual (possessivo + aluno/filho: "meu aluno", "minha filha"; "o aluno que tem...") JUNTO com o nome de uma condição.
// NÃO recusa o tema de estudo: "estratégias inclusivas para TDAH", "matemática para estudantes autistas", "avaliação diagnóstica" e
// "tratamento de água" seguem normalmente (a lista de condições sozinha nunca recusa). É redução de risco, não detecção completa: descrições
// indiretas de saúde ("meu aluno que toma remédio para a cabeça") e condições fora da lista não são pegas.

export type CategoriaDadoPessoal = 'email' | 'uuid' | 'cpf' | 'telefone' | 'saude';

export const PADRAO_EMAIL = /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
export const PADRAO_UUID = /\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/i;
export const PADRAO_CPF_PONTUADO = /(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/;
// 11 dígitos em grupos 3-3-3-2 com "." "-" ou espaço opcionais entre eles (inclui os 11 dígitos corridos).
export const PADRAO_CPF_IRREGULAR = /(?<!\d)(\d{3})[. -]?(\d{3})[. -]?(\d{3})[. -]?(\d{2})(?!\d)/g;
// "+55" seguido de 10 ou 11 dígitos corridos (separador opcional depois do +55).
export const PADRAO_MAIS55_CORRIDO = /(?<!\d)\+55[ -]?\d{10,11}(?!\d)/;
// DDD entre parênteses seguido de número CORRIDO de 8 ou 9 dígitos, com ou sem espaço depois do parêntese: "(11) 912345678", "(11)12345678".
export const PADRAO_DDD_PARENTESES_CORRIDO = /(?<!\d)\([1-9][1-9]\)\s*\d{8,9}(?!\d)/;
// "+55" seguido de DDD (com ou sem parênteses, separador opcional) e número corrido de 8 ou 9 dígitos: "+55 11 912345678", "+55 (11) 12345678".
export const PADRAO_MAIS55_DDD_CORRIDO = /(?<!\d)\+55[ -]?(?:\([1-9][1-9]\)|[1-9][1-9])[ -]?\d{8,9}(?!\d)/;
// Forma do telefone com DDD. Grupos: prefixo (+55 ou 55), ddd (com parênteses ou seguido de espaço/hífen), nono (nono dígito
// separado), g1 e g2 (os dois últimos blocos do número). Esta expressão sozinha NÃO aplica a exceção de intervalo de anos:
// use temTelefone().
export const PADRAO_TELEFONE =
  /(?<!\d)(?<prefixo>\+?55[ -]?)?(?<ddd>\([1-9][1-9]\)\s*|[1-9][1-9][ -])(?<nono>9[ -])?(?<g1>\d{4,5})[- ](?<g2>\d{4})(?!\d)/;
const PADRAO_TELEFONE_GLOBAL = new RegExp(PADRAO_TELEFONE.source, 'g');

// Dígitos verificadores do CPF (módulo 11). Recusa sequências de um só dígito (000.000.000-00, 111.111.111-11, ...).
export function cpfValido(digitos: string): boolean {
  if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false;
  const numeros = [...digitos].map(Number);
  for (const n of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += numeros[i]! * (n + 1 - i);
    const resto = soma % 11;
    const esperado = resto < 2 ? 0 : 11 - resto;
    if (numeros[n] !== esperado) return false;
  }
  return true;
}

const temCpfComSeparadores = (texto: string): boolean =>
  [...texto.matchAll(PADRAO_CPF_IRREGULAR)].some((m) => cpfValido(m[1]! + m[2]! + m[3]! + m[4]!));

const ehAno = (n: number): boolean => n >= 1000 && n <= 2099;

// Intervalo de anos: dois grupos de 4 dígitos, cada um entre 1000 e 2099, o segundo maior ou igual ao primeiro.
export function formaIntervaloDeAnos(g1: string, g2: string): boolean {
  if (g1.length !== 4 || g2.length !== 4) return false;
  const a = Number(g1);
  const b = Number(g2);
  return ehAno(a) && ehAno(b) && b >= a;
}

export function temTelefone(texto: string): boolean {
  if (PADRAO_MAIS55_CORRIDO.test(texto) || PADRAO_MAIS55_DDD_CORRIDO.test(texto) || PADRAO_DDD_PARENTESES_CORRIDO.test(texto)) return true;
  for (const m of texto.matchAll(PADRAO_TELEFONE_GLOBAL)) {
    const g = m.groups!;
    const comParenteses = g.ddd!.startsWith('(');
    const comMais55 = (g.prefixo ?? '').startsWith('+');
    // A exceção vale só sem parênteses, sem "+55" e sem nono dígito separado.
    if (!comParenteses && !comMais55 && g.nono === undefined && formaIntervaloDeAnos(g.g1!, g.g2!)) continue;
    return true;
  }
  return false;
}

// Saúde de uma pessoa (fatia 2). O texto é comparado sem acento e em minúsculas, só aqui dentro; nada disso sai da função.
const sinal = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
const MEDICAMENTOS = /\b(?:ritalina|concerta|venvanse|metilfenidato|lisdexanfetamina|atomoxetina|risperidona|aripiprazol|haloperidol|fluoxetina|sertralina|clonazepam|rivotril|carbamazepina|fenobarbital|fenitoina|valproato)\b/;
const SINAIS_CLINICOS = /\b(?:laudos?|prontuario|diagnosticad[oa]s?|medicad[oa]s?|cid[- ]?(?:10|11)|cid[- ]?[a-z]\d{1,2}(?:\.\d)?|(?:receita|atestado)\s+medic[oa])\b/;
const CONDICAO = /\b(?:tdah|tda|tea|autis\w*|asperger|dislexi\w*|discalculi\w*|disgrafi\w*|down|paralisia|epilepsi\w*|esquizofreni\w*|depress\w*|ansiedade|bipolar|transtorn\w*|deficienc\w*|surdez|surd[oa]|cegueira|cego|cega|hiperativ\w*|diabet\w*|cancer|hiv|aids|anorexi\w*|bulimi\w*|autolesao|suicid\w*|tourette|toc)\b/;
const PESSOA = '(?:aluno|aluna|alunos|alunas|filho|filha|filhos|filhas|estudante|estudantes|crianca|criancas|menino|menina|sobrinho|sobrinha|neto|neta|colega)';
const REFERENCIA_INDIVIDUAL = new RegExp(
  [
    String.raw`\b(?:meu|minha|meus|minhas|nosso|nossa|nossos|nossas)\s+(?:\w+\s+){0,2}?${PESSOA}\b`,
    String.raw`\b${PESSOA}\s+(?:meu|minha|dele|dela)\b`,
    String.raw`\b(?:o|a|um|uma)\s+${PESSOA}\s+(?:que\s+)?(?:tem|possui|apresenta|e portador|e portadora)\b`,
    String.raw`\b(?:ele|ela)\s+(?:tem|possui|apresenta)\b`,
  ].join('|'),
);
export function temSaudeDeUmaPessoa(textoNormalizado: string): boolean {
  const t = sinal(textoNormalizado);
  if (MEDICAMENTOS.test(t) || SINAIS_CLINICOS.test(t)) return true;
  return REFERENCIA_INDIVIDUAL.test(t) && CONDICAO.test(t);
}

// Ordem de verificação: se mais de uma categoria aparece, vale a primeira desta lista.
export const PADROES_RECUSA: ReadonlyArray<{ categoria: CategoriaDadoPessoal; rotulo: string; detectar: (texto: string) => boolean }> = [
  { categoria: 'email', rotulo: 'um e-mail', detectar: (t) => PADRAO_EMAIL.test(t) },
  { categoria: 'uuid', rotulo: 'um identificador (UUID)', detectar: (t) => PADRAO_UUID.test(t) },
  { categoria: 'cpf', rotulo: 'um CPF', detectar: (t) => PADRAO_CPF_PONTUADO.test(t) || temCpfComSeparadores(t) },
  { categoria: 'telefone', rotulo: 'um telefone', detectar: temTelefone },
  { categoria: 'saude', rotulo: 'informação de saúde de uma pessoa', detectar: temSaudeDeUmaPessoa },
];

// Orientação mostrada ao usuário: cita só a categoria, nunca o trecho.
export const orientacaoDaRecusa = (rotulo: string): string =>
  `Sua busca parece conter ${rotulo}. Por segurança, não digite dados pessoais. Descreva só o tema da atividade.`;
