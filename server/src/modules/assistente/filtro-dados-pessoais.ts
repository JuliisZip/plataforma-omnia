import { normalizarParaDeteccao } from './normalizacao-deteccao.js';
import { orientacaoDaRecusa, PADROES_RECUSA, type CategoriaDadoPessoal } from './padroes-dados-pessoais.js';

// Filtro de dados pessoais do assistente de pesquisa (fase 5, fatia 1). Módulo PURO: recebe o texto, devolve só um veredito e
// nunca grava, nunca registra em log e nunca devolve o trecho encontrado.
//
//  - recusa: padrão rígido (e-mail, UUID, CPF, telefone). A orientação cita a categoria, não o trecho;
//  - avisoNomeProvavel: heurística de nome próprio. NÃO recusa e NÃO altera o texto: a busca segue com o texto original.
//
// Não garante: nomes comuns em minúsculas, apelidos, descrições indiretas, CEP e endereço, data de nascimento, RG, matrícula, nome da
// escola ou da turma, dados em outros idiomas ou ofuscados.
// É redução de risco, não anonimização.

export interface ResultadoFiltroDadosPessoais {
  recusa: { categoria: CategoriaDadoPessoal; orientacao: string } | null;
  avisoNomeProvavel: boolean;
}

export interface OpcoesFiltroDadosPessoais {
  // Palavras que não contam como nome próprio mesmo com inicial maiúscula (as disciplinas publicadas, por exemplo), em minúsculas.
  palavrasIgnoradas?: Iterable<string>;
  // Normalização do banco (public.biblioteca_dobrar_pt) para comparar a palavra com as ignoradas já dobradas: "Matematica" e "Matemática"
  // são a mesma palavra ignorada. Sem ela, a comparação é só pela forma em minúsculas.
  dobrar?: (palavra: string) => string;
}

const PALAVRA = /[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu;
const FRASES = /[.!?;:\n]+/;

// Palavra com inicial maiúscula, 3 letras ou mais e ao menos uma minúscula (siglas em maiúsculas ficam de fora), fora do início da
// frase e fora da lista de palavras ignoradas. O primeiro termo de cada frase nunca conta: "Atividades de Matemática" não avisa.
export function avisoNomeProvavel(texto: string, palavrasIgnoradas: ReadonlySet<string> = new Set(), dobrar?: (palavra: string) => string): boolean {
  for (const frase of texto.normalize('NFC').split(FRASES)) {
    const palavras = frase.match(PALAVRA) ?? [];
    for (let i = 1; i < palavras.length; i++) {
      const p = palavras[i]!;
      if ([...p].length < 3) continue;
      if (!/^\p{Lu}/u.test(p) || !/\p{Ll}/u.test(p.slice(1))) continue;
      const minuscula = p.toLocaleLowerCase('pt-BR');
      if (palavrasIgnoradas.has(minuscula) || (dobrar && palavrasIgnoradas.has(dobrar(minuscula)))) continue;
      return true;
    }
  }
  return false;
}

export function analisarDadosPessoais(texto: string, opcoes: OpcoesFiltroDadosPessoais = {}): ResultadoFiltroDadosPessoais {
  // A recusa olha o texto normalizado para detecção (NFKC, sem largura zero, espaços e hífens comuns); o aviso de nome olha o texto
  // original em NFC. Nenhum dos dois devolve texto: o que segue para a busca é sempre o texto original do chamador.
  const detectavel = normalizarParaDeteccao(texto);
  const achado = PADROES_RECUSA.find((p) => p.detectar(detectavel));
  return {
    recusa: achado ? { categoria: achado.categoria, orientacao: orientacaoDaRecusa(achado.rotulo) } : null,
    avisoNomeProvavel: avisoNomeProvavel(texto.normalize('NFC'), new Set(opcoes.palavrasIgnoradas ?? []), opcoes.dobrar),
  };
}
