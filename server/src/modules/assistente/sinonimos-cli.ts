import {
  arquivarVersao, carregarVersao, copiarVersao, ErroSinonimos, listarVersoes, publicarVersao, validarArquivoSinonimos,
  type ArquivoValidado, type AvisoDoArquivo,
} from './sinonimos.js';

// Comandos do script de operador `npm run assistente:sinonimos -- <comando>` (plano seção 6). A casca (scripts/assistente-sinonimos.ts)
// só liga a leitura de arquivo e a saída; toda a lógica fica aqui para ser testada.
//
// A saída traz apenas números, estados, datas e os termos do arquivo do operador quando há problema a corrigir. NUNCA traz texto de
// consulta de usuário, URL do banco nem credenciais; uma falha inesperada mostra só o nome do tipo de erro.

export const USO = [
  'Uso: npm run assistente:sinonimos -- <comando>',
  '  validar <arquivo.json>                              valida o arquivo e imprime contagens (não grava)',
  '  carregar <arquivo.json> --criada-por <e-mail admin> cria uma versão em rascunho com o próximo número',
  '  listar                                              lista versões, estados, datas e contagens',
  '  publicar <número>                                   arquiva a publicada atual (se houver) e publica a indicada, na mesma transação',
  '  arquivar <número>                                   arquiva a versão publicada sem substituir',
  '  copiar <número> --criada-por <e-mail admin>         cria um rascunho novo com o conteúdo de uma versão',
];

export interface ResultadoDoComando {
  codigo: 0 | 1 | 2; // 0 ok; 1 recusado por regra (arquivo ou estado); 2 uso incorreto ou falha inesperada
  linhas: string[];
}

const TAMANHO_MAXIMO_DO_ARQUIVO = 5 * 1024 * 1024;
const data = (d: Date | null): string => (d ? d.toISOString() : '-');
// Avisos NÃO bloqueantes (o código de saída não muda): termos com o mesmo radical, que o reconhecimento da busca trata como o mesmo termo.
const linhasDeAviso = (avisos: AvisoDoArquivo[]): string[] => avisos.map((a) => `Aviso (não bloqueia): ${a.mensagem}.`);
const uso = (primeira: string): ResultadoDoComando => ({ codigo: 2, linhas: [primeira, ...USO] });

function numeroDaVersao(valor: string | undefined): number | null {
  return valor !== undefined && /^[1-9]\d{0,8}$/.test(valor) ? Number(valor) : null;
}

function opcaoCriadaPor(args: string[]): { email: string | null; restantes: string[] } {
  const i = args.indexOf('--criada-por');
  if (i < 0) return { email: null, restantes: args };
  const email = args[i + 1];
  return { email: email && !email.startsWith('--') ? email : null, restantes: args.filter((_, j) => j !== i && j !== i + 1) };
}

async function lerArquivoValidado(caminho: string, lerArquivo: (caminho: string) => Promise<string>): Promise<{ arquivo: ArquivoValidado; avisos: AvisoDoArquivo[] } | { resultado: ResultadoDoComando }> {
  let texto: string;
  try {
    texto = await lerArquivo(caminho);
  } catch {
    return { resultado: { codigo: 1, linhas: ['Não foi possível ler o arquivo informado.'] } };
  }
  if (texto.length > TAMANHO_MAXIMO_DO_ARQUIVO) return { resultado: { codigo: 1, linhas: ['O arquivo é grande demais (máximo de 5 MB).'] } };
  let json: unknown;
  try {
    json = JSON.parse((texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto));
  } catch {
    return { resultado: { codigo: 1, linhas: ['O arquivo não é um JSON válido.'] } };
  }
  const r = await validarArquivoSinonimos(json);
  if (r.ok) return { arquivo: r.arquivo, avisos: r.avisos };
  const mostrados = r.problemas.slice(0, 50).map((p) => (p.grupo === null ? `- ${p.mensagem}` : `- grupo ${p.grupo}: ${p.mensagem}`));
  const resto = r.problemas.length - mostrados.length;
  return { resultado: { codigo: 1, linhas: [`Arquivo inválido (${r.problemas.length} problema(s)):`, ...mostrados, ...(resto > 0 ? [`... e mais ${resto}.`] : [])] } };
}

export async function executarComandoSinonimos(args: string[], lerArquivo: (caminho: string) => Promise<string>): Promise<ResultadoDoComando> {
  const [comando, ...resto] = args;
  try {
    switch (comando) {
      case 'validar': {
        if (resto.length !== 1) return uso('validar precisa de exatamente um arquivo.');
        const l = await lerArquivoValidado(resto[0]!, lerArquivo);
        if ('resultado' in l) return l.resultado;
        return { codigo: 0, linhas: [`Arquivo válido: ${l.arquivo.grupos.length} grupo(s), ${l.arquivo.totalTermos} termo(s). Nada foi gravado.`, ...linhasDeAviso(l.avisos)] };
      }
      case 'carregar': {
        const { email, restantes } = opcaoCriadaPor(resto);
        if (restantes.length !== 1 || !email) return uso('carregar precisa de um arquivo e de --criada-por <e-mail de um administrador>.');
        const l = await lerArquivoValidado(restantes[0]!, lerArquivo);
        if ('resultado' in l) return l.resultado;
        const r = await carregarVersao(l.arquivo, email);
        return { codigo: 0, linhas: [`Versão ${r.numero} criada em rascunho: ${r.grupos} grupo(s), ${r.termos} termo(s).`, ...linhasDeAviso(l.avisos)] };
      }
      case 'listar': {
        if (resto.length) return uso('listar não recebe argumentos.');
        const v = await listarVersoes();
        if (!v.length) return { codigo: 0, linhas: ['Nenhuma versão de sinônimos.'] };
        return {
          codigo: 0,
          linhas: [
            'numero | estado | criada_em | publicada_em | arquivada_em | grupos | termos',
            ...v.map((x) => `${x.numero} | ${x.estado} | ${data(x.criadaEm)} | ${data(x.publicadaEm)} | ${data(x.arquivadaEm)} | ${x.grupos} | ${x.termos}`),
          ],
        };
      }
      case 'publicar': {
        const n = numeroDaVersao(resto[0]);
        if (resto.length !== 1 || n === null) return uso('publicar precisa de um número de versão inteiro positivo.');
        const r = await publicarVersao(n);
        return {
          codigo: 0,
          linhas: [r.primeiraPublicacao ? `Versão ${r.publicada} publicada (primeira publicação: nenhuma versão anterior).` : `Versão ${r.publicada} publicada; a versão ${r.arquivadaAnterior ?? '?'} foi arquivada.`],
        };
      }
      case 'arquivar': {
        const n = numeroDaVersao(resto[0]);
        if (resto.length !== 1 || n === null) return uso('arquivar precisa de um número de versão inteiro positivo.');
        const r = await arquivarVersao(n);
        return { codigo: 0, linhas: [`Versão ${r.arquivada} arquivada. A busca segue sem sinônimos até uma nova publicação.`] };
      }
      case 'copiar': {
        const { email, restantes } = opcaoCriadaPor(resto);
        const n = numeroDaVersao(restantes[0]);
        if (restantes.length !== 1 || n === null || !email) return uso('copiar precisa de um número de versão e de --criada-por <e-mail de um administrador>.');
        const r = await copiarVersao(n, email);
        return { codigo: 0, linhas: [`Versão ${r.numero} criada em rascunho a partir da versão ${r.deNumero}: ${r.grupos} grupo(s), ${r.termos} termo(s).`] };
      }
      default:
        return uso(comando ? `Comando desconhecido: ${comando.slice(0, 40)}.` : 'Informe um comando.');
    }
  } catch (e) {
    if (e instanceof ErroSinonimos) return { codigo: 1, linhas: [e.message] };
    // Erro de banco ou de configuração: só o nome do tipo, sem mensagem (a mensagem pode trazer host, usuário ou parte da URL).
    const nome = e instanceof Error ? e.name : 'desconhecido';
    return { codigo: 2, linhas: [`Falha inesperada (${nome}). Nada foi impresso além deste aviso; confira a conexão com o banco e o estado das versões com "listar".`] };
  }
}
