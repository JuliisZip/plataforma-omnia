import { expect, test } from '@playwright/test';
import {
  anuncioDeResultados, mensagemDeLimite, rotuloDoTipoDeObra, rotuloDoFiltro, segundosDeEspera, tempoDeEspera, textoDeBuscasRestantes, textoDeNaoEncontrados, textoDeSinonimos,
  AVISO_FIXO, AVISO_NOME_PROVAVEL, TAMANHO_DA_PAGINA, temOutrasPaginas, TEXTO_INDISPONIVEL,
} from '../src/utils/assistenteTextos';

// Testes unitários dos textos e regras de apresentação do assistente. Rodam só em Node (sem navegador): o cliente não tem outro executor de
// testes unitários, e estas funções são puras.
test('anúncio da região viva: contagem por grupo, singular e plural', () => {
  expect(anuncioDeResultados(3, 1)).toBe('3 materiais validados, 1 referência externa.');
  expect(anuncioDeResultados(1, 0)).toBe('1 material validado.');
  expect(anuncioDeResultados(0, 2)).toBe('2 referências externas.');
  expect(anuncioDeResultados(0, 0)).toBe('Nenhum material encontrado.');
});

test('anúncio da região viva: "nesta página" quando a página está cheia (20 ou mais em algum grupo) ou é maior que 1', () => {
  // página 1 não cheia: sem o aviso (a contagem é o total)
  expect(anuncioDeResultados(19, 0, 1)).toBe('19 materiais validados.');
  expect(anuncioDeResultados(0, 19, 1)).toBe('19 referências externas.');
  // página 1 cheia: pode haver mais
  expect(anuncioDeResultados(20, 0, 1)).toBe('20 materiais validados nesta página.');
  expect(anuncioDeResultados(0, 20, 1)).toBe('20 referências externas nesta página.');
  expect(anuncioDeResultados(20, 1, 1)).toBe('20 materiais validados, 1 referência externa nesta página.');
  // depois da página 1, mesmo com poucos resultados
  expect(anuncioDeResultados(1, 0, 2)).toBe('1 material validado nesta página.');
  expect(anuncioDeResultados(0, 1, 3)).toBe('1 referência externa nesta página.');
  expect(anuncioDeResultados(0, 0, 2)).toBe('Nenhum material encontrado nesta página.');
  // sem o argumento da página, vale a página 1
  expect(anuncioDeResultados(2, 0)).toBe('2 materiais validados.');
  // a regra é a mesma que mostra os botões de página
  expect(temOutrasPaginas(19, 19, 1)).toBe(false);
  expect(temOutrasPaginas(20, 0, 1)).toBe(true);
  expect(temOutrasPaginas(0, 20, 1)).toBe(true);
  expect(temOutrasPaginas(1, 0, 2)).toBe(true);
  expect(TAMANHO_DA_PAGINA).toBe(20);
});

test('mensagem de limite: minuto ou dia, com a espera em linguagem comum e sem contagem regressiva', () => {
  expect(mensagemDeLimite('minuto', 41)).toBe('Você chegou ao limite de buscas por minuto. Tente de novo em 41 segundos.');
  expect(mensagemDeLimite('dia', 30211)).toBe('Você chegou ao limite de buscas por dia. Tente de novo em 9 horas.');
  expect(mensagemDeLimite('minuto', 1)).toContain('1 segundo.');
  expect(tempoDeEspera(90)).toBe('90 segundos');
  expect(tempoDeEspera(91)).toBe('2 minutos');
  expect(tempoDeEspera(0)).toBe('1 segundo');
  expect(tempoDeEspera(3600 * 5 + 1)).toBe('6 horas');
});

test('Retry-After ilegível vira 60; valores válidos são arredondados para cima e limitados a um dia', () => {
  expect(segundosDeEspera('41')).toBe(41);
  expect(segundosDeEspera(2.2)).toBe(3);
  expect(segundosDeEspera(999999)).toBe(86400);
  for (const ruim of [undefined, null, 'abc', -3, 0, Number.NaN, {}]) expect(segundosDeEspera(ruim)).toBe(60);
});

test('rótulos dos filtros removíveis têm o nome acessível completo', () => {
  expect(rotuloDoFiltro('disciplina', 'Matemática')).toBe('Remover filtro de disciplina: Matemática');
  expect(rotuloDoFiltro('nivel', '6º ano')).toBe('Remover filtro de nível: 6º ano');
});

test('termos não encontrados, sinônimos (só a contagem) e buscas restantes', () => {
  expect(textoDeNaoEncontrados(['zzqq', 'xyz'])).toBe('Estas palavras não apareceram em nenhum material: zzqq, xyz. Tente reformular a busca.');
  expect(textoDeSinonimos(0)).toBeNull();
  expect(textoDeSinonimos(2)).toBe('Sinônimos acrescentados à busca: 2.');
  expect(textoDeSinonimos(2)).not.toMatch(/[a-z]+ e [a-z]+/); // só o número, nunca os termos
  expect(textoDeBuscasRestantes(17, 281)).toBe('Buscas restantes: 17 neste minuto, 281 hoje.');
});

test('textos fixos: aviso antes do campo, aviso neutro de nome e nenhuma declaração de conformidade com a LGPD', () => {
  expect(AVISO_FIXO).toMatch(/^Não digite dados pessoais/);
  expect(AVISO_NOME_PROVAVEL).toBe('Sua busca pode conter um nome; não é necessário.');
  expect(TEXTO_INDISPONIVEL).toBe('O assistente de pesquisa ainda não está disponível.');
  const todos = [AVISO_FIXO, AVISO_NOME_PROVAVEL, TEXTO_INDISPONIVEL, mensagemDeLimite('dia', 10), textoDeNaoEncontrados(['a'])].join(' ');
  expect(todos).not.toMatch(/LGPD|conforme|em conformidade|anonimiz/i);
});

test('rótulo do tipo de obra: trabalho em evento (etapa 553) e tipo desconhecido', () => {
  expect(rotuloDoTipoDeObra('conference-paper')).toBe('Trabalho em evento');
  expect(rotuloDoTipoDeObra('book-chapter')).toBe('Capítulo de livro');
  expect(rotuloDoTipoDeObra('other')).toBe('Outro tipo');
});
