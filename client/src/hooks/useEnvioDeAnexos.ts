import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { anexosApi, type ServicoDeAnexos } from '../services/anexosService';
import { ErroDeAnexo, LIMITES_DE_ANEXO, type AnexoDaVersao } from '../types/anexo.types';
import { ehImagem, formatoDoArquivo, MENSAGENS_DE_ERRO, PODE_REPETIR } from '../utils/anexos';

// Estado e regras do editor de anexos do professor. Um envio por arquivo (a seleção múltipla é dividida no cliente), no máximo
// DUAS transferências ao mesmo tempo (limite por usuário da proposta). Cada tentativa lógica tem uma chave de operação (UUID)
// que a repetição reutiliza; em 409 VERSAO_DESATUALIZADA o envio é refeito na versão atual com a MESMA chave.

export type FaseDoEnvio = 'na_fila' | 'enviando' | 'confirmando' | 'erro';

export interface EnvioLocal {
  // Chave de operação: também identifica a linha.
  operacao: string;
  arquivo: File | null;
  nome: string;
  mime: string;
  bytes: number;
  enviados: number;
  fase: FaseDoEnvio;
  erro?: { codigo: string; mensagem: string };
  // Pode repetir com a mesma chave (precisa do arquivo ainda na memória e de um erro que a repetição possa resolver).
  repetivel: boolean;
}

const TRANSFERENCIAS_SIMULTANEAS = 2;
const REPETICOES_POR_VERSAO_DESATUALIZADA = 2;
const novaChave = () => crypto.randomUUID();

export interface OpcoesDoEnvio {
  versaoInicial: string;
  servico?: ServicoDeAnexos;
  // Intervalo, em ms, da consulta do estado de verificação.
  intervaloDeVerificacaoMs?: number;
  aoMudarVersao?: (versaoId: string) => void;
}

export function useEnvioDeAnexos({ versaoInicial, servico = anexosApi, intervaloDeVerificacaoMs = 3000, aoMudarVersao }: OpcoesDoEnvio) {
  const [anexos, setAnexos] = useState<AnexoDaVersao[]>([]);
  const [envios, setEnvios] = useState<EnvioLocal[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroDeCarga, setErroDeCarga] = useState('');
  const [erroDeAcao, setErroDeAcao] = useState<{ anexoId: string; mensagem: string } | null>(null);
  const [anuncio, setAnuncio] = useState('');

  const versao = useRef(versaoInicial);
  const servicoRef = useRef(servico);
  const aoMudarRef = useRef(aoMudarVersao);
  servicoRef.current = servico;
  aoMudarRef.current = aoMudarVersao;
  const ativo = useRef(true);
  const anexosRef = useRef<AnexoDaVersao[]>([]);
  anexosRef.current = anexos;
  const enviosRef = useRef<EnvioLocal[]>([]);
  enviosRef.current = envios;
  const controles = useRef(new Map<string, AbortController>());
  const emAndamento = useRef(new Set<string>());

  // Anúncios do mesmo instante são reunidos em uma única frase (evita que um apague o outro e mantém o leitor de tela calmo).
  const pendentes = useRef<string[]>([]);
  const anunciar = useCallback((texto: string) => {
    if (pendentes.current.length === 0)
      setTimeout(() => {
        const frase = pendentes.current.join(' ');
        pendentes.current = [];
        if (ativo.current) setAnuncio(frase);
      }, 50);
    pendentes.current.push(texto);
  }, []);

  const mudarVersao = useCallback((nova: string) => {
    if (versao.current === nova) return;
    versao.current = nova;
    aoMudarRef.current?.(nova);
  }, []);

  const recarregar = useCallback(async (): Promise<AnexoDaVersao[] | undefined> => {
    try {
      const lista = await servicoRef.current.listar(versao.current);
      if (ativo.current) setAnexos(lista);
      return lista;
    } catch {
      return undefined;
    }
  }, []);

  // Carga inicial.
  useEffect(() => {
    ativo.current = true;
    let cancelado = false;
    setCarregando(true);
    servicoRef.current
      .listar(versao.current)
      .then((lista) => {
        if (!cancelado) setAnexos(lista);
      })
      .catch(() => {
        if (!cancelado) setErroDeCarga('Não foi possível carregar os arquivos desta versão. Recarregue a página.');
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });
    const controlesAtuais = controles.current;
    return () => {
      cancelado = true;
      ativo.current = false;
      for (const c of controlesAtuais.values()) c.abort();
    };
  }, []);

  // Consulta o estado de verificação enquanto houver arquivo em verificação e anuncia, de forma resumida, as mudanças.
  const emVerificacao = anexos.some((a) => a.estado === 'em_verificacao');
  useEffect(() => {
    if (!emVerificacao) return;
    const t = setTimeout(async () => {
      const antes = new Map(anexosRef.current.map((a) => [a.id, a.estado]));
      const lista = await recarregar();
      if (!lista || !ativo.current) return;
      const frases: string[] = [];
      for (const a of lista) {
        if (antes.get(a.id) !== 'em_verificacao') continue;
        if (a.estado === 'liberado') frases.push(`${a.nome}: liberado.`);
        if (a.estado === 'bloqueado' || a.estado === 'indisponivel') frases.push(`${a.nome}: bloqueado. Remova ou substitua o arquivo.`);
      }
      if (frases.length) anunciar(frases.join(' '));
    }, intervaloDeVerificacaoMs);
    return () => clearTimeout(t);
  }, [emVerificacao, anexos, intervaloDeVerificacaoMs, recarregar, anunciar]);

  const atualizarEnvio = useCallback((operacao: string, mudanca: Partial<EnvioLocal>) => {
    if (!ativo.current) return;
    setEnvios((atuais) => atuais.map((e) => (e.operacao === operacao ? { ...e, ...mudanca } : e)));
  }, []);

  const processar = useCallback(
    async (operacao: string) => {
      const envio = enviosRef.current.find((e) => e.operacao === operacao);
      if (!envio?.arquivo || emAndamento.current.has(operacao)) return;
      emAndamento.current.add(operacao);
      const controle = new AbortController();
      controles.current.set(operacao, controle);
      atualizarEnvio(operacao, { fase: 'enviando', enviados: 0, erro: undefined, repetivel: false });
      let refeitos = 0;
      try {
        for (;;) {
          try {
            const criado = await servicoRef.current.enviar(versao.current, {
              arquivo: envio.arquivo,
              operacao,
              sinal: controle.signal,
              aoProgresso: (enviados) =>
                atualizarEnvio(operacao, { enviados, fase: enviados >= envio.bytes ? 'confirmando' : 'enviando' }),
            });
            if (!ativo.current) return;
            setEnvios((atuais) => atuais.filter((e) => e.operacao !== operacao));
            setAnexos((atuais) => [...atuais.filter((a) => a.id !== criado.id && a.operacao !== criado.operacao), criado]);
            if (refeitos > 0) void recarregar(); // a versão mudou: traz também os itens herdados
            anunciar(`${criado.nome}: enviado, em verificação.`);
            return;
          } catch (e) {
            const erro = e instanceof ErroDeAnexo ? e : new ErroDeAnexo('DESCONHECIDO', 0, MENSAGENS_DE_ERRO.DESCONHECIDO);
            if (erro.codigo === 'VERSAO_DESATUALIZADA' && erro.versaoAtual && refeitos < REPETICOES_POR_VERSAO_DESATUALIZADA) {
              refeitos++;
              mudarVersao(erro.versaoAtual); // repete na versão atual com a MESMA chave de operação
              atualizarEnvio(operacao, { enviados: 0, fase: 'enviando' });
              continue;
            }
            if (!ativo.current) return;
            if (erro.codigo === 'CANCELADO') {
              setEnvios((atuais) => atuais.filter((x) => x.operacao !== operacao));
              anunciar(`Envio de ${envio.nome} cancelado.`);
              return;
            }
            atualizarEnvio(operacao, { fase: 'erro', erro: { codigo: erro.codigo, mensagem: erro.message }, repetivel: PODE_REPETIR.has(erro.codigo) });
            return;
          }
        }
      } finally {
        emAndamento.current.delete(operacao);
        controles.current.delete(operacao);
      }
    },
    [anunciar, atualizarEnvio, mudarVersao, recarregar],
  );

  // Fila: inicia o próximo envio quando houver vaga.
  useEffect(() => {
    const ocupados = envios.filter((e) => e.fase === 'enviando' || e.fase === 'confirmando').length;
    let vagas = TRANSFERENCIAS_SIMULTANEAS - ocupados;
    for (const e of envios) {
      if (vagas <= 0) break;
      if (e.fase === 'na_fila' && !emAndamento.current.has(e.operacao)) {
        vagas--;
        void processar(e.operacao);
      }
    }
  }, [envios, processar]);

  const adicionar = useCallback((arquivos: File[]) => {
    const novos: EnvioLocal[] = [];
    let ocupados = anexosRef.current.length + enviosRef.current.filter((e) => !(e.fase === 'erro' && !e.arquivo)).length;
    for (const arquivo of arquivos) {
      const base = { operacao: novaChave(), arquivo, nome: arquivo.name, mime: arquivo.type, bytes: arquivo.size, enviados: 0 };
      const recusar = (codigo: keyof typeof MENSAGENS_DE_ERRO) =>
        novos.push({ ...base, arquivo: null, fase: 'erro', erro: { codigo, mensagem: MENSAGENS_DE_ERRO[codigo] }, repetivel: false });
      const formato = formatoDoArquivo(arquivo);
      if (!formato) recusar('FORMATO_INVALIDO');
      else if (arquivo.size > LIMITES_DE_ANEXO.bytesMaxPorArquivo) recusar('ARQUIVO_MUITO_GRANDE');
      else if (arquivo.size === 0) novos.push({ ...base, arquivo: null, fase: 'erro', erro: { codigo: 'FORMATO_INVALIDO', mensagem: 'O arquivo está vazio.' }, repetivel: false });
      else if (ocupados >= LIMITES_DE_ANEXO.itensMaxPorVersao) recusar('LIMITE_ANEXOS');
      else {
        ocupados++;
        novos.push({ ...base, mime: formato, fase: 'na_fila', repetivel: false });
      }
    }
    if (novos.length) setEnvios((atuais) => [...atuais, ...novos]);
  }, []);

  const repetir = useCallback(
    (operacao: string) => {
      const e = enviosRef.current.find((x) => x.operacao === operacao);
      if (!e?.arquivo) return;
      atualizarEnvio(operacao, { fase: 'na_fila', erro: undefined, enviados: 0, repetivel: false });
    },
    [atualizarEnvio],
  );

  const cancelar = useCallback((operacao: string) => controles.current.get(operacao)?.abort(), []);
  const descartar = useCallback((operacao: string) => setEnvios((atuais) => atuais.filter((e) => e.operacao !== operacao)), []);

  // PATCH e DELETE sobre um item: se a versão ficou desatualizada, acha o item equivalente (mesma chave de operação, que a
  // herança preserva) na versão atual e repete uma vez.
  const comVersaoAtual = useCallback(
    async <T>(anexoId: string, acao: (versaoId: string, id: string) => Promise<T>): Promise<T> => {
      try {
        return await acao(versao.current, anexoId);
      } catch (e) {
        if (!(e instanceof ErroDeAnexo) || e.codigo !== 'VERSAO_DESATUALIZADA' || !e.versaoAtual) throw e;
        const operacao = anexosRef.current.find((a) => a.id === anexoId)?.operacao;
        mudarVersao(e.versaoAtual);
        const lista = await recarregar();
        const equivalente = lista?.find((a) => a.operacao === operacao);
        if (!equivalente) throw e;
        return acao(versao.current, equivalente.id);
      }
    },
    [mudarVersao, recarregar],
  );

  const remover = useCallback(
    async (anexoId: string): Promise<boolean> => {
      const alvo = anexosRef.current.find((a) => a.id === anexoId);
      setErroDeAcao(null);
      try {
        await comVersaoAtual(anexoId, (v, id) => servicoRef.current.remover(v, id));
        if (!ativo.current) return true;
        setAnexos((atuais) => atuais.filter((a) => a.operacao !== alvo?.operacao));
        anunciar(`${alvo?.nome ?? 'Arquivo'} removido.`);
        return true;
      } catch (e) {
        const mensagem = e instanceof ErroDeAnexo ? e.message : MENSAGENS_DE_ERRO.DESCONHECIDO;
        if (ativo.current) setErroDeAcao({ anexoId, mensagem: `Não foi possível remover. ${mensagem}` });
        return false;
      }
    },
    [anunciar, comVersaoAtual],
  );

  const salvarAlternativo = useCallback(
    async (anexoId: string, texto: string): Promise<boolean> => {
      const alvo = anexosRef.current.find((a) => a.id === anexoId);
      setErroDeAcao(null);
      try {
        const atualizado = await comVersaoAtual(anexoId, (v, id) => servicoRef.current.atualizarAlternativo(v, id, texto));
        if (!ativo.current) return true;
        setAnexos((atuais) => atuais.map((a) => (a.operacao === atualizado.operacao ? atualizado : a)));
        anunciar(`Texto alternativo de ${alvo?.nome ?? 'imagem'} salvo.`);
        return true;
      } catch (e) {
        const mensagem = e instanceof ErroDeAnexo ? e.message : MENSAGENS_DE_ERRO.DESCONHECIDO;
        if (ativo.current) setErroDeAcao({ anexoId, mensagem: `Não foi possível salvar o texto alternativo. ${mensagem}` });
        return false;
      }
    },
    [anunciar, comVersaoAtual],
  );

  const transferindo = envios.some((e) => e.fase === 'na_fila' || e.fase === 'enviando' || e.fase === 'confirmando');
  const imagensSemAlternativo = useMemo(
    () => anexos.filter((a) => ehImagem(a.mime) && !a.alternativo?.trim()).length,
    [anexos],
  );

  return {
    anexos, envios, carregando, erroDeCarga, erroDeAcao, anuncio, transferindo, imagensSemAlternativo,
    versaoId: () => versao.current,
    adicionar, repetir, cancelar, descartar, remover, salvarAlternativo, anunciar,
  };
}
