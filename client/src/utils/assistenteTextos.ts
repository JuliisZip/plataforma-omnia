// Textos e regras de apresentação do assistente de pesquisa. Funções PURAS, sem React e sem acesso à rede: ficam fora dos componentes para
// poderem ser testadas sozinhas. Os textos são provisórios (revisão de linguagem pendente). Nada aqui declara conformidade com a LGPD.

export const AVISO_FIXO =
  'Não digite dados pessoais: nomes de pessoas, e-mails, telefones, documentos ou endereços. Descreva só o tema da atividade.';
export const INSTRUCOES = 'Digite o tema, a disciplina e a série. Não digite nomes de pessoas nem dados pessoais.';
export const TEXTO_INDISPONIVEL = 'O assistente de pesquisa ainda não está disponível.';
export const TEXTO_ERRO = 'Não foi possível pesquisar agora. Tente de novo.';
export const TEXTO_REFORMULAR = 'Informe um tema educacional mais específico.';
export const TEXTO_CAMPO_VAZIO = 'Digite o tema da atividade antes de pesquisar.';
export const AVISO_NOME_PROVAVEL = 'Sua busca pode conter um nome; não é necessário.';
export const AVISO_REFERENCIA_EXTERNA = 'Sem aprovação pela curadoria do Omnia.';

// Faz parte do nome acessível do link externo (visível também na tela): o link abre em outra aba.
export const TEXTO_NOVA_ABA = 'abre em nova aba';

const plural = (n: number, singular: string, pluralForma: string) => `${n} ${n === 1 ? singular : pluralForma}`;

// A API devolve no máximo 20 fichas por grupo e não informa o total. Uma página "cheia" (20 ou mais em algum grupo) ou depois da primeira pode ter
// mais resultados: nesses casos o anúncio diz que a contagem é "nesta página" e a tela mostra os botões de página.
export const TAMANHO_DA_PAGINA = 20;
export const temOutrasPaginas = (internos: number, externos: number, pagina: number): boolean =>
  pagina > 1 || internos >= TAMANHO_DA_PAGINA || externos >= TAMANHO_DA_PAGINA;

// "3 materiais validados, 1 referência externa." (anúncio da região viva). Sem nada: "Nenhum material encontrado."
// Com mais páginas possíveis: "20 materiais validados nesta página." / "Nenhum material encontrado nesta página."
export function anuncioDeResultados(internos: number, externos: number, pagina = 1): string {
  const nestaPagina = temOutrasPaginas(internos, externos, pagina) ? ' nesta página' : '';
  if (internos === 0 && externos === 0) return `Nenhum material encontrado${nestaPagina}.`;
  const partes: string[] = [];
  if (internos > 0) partes.push(plural(internos, 'material validado', 'materiais validados'));
  if (externos > 0) partes.push(plural(externos, 'referência externa', 'referências externas'));
  return partes.join(', ') + nestaPagina + '.';
}

// Espera em linguagem comum, sem contagem regressiva: até 90 s em segundos, até 90 min em minutos, depois em horas.
export function tempoDeEspera(segundos: number): string {
  const s = Math.max(1, Math.ceil(segundos));
  if (s <= 90) return plural(s, 'segundo', 'segundos');
  if (s <= 90 * 60) return plural(Math.ceil(s / 60), 'minuto', 'minutos');
  return plural(Math.ceil(s / 3600), 'hora', 'horas');
}

export function mensagemDeLimite(janela: 'minuto' | 'dia', retryAfter: number): string {
  return `Você chegou ao limite de buscas por ${janela === 'dia' ? 'dia' : 'minuto'}. Tente de novo em ${tempoDeEspera(retryAfter)}.`;
}

export function rotuloDoFiltro(tipo: 'disciplina' | 'nivel', valor: string): string {
  return `Remover filtro de ${tipo === 'disciplina' ? 'disciplina' : 'nível'}: ${valor}`;
}

export function avisoDeFiltroRelaxado(): string {
  return 'Nenhum material atendeu ao filtro que o assistente deduziu da sua busca; os resultados abaixo foram buscados sem ele.';
}

export function descricaoDeFiltroNaoAplicado(tipo: 'disciplina' | 'nivel', valor: string): string {
  return `Filtro de ${tipo === 'disciplina' ? 'disciplina' : 'nível'} deduzido e não aplicado: ${valor}`;
}

export function textoDeNaoEncontrados(termos: readonly string[]): string {
  return `Estas palavras não apareceram em nenhum material: ${termos.join(', ')}. Tente reformular a busca.`;
}

export function textoDeSinonimos(acrescentados: number): string | null {
  return acrescentados > 0 ? `Sinônimos acrescentados à busca: ${acrescentados}.` : null;
}

export function textoDeBuscasRestantes(minuto: number, dia: number): string {
  return `Buscas restantes: ${minuto} neste minuto, ${dia} hoje.`;
}

// O que o servidor devolveu em Retry-After ou em retryAfter vira um inteiro de 1 a 86400 (valor ilegível: 60).
export function segundosDeEspera(valor: unknown): number {
  const n = typeof valor === 'string' ? Number(valor) : typeof valor === 'number' ? valor : Number.NaN;
  return Number.isFinite(n) && n >= 1 ? Math.min(86400, Math.ceil(n)) : 60;
}
