import { describe, expect, it } from 'vitest';
import { ErroDeNome } from '../src/shared/anexos/erros.js';
import { NOME_MAX_CARACTERES, normalizarNomeDeExibicao } from '../src/shared/anexos/nome.js';

const c = (...codigos: number[]) => String.fromCharCode(...codigos); // caracteres especiais sem literais invisíveis no código

describe('nome de exibição: nomes bons', () => {
  it.each([
    ['atividade.pdf', 'atividade.pdf'],
    ['Plano de aula — frações 5º ano.pdf', 'Plano de aula — frações 5º ano.pdf'],
    ['  espaços   nas   pontas  .txt', 'espaços nas pontas .txt'],
    ['日本語のファイル.png', '日本語のファイル.png'],
    ['Aula 1: introdução.txt', 'Aula 1: introdução.txt'],
    ['sem extensão', 'sem extensão'],
    ['a', 'a'],
    ['.oculto', '.oculto'],
    ['relatório (final) [v2].pdf', 'relatório (final) [v2].pdf'],
  ])('%s', (entrada, esperado) => {
    expect(normalizarNomeDeExibicao(entrada)).toBe(esperado);
  });
  it('normaliza para NFC', () => {
    expect(normalizarNomeDeExibicao('a' + c(0x0303) + '.txt')).toBe(c(0x00e3) + '.txt');
    expect(normalizarNomeDeExibicao('cafe' + c(0x0301))).toBe('caf' + c(0x00e9));
  });
  it('1 e 180 caracteres passam; 181 e vazio não', () => {
    expect(normalizarNomeDeExibicao('a'.repeat(NOME_MAX_CARACTERES))).toHaveLength(180);
    expect(() => normalizarNomeDeExibicao('a'.repeat(NOME_MAX_CARACTERES + 1))).toThrow(ErroDeNome);
    expect(() => normalizarNomeDeExibicao('')).toThrow(ErroDeNome);
    expect(() => normalizarNomeDeExibicao('    ')).toThrow(ErroDeNome);
  });
  it('conta caracteres, não unidades UTF-16 (emoji vale um)', () => {
    expect(normalizarNomeDeExibicao('😀'.repeat(180))).toBe('😀'.repeat(180));
    expect(() => normalizarNomeDeExibicao('😀'.repeat(181))).toThrow(ErroDeNome);
  });
});

describe('nome de exibição: nomes ruins (422)', () => {
  const ruins: [string, string][] = [
    ['barra', 'a/b.txt'],
    ['barra invertida', 'a\\b.txt'],
    ['travessia', '../segredo.txt'],
    ['travessia no Windows', '..\\..\\x.txt'],
    ['caminho absoluto', '/etc/passwd'],
    ['unidade do Windows com barra', 'C:\\Windows\\x.txt'],
    ['só ponto', '.'],
    ['só pontos', '...'],
    ['ponto duplo', '..'],
    ['termina em ponto', 'arquivo.'],
    ['dispositivo CON', 'CON'],
    ['dispositivo con com extensão', 'con.txt'],
    ['dispositivo NUL', 'nul'],
    ['dispositivo COM1', 'COM1.pdf'],
    ['dispositivo LPT9', 'lpt9'],
    ['NUL', 'a' + c(0) + 'b.txt'],
    ['controle BEL', 'a' + c(7) + '.txt'],
    ['quebra de linha', 'a\nb.txt'],
    ['tabulação', 'a\tb.txt'],
    ['ESC', 'a' + c(0x1b) + '.txt'],
    ['DEL', 'a' + c(0x7f) + '.txt'],
    ['controle C1', 'a' + c(0x85) + '.txt'],
    ['separador de linha U+2028', 'a' + c(0x2028) + '.txt'],
    ['inversão bidirecional RLO (extensão disfarçada)', 'relatorio' + c(0x202e) + 'fdp.exe'],
    ['isolamento bidirecional', 'a' + c(0x2066) + 'b.txt'],
    ['marca de direção', 'a' + c(0x200f) + 'b.txt'],
    ['espaço de largura zero', 'a' + c(0x200b) + 'b.txt'],
    ['BOM no meio', 'a' + c(0xfeff) + 'b.txt'],
    ['marca de letra árabe', 'a' + c(0x061c) + 'b.txt'],
  ];
  it.each(ruins)('%s', (_n, nome) => {
    expect(() => normalizarNomeDeExibicao(nome)).toThrow(ErroDeNome);
  });
  it('tipos que não são texto', () => {
    for (const v of [undefined, null, 42, {}, [], ['a'], true]) expect(() => normalizarNomeDeExibicao(v)).toThrow(ErroDeNome);
  });
  it('o erro é 422 com código público e mensagem sem o nome enviado', () => {
    try {
      normalizarNomeDeExibicao('../x');
      expect.unreachable();
    } catch (e) {
      expect(e).toMatchObject({ status: 422, code: 'NOME_ARQUIVO_INVALIDO' });
      expect((e as Error).message).not.toContain('..');
    }
  });
  it('um nome malicioso não é "consertado": controles e inversões são recusados antes da limpeza', () => {
    expect(() => normalizarNomeDeExibicao(' ' + c(0x202e) + ' x.txt ')).toThrow(ErroDeNome);
  });
});
