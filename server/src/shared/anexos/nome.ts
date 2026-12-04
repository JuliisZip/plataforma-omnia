import { ErroDeNome } from './erros.js';

// Nome de exibição: usado só para mostrar o arquivo na interface e em Content-Disposition. Nunca entra no caminho físico
// (a chave física é o UUID do objeto).
export const NOME_MAX_CARACTERES = 180;

const CONTROLES = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/u;
// Redirecionamento bidirecional e marcas invisíveis que permitem disfarçar a extensão (ex.: "fdp.exe" exibido como "exe.pdf").
const BIDI_E_INVISIVEIS = /[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;
const SEPARADORES = /[/\\]/u;
const RESERVADOS_DO_WINDOWS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

// Valida e normaliza (NFC, espaços das pontas removidos, espaços internos repetidos reduzidos a um). Lança ErroDeNome (422).
export function normalizarNomeDeExibicao(entrada: unknown): string {
  if (typeof entrada !== 'string') throw new ErroDeNome();
  // O teste de controles e de redirecionamento roda antes de qualquer limpeza, para não "consertar" um nome malicioso.
  if (CONTROLES.test(entrada) || BIDI_E_INVISIVEIS.test(entrada)) throw new ErroDeNome('O nome do arquivo contém caracteres não permitidos.');
  const nome = entrada.normalize('NFC').trim().replace(/\s{2,}/gu, ' ');
  const tamanho = [...nome].length;
  if (tamanho < 1) throw new ErroDeNome('O nome do arquivo não pode ser vazio.');
  if (tamanho > NOME_MAX_CARACTERES) throw new ErroDeNome('O nome do arquivo é longo demais.');
  if (SEPARADORES.test(nome)) throw new ErroDeNome('O nome do arquivo não pode conter barras.');
  // Ambíguos: só pontos ("." e ".."), terminado em ponto (o Windows o descarta) e nomes de dispositivo do Windows.
  if (/^\.+$/u.test(nome) || nome.endsWith('.')) throw new ErroDeNome('O nome do arquivo é ambíguo.');
  if (RESERVADOS_DO_WINDOWS.test(nome.split('.')[0]!.trim())) throw new ErroDeNome('O nome do arquivo é ambíguo.');
  return nome;
}
