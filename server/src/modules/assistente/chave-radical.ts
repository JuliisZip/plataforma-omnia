import { Prisma } from '@prisma/client';

// CHAVE DE COMPARAÇÃO POR RADICAL (E6b). Um termo de sinônimo e uma janela de palavras digitadas são comparados pela MESMA chave que a
// tsquery das alternativas usa, que é o caminho do vetor guardado (public.biblioteca_tsvector_pt):
//   biblioteca_preparar_pt  ->  phraseto_tsquery('pg_catalog.portuguese')  ->  dobra dos lexemas com translate (as mesmas 24 letras).
// Assim "frações", "fracoes", "fração" e "FRAÇÃO" têm a mesma chave, e "listas de verificações" tem a de "lista de verificação". A chave
// carrega também a posição das palavras (um termo composto só casa com as palavras na mesma ordem e distância). Um texto só de palavras
// ignoradas (por exemplo, "de") gera tsquery sem nós: não tem chave e não aciona nada. NUNCA se usa biblioteca_dobrar_pt antes do stemmer.
// Nada aqui normaliza texto em JavaScript: tudo é SQL do banco.

export const ACENTOS = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
export const SEM_ACENTOS = 'aaaaaeeeeiiiiooooouuuucn';
export const CARACTERES_DA_DOBRA = { de: ACENTOS, para: SEM_ACENTOS } as const;

// tsquery do texto (ainda com os acentos dos lexemas, como o stemmer a devolve).
export const tsqueryDoTexto = (texto: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`phraseto_tsquery('pg_catalog.portuguese', public.biblioteca_preparar_pt(${texto}))`;

// Dobra dos acentos dos lexemas sobre o TEXTO da tsquery. O texto resultante é a CHAVE (a comparação entre janela e termo); convertido
// de volta com ::tsquery, é a alternativa da busca. Termo sem nós (numnode = 0) não tem chave: o chamador o filtra.
export const dobrarLexemas = (tsquery: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`translate((${tsquery})::text, ${ACENTOS}::text, ${SEM_ACENTOS}::text)`;
