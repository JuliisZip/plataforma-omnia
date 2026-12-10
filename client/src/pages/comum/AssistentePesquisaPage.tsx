import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { BuscaFonteCientifica } from '../../components/assistente/BuscaFonteCientifica';
import { ComoEntendiSuaBusca } from '../../components/assistente/ComoEntendiSuaBusca';
import { ResultadosDoAssistente } from '../../components/assistente/ResultadosDoAssistente';
import { useTituloPagina } from '../../hooks/useTituloPagina';
import { pesquisarComAssistente } from '../../services/assistenteService';
import type { FiltroInferivel, RespostaDoAssistente } from '../../types/assistente.types';
import {
  anuncioDeResultados, AVISO_FIXO, INSTRUCOES, mensagemDeLimite, TEXTO_CAMPO_VAZIO, TEXTO_ERRO, TEXTO_INDISPONIVEL, TEXTO_REFORMULAR, TAMANHO_DA_PAGINA, temOutrasPaginas,
} from '../../utils/assistenteTextos';

// Tela do assistente de pesquisa (fase 5, fatia 1, E9): /biblioteca/assistente, para professor e aluno. Só aparece com VITE_ASSISTENTE_UI=true.
// O texto da busca vive APENAS no estado desta página (memória): não vai para localStorage, sessionStorage nem para a URL, e é apagado do
// campo quando a busca é recusada por dado pessoal. Sem modelo de linguagem e sem rede além da API do próprio Omnia (o navegador nunca fala com a
// fonte externa: a fatia 2 passa pelo servidor, e o painel de fontes científicas só aparece para o professor, por clique).
const botao = 'min-h-11 rounded border-2 border-gray-500 bg-white px-4 py-2 font-semibold text-gray-900 aria-disabled:cursor-not-allowed aria-disabled:opacity-70';
// "Pesquisar" bloqueado (pesquisando ou esperando o limite): o estilo vem de index.css (.omnia-botao-pesquisar[aria-disabled]), com cor de fundo, cor do
// texto e borda tracejada nos três temas, e NÃO depende de opacidade. As regras de tema do app usam !important nas classes base, então uma variante
// aria-disabled: do Tailwind perderia no tema escuro e no de alto contraste.
const botaoPesquisar = 'min-h-11 rounded border-2 border-gray-500 bg-white px-4 py-2 font-semibold text-gray-900 omnia-botao-pesquisar';
const alerta = 'rounded border-2 border-gray-500 bg-white p-4 text-gray-900';

type Tela =
  | { fase: 'inicial' }
  // `anterior`: o que estava na tela quando a nova busca começou. Fica visível (sem desmontar) até a resposta chegar.
  | { fase: 'carregando'; anterior: Anterior | null }
  | { fase: 'ok'; dados: RespostaDoAssistente; pagina: number }
  | { fase: 'limite'; janela: 'minuto' | 'dia'; retryAfter: number }
  | { fase: 'indisponivel' }
  | { fase: 'erro' };
interface Anterior {
  dados: RespostaDoAssistente;
  pagina: number;
}
type Foco = 'mensagem' | 'resumo' | 'grupo' | 'campo';
interface Pedido {
  busca: string;
  pagina: number;
  removidos: FiltroInferivel[];
}

export function AssistentePesquisaPage() {
  useTituloPagina('Assistente de pesquisa');
  const [texto, setTexto] = useState('');
  const [tela, setTela] = useState<Tela>({ fase: 'inicial' });
  const [removidos, setRemovidos] = useState<FiltroInferivel[]>([]);
  const [bloqueado, setBloqueado] = useState(false);
  const [avisoDoCampo, setAvisoDoCampo] = useState(false);
  const [pedidoDeFoco, setPedidoDeFoco] = useState<Foco | null>(null);
  const [serie, setSerie] = useState(0); // muda a cada busca nova (página 1): o painel de fontes científicas recomeça do zero
  const h1 = useRef<HTMLHeadingElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const mensagem = useRef<HTMLDivElement>(null);
  const resumo = useRef<HTMLHeadingElement>(null);
  const grupo = useRef<HTMLHeadingElement>(null);
  const ultimo = useRef<Pedido | null>(null);
  const controle = useRef<AbortController | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ao entrar na página o foco vai ao <h1>; depois da busca o foco NÃO é roubado (só vai à mensagem quando a ação fica bloqueada).
  useEffect(() => {
    h1.current?.focus();
    return () => {
      controle.current?.abort();
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, []);

  useEffect(() => {
    if (!pedidoDeFoco) return;
    const alvo = { mensagem, resumo, grupo, campo }[pedidoDeFoco].current;
    alvo?.focus();
    setPedidoDeFoco(null);
  }, [pedidoDeFoco, tela]);

  async function executar(pedido: Pedido, foco: Foco | null) {
    controle.current?.abort();
    const c = new AbortController();
    controle.current = c;
    ultimo.current = pedido;
    setAvisoDoCampo(false);
    // Só uma resposta com resultados ou "sem resultado" fica na tela durante a nova busca; recusa, limite e erro saem, como antes.
    setTela((t) => {
      const atual: Anterior | null = t.fase === 'ok' ? { dados: t.dados, pagina: t.pagina } : t.fase === 'carregando' ? t.anterior : null;
      return { fase: 'carregando', anterior: atual && atual.dados.estado !== 'recusada' ? atual : null };
    });
    let r;
    try {
      r = await pesquisarComAssistente(
        { busca: pedido.busca, pagina: pedido.pagina, ...(pedido.removidos.length ? { semFiltrosInferidos: pedido.removidos } : {}) },
        c.signal,
      );
    } catch {
      return; // cancelada (nova busca, troca de sessão ou saída da página)
    }
    if (c.signal.aborted) return;
    if (r.tipo === 'ok') {
      if (r.dados.estado === 'recusada') {
        // Dado pessoal: o texto digitado é apagado do campo e da memória; a tela mostra só a orientação da categoria.
        setTexto('');
        ultimo.current = null;
        setRemovidos([]);
        setTela({ fase: 'ok', dados: r.dados, pagina: 1 });
        setPedidoDeFoco('mensagem');
      } else {
        setTela({ fase: 'ok', dados: r.dados, pagina: pedido.pagina });
        if (pedido.pagina === 1) setSerie((n) => n + 1);
        setPedidoDeFoco(foco);
      }
    } else if (r.tipo === 'limite') {
      setBloqueado(true);
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => setBloqueado(false), r.retryAfter * 1000);
      setTela({ fase: 'limite', janela: r.janela, retryAfter: r.retryAfter });
      setPedidoDeFoco('mensagem');
    } else {
      setTela({ fase: r.tipo === 'indisponivel' ? 'indisponivel' : 'erro' });
      setPedidoDeFoco('mensagem');
    }
  }

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    // O botão fica com aria-disabled (e não disabled) enquanto pesquisa ou espera o limite: o foco do teclado não se perde.
    if (carregando || bloqueado) return;
    const busca = texto.trim();
    if (!busca) {
      setAvisoDoCampo(true);
      setPedidoDeFoco('campo');
      return;
    }
    setRemovidos([]);
    void executar({ busca, pagina: 1, removidos: [] }, null);
  }
  function removerFiltro(tipo: FiltroInferivel) {
    if (!ultimo.current) return;
    const novos = [...new Set([...removidos, tipo])];
    setRemovidos(novos);
    void executar({ busca: ultimo.current.busca, pagina: 1, removidos: novos }, 'resumo');
  }
  function irParaPagina(pagina: number) {
    if (!ultimo.current) return;
    void executar({ ...ultimo.current, pagina }, 'grupo');
  }
  function repetir() {
    if (ultimo.current) void executar(ultimo.current, null);
  }

  const carregando = tela.fase === 'carregando';
  const visivel: Anterior | null = tela.fase === 'ok' ? { dados: tela.dados, pagina: tela.pagina } : tela.fase === 'carregando' ? tela.anterior : null;
  const dados = visivel?.dados ?? null;
  const pagina = visivel?.pagina ?? 1;
  const comResultados = !!dados && (dados.internos.length > 0 || dados.externos.length > 0);
  let status = '';
  if (carregando) status = 'Pesquisando…';
  else if (dados && dados.estado === 'reformular') status = TEXTO_REFORMULAR;
  else if (dados && dados.estado !== 'recusada') status = anuncioDeResultados(dados.internos.length, dados.externos.length, pagina);

  return (
    <main className="mx-auto grid min-w-0 max-w-3xl gap-4 px-4 py-6 sm:px-8">
      <h1 ref={h1} tabIndex={-1} className="text-3xl font-bold text-gray-900">
        Assistente de pesquisa
      </h1>
      <p className="text-gray-600">Procure materiais validados da biblioteca descrevendo o tema da atividade.</p>

      <form role="search" aria-label="Pesquisar materiais com o assistente" onSubmit={enviar} className="grid min-w-0 gap-3">
        <p id="aviso-dados-pessoais" className={alerta + ' font-semibold'}>
          {AVISO_FIXO}
        </p>
        <label htmlFor="campo-busca" className="font-semibold text-gray-900">
          Descreva o tema da atividade
        </label>
        <p id="instrucoes-busca" className="text-gray-600">
          {INSTRUCOES}
        </p>
        <input
          id="campo-busca"
          ref={campo}
          type="text"
          value={texto}
          maxLength={200}
          autoComplete="off"
          aria-describedby={'aviso-dados-pessoais instrucoes-busca' + (avisoDoCampo ? ' erro-campo' : '')}
          aria-invalid={avisoDoCampo || undefined}
          onChange={(e) => setTexto(e.target.value)}
          className="min-h-11 w-full min-w-0 rounded border-2 border-gray-500 px-3 py-2"
        />
        {avisoDoCampo && (
          <p id="erro-campo" className="font-semibold text-gray-900">
            {TEXTO_CAMPO_VAZIO}
          </p>
        )}
        <div>
          <button type="submit" className={botaoPesquisar} aria-disabled={carregando || bloqueado || undefined}>
            {carregando ? 'Pesquisando…' : 'Pesquisar'}
          </button>
        </div>
      </form>

      <div role="status" aria-live="polite" className="min-h-6 font-semibold text-gray-900">
        {status}
      </div>

      {comResultados && (
        <div>
          <button type="button" className={botao} onClick={() => grupo.current?.focus()}>
            Ir para os resultados
          </button>
        </div>
      )}

      {dados?.estado === 'recusada' && dados.assistente.dadosPessoais.recusa && (
        <div ref={mensagem} role="alert" tabIndex={-1} className={alerta}>
          {dados.assistente.dadosPessoais.recusa.orientacao}
        </div>
      )}
      {tela.fase === 'limite' && (
        <div ref={mensagem} role="alert" tabIndex={-1} className={alerta}>
          {mensagemDeLimite(tela.janela, tela.retryAfter)}
        </div>
      )}
      {tela.fase === 'indisponivel' && (
        <div ref={mensagem} role="alert" tabIndex={-1} className={alerta}>
          {TEXTO_INDISPONIVEL}
        </div>
      )}
      {tela.fase === 'erro' && (
        <div ref={mensagem} role="alert" tabIndex={-1} className={alerta}>
          <p>{TEXTO_ERRO}</p>
          <button type="button" className={botao + ' mt-3'} onClick={repetir}>
            Tentar novamente
          </button>
        </div>
      )}

      {dados && dados.estado !== 'recusada' && (
        <div aria-busy={carregando || undefined} className="grid min-w-0 gap-4">
          <ComoEntendiSuaBusca assistente={dados.assistente} ocupado={carregando} aoRemoverFiltro={removerFiltro} tituloRef={resumo} />
          {comResultados && <ResultadosDoAssistente internos={dados.internos} externos={dados.externos} primeiroTituloRef={grupo} />}
          {dados.fonteExterna && <BuscaFonteCientifica key={serie} previa={dados.fonteExterna} obterBusca={() => ultimo.current?.busca ?? ''} />}
          {temOutrasPaginas(dados.internos.length, dados.externos.length, pagina) && (
            <nav aria-label="Páginas de resultados" className="flex flex-wrap gap-2">
              <button type="button" className={botao} disabled={pagina === 1} aria-disabled={carregando || undefined} onClick={() => !carregando && irParaPagina(pagina - 1)}>
                Página anterior
              </button>
              <button
                type="button"
                className={botao}
                disabled={dados.internos.length < TAMANHO_DA_PAGINA && dados.externos.length < TAMANHO_DA_PAGINA}
                aria-disabled={carregando || undefined}
                onClick={() => !carregando && irParaPagina(pagina + 1)}
              >
                Próxima página
              </button>
            </nav>
          )}
        </div>
      )}
    </main>
  );
}
