import { avisoNomeProvavel } from '../filtro-dados-pessoais.js';
import { bloqueioDeContexto, derivarTermosExternos, dobrarSemAcento, PALAVRAS_PERMITIDAS_SEM_ACENTO } from './termos-permitidos.js';

// Prévia da busca externa (fase 5, fatia 2): o que SERIA enviado à fonte para este texto, sem nenhuma chamada de rede. Função pura, usada
// em dois lugares: na resposta da busca interna do PROFESSOR (para a tela mostrar os termos antes do clique) e na própria busca externa
// (que recalcula tudo no servidor: o cliente nunca informa os termos).
//
// Bloqueios (a consulta interna segue normalmente; só a saída para a fonte externa é impedida):
//  - contexto_pessoal: referência a aluno/filho/turma/escola/idade/matrícula etc. (termos-permitidos.ts: bloqueioDeContexto);
//  - nome_provavel: palavra com inicial maiúscula fora do início da frase e fora da lista de palavras permitidas (pode ser nome de pessoa,
//    de escola ou de lugar). "Brasil", "Pitágoras" e "Idade Média" passam porque a lista os conhece;
//  - termos_insuficientes: nenhuma palavra da consulta está na lista de palavras permitidas.
export type BloqueioDaFonteExterna = 'contexto_pessoal' | 'nome_provavel' | 'termos_insuficientes';

export interface PreviaDaFonteExterna {
  fonte: 'OpenAlex';
  disponivel: boolean;
  termos: string[]; // vazio quando há bloqueio: nada será enviado
  naoEnviados: number; // só a contagem das palavras descartadas, nunca o texto delas
  bloqueio: BloqueioDaFonteExterna | null;
}

export function preverFonteExterna(busca: string): PreviaDaFonteExterna {
  const { termos, naoEnviados } = derivarTermosExternos(busca);
  const bloqueio: BloqueioDaFonteExterna | null = bloqueioDeContexto(busca)
    ? 'contexto_pessoal'
    : avisoNomeProvavel(busca.normalize('NFC'), PALAVRAS_PERMITIDAS_SEM_ACENTO, dobrarSemAcento)
      ? 'nome_provavel'
      : termos.length === 0
        ? 'termos_insuficientes'
        : null;
  return { fonte: 'OpenAlex', disponivel: bloqueio === null, termos: bloqueio === null ? termos : [], naoEnviados, bloqueio };
}
