// Padrões rígidos de dados pessoais do assistente de pesquisa (fase 5, fatia 1). Funções puras, sem acesso a banco e sem gravar nada.
//
// Estes padrões decidem a RECUSA de uma consulta. A família é a mesma que a publicação usa em biblioteca.routes.ts (e-mail, UUID e
// telefone), com duas diferenças medidas na etapa 5.29:
//  - o padrão de telefone da publicação começa por \b antes do parêntese, e \b nunca casa entre um espaço e "(": a publicação
//    NÃO detecta "(11) 91234-5678" nem "tel:(11) 91234-5678" (só "11 91234-5678"). Aqui o limite à esquerda é (?<!\d), que vale
//    para os dois formatos. A publicação não foi alterada (fora do escopo desta etapa);
//  - CPF não existe na publicação: com pontuação (000.000.000-00) a recusa é direta; só com 11 dígitos exige dígitos verificadores
//    válidos, para não recusar um número qualquer de 11 dígitos.
//
// O telefone exige DDD e separadores, para não recusar anos letivos como "2026-2027". Ficam FORA da recusa: telefone sem DDD,
// telefone só com dígitos (11912345678, salvo se for um CPF válido), CEP e endereço. Nada aqui reconhece nome de pessoa: isso é só
// um aviso (filtro-dados-pessoais.ts). Termos de saúde ficam para a fatia 2.

export type CategoriaDadoPessoal = 'email' | 'uuid' | 'cpf' | 'telefone';

export const PADRAO_EMAIL = /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
export const PADRAO_UUID = /\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/i;
export const PADRAO_CPF_PONTUADO = /(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/;
export const PADRAO_ONZE_DIGITOS = /(?<!\d)\d{11}(?!\d)/g;
export const PADRAO_TELEFONE = /(?<!\d)(?:\+?55[ -]?)?(?:\(\d{2}\)\s*|\d{2}[ -])\d{4,5}[- ]\d{4}(?!\d)/;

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

const temCpfSoComDigitos = (texto: string): boolean => (texto.match(PADRAO_ONZE_DIGITOS) ?? []).some(cpfValido);

// Ordem de verificação: se mais de uma categoria aparece, vale a primeira desta lista.
export const PADROES_RECUSA: ReadonlyArray<{ categoria: CategoriaDadoPessoal; rotulo: string; detectar: (texto: string) => boolean }> = [
  { categoria: 'email', rotulo: 'um e-mail', detectar: (t) => PADRAO_EMAIL.test(t) },
  { categoria: 'uuid', rotulo: 'um identificador (UUID)', detectar: (t) => PADRAO_UUID.test(t) },
  { categoria: 'cpf', rotulo: 'um CPF', detectar: (t) => PADRAO_CPF_PONTUADO.test(t) || temCpfSoComDigitos(t) },
  { categoria: 'telefone', rotulo: 'um telefone', detectar: (t) => PADRAO_TELEFONE.test(t) },
];

// Orientação mostrada ao usuário: cita só a categoria, nunca o trecho.
export const orientacaoDaRecusa = (rotulo: string): string =>
  `Sua busca parece conter ${rotulo}. Por segurança, não digite dados pessoais. Descreva só o tema da atividade.`;
