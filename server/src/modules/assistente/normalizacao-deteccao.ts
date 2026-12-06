// Normalização usada SÓ para detectar dados pessoais (fase 5, fatia 1). Módulo puro: o texto que segue para a busca NÃO passa por
// aqui e não muda; o resultado desta função existe apenas dentro do filtro, para os padrões enxergarem a mesma coisa que uma
// pessoa enxerga (dígitos de largura total, espaço sem quebra e hífens Unicode viram os caracteres comuns).
//
//  1. NFKC (dígitos de largura total viram ASCII; espaços especiais e a maioria dos hífens de compatibilidade são mapeados);
//  2. remove caracteres de largura zero (U+200B a U+200D, U+2060, U+FEFF) e o hífen suave (U+00AD);
//  3. todo espaço Unicode (categoria Zs: U+00A0, U+2007, U+202F, U+3000 etc.) vira o espaço comum;
//  4. hífens e travessões Unicode (U+2010 a U+2015, U+2212) viram "-".
const INVISIVEIS = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;
const ESPACOS_UNICODE = /\p{Zs}/gu;
const HIFENS_UNICODE = /[\u2010-\u2015\u2212]/g;

export function normalizarParaDeteccao(texto: string): string {
  return texto.normalize('NFKC').replace(INVISIVEIS, '').replace(ESPACOS_UNICODE, ' ').replace(HIFENS_UNICODE, '-');
}
