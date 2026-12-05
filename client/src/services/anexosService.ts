import axios from 'axios';
import api from './api';
import { ErroDeAnexo, type AnexoDaVersao, type CodigoDeErroDeAnexo } from '../types/anexo.types';
import { MENSAGENS_DE_ERRO } from '../utils/anexos';

// Cliente tipado dos endpoints da proposta (docs/proposta-gerenciamento-anexos-fase4.md, "Jornada e contratos propostos").
// Ainda NÃO está ligado ao backend real: as rotas não existem; os testes de interface usam uma implementação falsa
// (page.route do Playwright). Nenhuma biblioteca nova.
//
//   GET    /api/versoes/:v/anexos                       lista (autor ou psicólogo designado)
//   POST   /api/versoes/:v/anexos                       multipart: operacao (UUID) e arquivo; um arquivo por envio
//   PATCH  /api/versoes/:v/anexos/:id                   texto alternativo
//   DELETE /api/versoes/:v/anexos/:id                   remoção
//   GET    /api/versoes/:v/anexos/:id/conteudo          bytes (autor ou revisor)
//   GET    /api/minhas-aplicacoes/:ap/anexos            lista do aluno (versão exata da distribuição)
//   GET    /api/minhas-aplicacoes/:ap/anexos/:id/conteudo

// Tempo máximo de um envio (o cliente padrão tem 10 s, curto demais para arquivos de até 10 MB).
const TEMPO_MAXIMO_DE_ENVIO_MS = 10 * 60 * 1000;

const CODIGOS_DO_SERVIDOR = new Set<string>([
  'VERSAO_DESATUALIZADA', 'OPERACAO_REUTILIZADA', 'ANEXO_INDISPONIVEL', 'ANEXO_PENDENTE', 'ANEXO_DUPLICADO', 'LIMITE_ANEXOS',
  'COTA_EXCEDIDA', 'ARQUIVO_MUITO_GRANDE', 'IMAGEM_MUITO_GRANDE', 'FORMATO_INVALIDO', 'NOME_ARQUIVO_INVALIDO',
  'TEXTO_ALTERNATIVO_OBRIGATORIO', 'CONFLITO_TEMPORARIO', 'TRANSFERENCIAS_SIMULTANEAS',
]);

// Resposta de erro do servidor: { success: false, code, message, versaoAtual? } (shared/errors.ts). Um corpo de resposta que é
// Blob (rotas de conteúdo) é lido como texto antes de interpretar.
async function corpoDoErro(dado: unknown): Promise<Record<string, unknown>> {
  try {
    if (dado instanceof Blob) return JSON.parse(await dado.text()) as Record<string, unknown>;
    if (dado && typeof dado === 'object') return dado as Record<string, unknown>;
  } catch {
    /* corpo ilegível */
  }
  return {};
}

export async function paraErroDeAnexo(erro: unknown): Promise<ErroDeAnexo> {
  if (erro instanceof ErroDeAnexo) return erro;
  if (axios.isCancel(erro) || (axios.isAxiosError(erro) && erro.code === 'ERR_CANCELED')) return new ErroDeAnexo('CANCELADO', 0, MENSAGENS_DE_ERRO.CANCELADO);
  if (!axios.isAxiosError(erro) || !erro.response) return new ErroDeAnexo('REDE', 0, MENSAGENS_DE_ERRO.REDE);
  const status = erro.response.status;
  const corpo = await corpoDoErro(erro.response.data);
  const codigoServidor = typeof corpo.code === 'string' ? corpo.code : '';
  let codigo: CodigoDeErroDeAnexo = 'DESCONHECIDO';
  if (CODIGOS_DO_SERVIDOR.has(codigoServidor)) codigo = codigoServidor as CodigoDeErroDeAnexo;
  else if (status === 413) codigo = 'ARQUIVO_MUITO_GRANDE';
  else if (status === 415) codigo = 'FORMATO_INVALIDO';
  else if (status === 503) codigo = 'CONFLITO_TEMPORARIO';
  const versaoAtual = typeof corpo.versaoAtual === 'string' ? corpo.versaoAtual : undefined;
  const retry = Number(erro.response.headers?.['retry-after']);
  return new ErroDeAnexo(codigo, status, MENSAGENS_DE_ERRO[codigo], versaoAtual, Number.isFinite(retry) && retry > 0 ? retry : undefined);
}

async function chamar<T>(pedido: () => Promise<{ data: { data: T } }>): Promise<T> {
  try {
    return (await pedido()).data.data;
  } catch (e) {
    throw await paraErroDeAnexo(e);
  }
}

export interface PedidoDeEnvio {
  arquivo: File;
  // Chave de operação (UUID) da tentativa lógica: a repetição usa a MESMA chave.
  operacao: string;
  // Bytes já enviados (evento de progresso do navegador).
  aoProgresso: (enviados: number) => void;
  sinal: AbortSignal;
}

// Contrato usado pelo editor; a implementação padrão fala HTTP e os testes podem trocá-la por outra.
export interface ServicoDeAnexos {
  listar(versaoId: string): Promise<AnexoDaVersao[]>;
  enviar(versaoId: string, pedido: PedidoDeEnvio): Promise<AnexoDaVersao>;
  atualizarAlternativo(versaoId: string, anexoId: string, alternativo: string): Promise<AnexoDaVersao>;
  remover(versaoId: string, anexoId: string): Promise<void>;
  conteudo(versaoId: string, anexoId: string): Promise<Blob>;
}

export interface ServicoDeLeitura {
  listar(): Promise<AnexoDaVersao[]>;
  conteudo(anexoId: string): Promise<Blob>;
}

async function baixar(url: string): Promise<Blob> {
  try {
    return (await api.get<Blob>(url, { responseType: 'blob' })).data;
  } catch (e) {
    throw await paraErroDeAnexo(e);
  }
}

export const anexosApi: ServicoDeAnexos = {
  listar: (versaoId) => chamar(() => api.get(`/versoes/${versaoId}/anexos`)),

  enviar: (versaoId, { arquivo, operacao, aoProgresso, sinal }) => {
    const corpo = new FormData();
    corpo.append('operacao', operacao); // campos de texto antes do arquivo: o servidor pode decidir antes de receber os bytes
    corpo.append('arquivo', arquivo, arquivo.name);
    return chamar(() =>
      api.post(`/versoes/${versaoId}/anexos`, corpo, {
        signal: sinal,
        timeout: TEMPO_MAXIMO_DE_ENVIO_MS,
        onUploadProgress: (e) => aoProgresso(Math.min(e.loaded, arquivo.size)),
      }),
    );
  },

  atualizarAlternativo: (versaoId, anexoId, alternativo) => chamar(() => api.patch(`/versoes/${versaoId}/anexos/${anexoId}`, { alternativo })),

  remover: async (versaoId, anexoId) => {
    try {
      await api.delete(`/versoes/${versaoId}/anexos/${anexoId}`);
    } catch (e) {
      throw await paraErroDeAnexo(e);
    }
  },

  conteudo: (versaoId, anexoId) => baixar(`/versoes/${versaoId}/anexos/${anexoId}/conteudo`),
};

// Leitura do aluno: somente a versão exata da distribuição recebida.
export const leituraDoAluno = (aplicacaoId: string): ServicoDeLeitura => ({
  listar: () => chamar(() => api.get(`/minhas-aplicacoes/${aplicacaoId}/anexos`)),
  conteudo: (anexoId) => baixar(`/minhas-aplicacoes/${aplicacaoId}/anexos/${anexoId}/conteudo`),
});

// Leitura do autor ou do psicólogo designado.
export const leituraDaVersao = (versaoId: string): ServicoDeLeitura => ({
  listar: () => anexosApi.listar(versaoId),
  conteudo: (anexoId) => anexosApi.conteudo(versaoId, anexoId),
});

// Mensagem para o envio à curadoria quando o servidor recusa por causa dos anexos (409 ANEXO_PENDENTE, 422 texto alternativo).
export async function mensagemDeEnvioComAnexos(erro: unknown): Promise<string | undefined> {
  if (!axios.isAxiosError(erro) || !erro.response) return undefined;
  const corpo = await corpoDoErro(erro.response.data);
  const codigo = typeof corpo.code === 'string' ? corpo.code : '';
  if (codigo === 'ANEXO_PENDENTE') return MENSAGENS_DE_ERRO.ANEXO_PENDENTE;
  if (codigo === 'TEXTO_ALTERNATIVO_OBRIGATORIO') return MENSAGENS_DE_ERRO.TEXTO_ALTERNATIVO_OBRIGATORIO;
  return undefined;
}
