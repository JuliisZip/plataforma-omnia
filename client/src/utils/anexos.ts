import { FORMATOS_ACEITOS, LIMITES_DE_ANEXO, type CodigoDeErroDeAnexo, type FormatoDeAnexo } from '../types/anexo.types';

// Tamanho em MB/KB decimais, como na decisão de 04/12/2026: 10.000.000 bytes = "10 MB".
export function formatarTamanho(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  const unidade = bytes < 1_000_000 ? 1000 : 1_000_000;
  const valor = bytes / unidade;
  const texto = (Math.round(valor * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return `${texto} ${unidade === 1000 ? 'KB' : 'MB'}`;
}

export function rotuloDoFormato(mime: string): string {
  return FORMATOS_ACEITOS[mime as FormatoDeAnexo]?.rotulo ?? 'Arquivo';
}

export const ehImagem = (mime: string) => mime === 'image/png' || mime === 'image/jpeg';

// Formato do arquivo pelo tipo informado pelo navegador ou, na falta dele, pela extensão. O servidor confere o conteúdo.
export function formatoDoArquivo(arquivo: { name: string; type: string }): FormatoDeAnexo | undefined {
  const tipo = arquivo.type === 'image/jpg' ? 'image/jpeg' : arquivo.type;
  if (tipo in FORMATOS_ACEITOS) return tipo as FormatoDeAnexo;
  const nome = arquivo.name.toLowerCase();
  for (const [mime, f] of Object.entries(FORMATOS_ACEITOS)) if (f.extensoes.some((e) => nome.endsWith(e))) return mime as FormatoDeAnexo;
  return undefined;
}

export const ACEITE_DO_INPUT = ['.pdf', '.png', '.jpg', '.jpeg', '.txt', 'application/pdf', 'image/png', 'image/jpeg', 'text/plain'].join(',');
export const RESUMO_DE_LIMITES = `PDF, PNG, JPEG ou TXT, até ${formatarTamanho(LIMITES_DE_ANEXO.bytesMaxPorArquivo)} cada, no máximo ${LIMITES_DE_ANEXO.itensMaxPorVersao} por versão.`;

// Mensagens para o professor: sem termos técnicos, dizendo o que fazer.
export const MENSAGENS_DE_ERRO: Record<CodigoDeErroDeAnexo, string> = {
  VERSAO_DESATUALIZADA: 'A atividade mudou em outra janela e o envio não pôde ser refeito. Tente repetir.',
  OPERACAO_REUTILIZADA: 'Este envio já foi usado para outro arquivo. Remova esta linha e selecione o arquivo novamente.',
  ANEXO_INDISPONIVEL: 'Este material está indisponível.',
  ANEXO_PENDENTE: 'Há arquivos ainda em verificação ou bloqueados. Aguarde a liberação, corrija ou remova o item.',
  ANEXO_DUPLICADO: 'Este arquivo já está anexado nesta versão.',
  LIMITE_ANEXOS: `Esta versão já tem ${LIMITES_DE_ANEXO.itensMaxPorVersao} arquivos. Remova um para enviar outro.`,
  COTA_EXCEDIDA: 'O espaço de armazenamento da escola foi atingido. Fale com a coordenação.',
  ARQUIVO_MUITO_GRANDE: `O arquivo passa de ${formatarTamanho(LIMITES_DE_ANEXO.bytesMaxPorArquivo)}. Reduza o arquivo e selecione de novo.`,
  IMAGEM_MUITO_GRANDE: 'A imagem tem dimensões acima do permitido. Reduza a imagem e selecione de novo.',
  FORMATO_INVALIDO: 'Formato não aceito. Use PDF, PNG, JPEG ou TXT.',
  NOME_ARQUIVO_INVALIDO: 'O nome do arquivo não é aceito. Renomeie o arquivo e envie de novo.',
  TEXTO_ALTERNATIVO_OBRIGATORIO: 'Descreva cada imagem (texto alternativo) antes de enviar à curadoria.',
  CONFLITO_TEMPORARIO: 'O serviço está ocupado. Tente repetir em instantes.',
  TRANSFERENCIAS_SIMULTANEAS: 'Há envios demais em andamento. Aguarde um terminar e repita este envio.',
  REDE: 'Não foi possível falar com o servidor. Verifique a conexão e tente repetir.',
  CANCELADO: 'Envio cancelado.',
  DESCONHECIDO: 'Não foi possível concluir. Tente repetir.',
};

// Erros em que repetir com a MESMA chave de operação pode resolver.
export const PODE_REPETIR: ReadonlySet<CodigoDeErroDeAnexo> = new Set(['CONFLITO_TEMPORARIO', 'TRANSFERENCIAS_SIMULTANEAS', 'REDE', 'DESCONHECIDO', 'VERSAO_DESATUALIZADA']);
