import { useEffect, useRef, useState } from 'react';
import { pesquisarFonteExterna } from '../../services/assistenteService';
import type { PreviaDaFonteExterna, RespostaDaBuscaExterna } from '../../types/assistente.types';
import {
  anuncioDeReferenciasCientificas, AVISO_PREPRINT, AVISO_QUALIDADE_CIENTIFICA, AVISO_REFERENCIA_CIENTIFICA, mensagemDeLimite, ROTULO_BUSCAR_CIENTIFICA,
  rotuloDoTipoDeObra, TEXTO_BUSCANDO_CIENTIFICA, TEXTO_ERRO_EXTERNO, TEXTO_FONTE_INDISPONIVEL, TEXTO_LIMITE_EXTERNO, TEXTO_NOVA_ABA, TEXTO_SEM_RESULTADO_CIENTIFICO,
  textoDeAcessoAberto, textoDeAutores, textoDeBloqueio, textoDeNaoEnviados, textoDosTermosEnviados, TITULO_FONTE_CIENTIFICA,
} from '../../utils/assistenteTextos';

// Busca em fontes científicas (OpenAlex), fatia 2. Só aparece para o PROFESSOR (o servidor só manda `fonteExterna` a ele) e só dispara com o CLIQUE
// no botão: nunca automaticamente. Antes do clique mostra EXATAMENTE as palavras que seriam enviadas (a prévia vem do servidor, que as recalcula
// no clique: o cliente não informa termos). Os resultados ficam num grupo próprio, nunca misturados aos materiais validados do Omnia. Nada digitado
// é guardado no navegador; qualquer falha da fonte afeta só este painel, nunca a página.
const botao = 'min-h-11 rounded border-2 border-gray-500 bg-white px-4 py-2 font-semibold text-gray-900 omnia-botao-pesquisar';
const alerta = 'rounded border-2 border-gray-500 bg-white p-4 text-gray-900';

type Fase =
  | { fase: 'inicial' }
  | { fase: 'carregando' }
  | { fase: 'ok'; dados: RespostaDaBuscaExterna }
  | { fase: 'limite'; texto: string }
  | { fase: 'falha'; texto: string; repetir: boolean };

interface Props {
  previa: PreviaDaFonteExterna;
  // Texto da última busca enviada (guardado em memória pela página): reenviado ao servidor no clique.
  obterBusca: () => string;
}

export function BuscaFonteCientifica({ previa, obterBusca }: Props) {
  const [estado, setEstado] = useState<Fase>({ fase: 'inicial' });
  const controle = useRef<AbortController | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const mensagem = useRef<HTMLDivElement>(null);
  const resultado = useRef<HTMLHeadingElement>(null);
  const [foco, setFoco] = useState<'mensagem' | 'resultado' | null>(null);

  useEffect(() => () => controle.current?.abort(), []);
  useEffect(() => {
    if (!foco) return;
    (foco === 'mensagem' ? mensagem : resultado).current?.focus();
    setFoco(null);
  }, [foco, estado]);

  async function buscar() {
    if (estado.fase === 'carregando') return;
    controle.current?.abort();
    const c = new AbortController();
    controle.current = c;
    setEstado({ fase: 'carregando' });
    let r;
    try {
      r = await pesquisarFonteExterna(obterBusca(), c.signal);
    } catch {
      return; // cancelada (nova busca interna ou saída da página)
    }
    if (c.signal.aborted) return;
    if (r.tipo === 'ok') {
      const d = r.dados;
      if (d.estado === 'indisponivel') setEstado({ fase: 'falha', texto: TEXTO_FONTE_INDISPONIVEL, repetir: true });
      else if (d.estado === 'limite_externo') setEstado({ fase: 'limite', texto: TEXTO_LIMITE_EXTERNO });
      else setEstado({ fase: 'ok', dados: d });
      setFoco(d.estado === 'ok' ? 'resultado' : 'mensagem');
    } else if (r.tipo === 'limite') {
      setEstado({ fase: 'limite', texto: mensagemDeLimite(r.janela, r.retryAfter) });
      setFoco('mensagem');
    } else if (r.tipo === 'indisponivel') {
      setEstado({ fase: 'falha', texto: TEXTO_FONTE_INDISPONIVEL, repetir: false });
      setFoco('mensagem');
    } else {
      setEstado({ fase: 'falha', texto: TEXTO_ERRO_EXTERNO, repetir: true });
      setFoco('mensagem');
    }
  }

  const carregando = estado.fase === 'carregando';
  const dados = estado.fase === 'ok' ? estado.dados : null;
  return (
    <section aria-labelledby="fonte-cientifica-titulo" className="grid min-w-0 gap-3 rounded border-2 border-gray-500 bg-white p-4 text-gray-900">
      <h2 id="fonte-cientifica-titulo" ref={titulo} tabIndex={-1} className="text-xl font-bold text-gray-900">
        {TITULO_FONTE_CIENTIFICA}
      </h2>

      {previa.disponivel ? (
        <>
          <p id="termos-enviados" className="break-words">
            {textoDosTermosEnviados(previa.termos)}
          </p>
          {previa.naoEnviados > 0 && <p className="text-gray-600">{textoDeNaoEnviados(previa.naoEnviados)}</p>}
          <div>
            <button type="button" className={botao} aria-describedby="termos-enviados" aria-disabled={carregando || undefined} onClick={() => void buscar()}>
              {carregando ? 'Buscando…' : ROTULO_BUSCAR_CIENTIFICA}
            </button>
          </div>
        </>
      ) : (
        <p>{textoDeBloqueio(previa.bloqueio)}</p>
      )}

      {/* Região viva SEM role="status": a página já tem uma (a da busca interna); duas confundiriam leitores de tela e os testes. */}
      <div aria-live="polite" data-testid="anuncio-cientifico" className="min-h-6 font-semibold text-gray-900">
        {carregando ? TEXTO_BUSCANDO_CIENTIFICA : dados?.estado === 'ok' ? anuncioDeReferenciasCientificas(dados.referencias.length) : ''}
      </div>

      {(estado.fase === 'limite' || estado.fase === 'falha') && (
        <div ref={mensagem} role="alert" tabIndex={-1} className={alerta}>
          <p>{estado.texto}</p>
          {estado.fase === 'falha' && estado.repetir && (
            <button type="button" className={botao + ' mt-3'} onClick={() => void buscar()}>
              Tentar novamente
            </button>
          )}
        </div>
      )}
      {dados && dados.estado === 'sem_resultado' && (
        <div ref={mensagem} role="alert" tabIndex={-1} className={alerta}>
          {TEXTO_SEM_RESULTADO_CIENTIFICO}
        </div>
      )}
      {dados && dados.estado === 'bloqueada' && (
        <div ref={mensagem} role="alert" tabIndex={-1} className={alerta}>
          {dados.orientacao ?? textoDeBloqueio(dados.bloqueio)}
        </div>
      )}

      {dados && dados.estado === 'ok' && (
        <div className="grid min-w-0 gap-3">
          <h3 ref={resultado} tabIndex={-1} className="text-lg font-bold text-gray-900">
            Referências científicas externas
          </h3>
          <p className="text-gray-600">{AVISO_QUALIDADE_CIENTIFICA}</p>
          {dados.referencias.map((r) => (
            <article key={r.link} className="grid min-w-0 gap-2 rounded border border-gray-200 bg-white p-4 text-gray-900">
              <h4 className="break-words text-base font-semibold">{r.titulo}</h4>
              <p className="break-words font-semibold">{AVISO_REFERENCIA_CIENTIFICA}</p>
              <p className="break-words">
                {rotuloDoTipoDeObra(r.tipo)}
                {r.ano ? ` · ${r.ano}` : ''}
                {r.periodico ? ` · ${r.periodico}` : ''}
                {textoDeAcessoAberto(r.acessoAberto) ? ` · ${textoDeAcessoAberto(r.acessoAberto)}` : ''}
              </p>
              {r.preprint && <p className="break-words font-semibold">{AVISO_PREPRINT}</p>}
              <p className="break-words">{textoDeAutores(r.autores, r.maisAutores)}</p>
              {r.instituicoes.length > 0 && <p className="break-words text-gray-600">{r.instituicoes.join(' · ')}</p>}
              {r.doi && <p className="break-all">DOI: {r.doi}</p>}
              <a href={r.link} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="break-all text-gray-900 underline">
                Abrir a página original: {r.link} ({TEXTO_NOVA_ABA})
              </a>
              {r.linkAcessoAberto && r.linkAcessoAberto !== r.link && (
                <a href={r.linkAcessoAberto} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="break-all text-gray-900 underline">
                  Cópia de acesso aberto: {r.linkAcessoAberto} ({TEXTO_NOVA_ABA})
                </a>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
