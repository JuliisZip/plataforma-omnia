import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { DialogoModal } from '../shared/DialogoModal';
import { useEnvioDeAnexos, type EnvioLocal } from '../../hooks/useEnvioDeAnexos';
import type { ServicoDeAnexos } from '../../services/anexosService';
import { LIMITES_DE_ANEXO, type AnexoDaVersao, type EstadoDoAnexo } from '../../types/anexo.types';
import { ACEITE_DO_INPUT, ehImagem, formatarTamanho, RESUMO_DE_LIMITES, rotuloDoFormato } from '../../utils/anexos';
import './anexos.css';

const ROTULO_DO_ESTADO: Record<EstadoDoAnexo | EnvioLocal['fase'], { texto: string; marca: string }> = {
  na_fila: { texto: 'Na fila para envio', marca: '…' },
  enviando: { texto: 'Enviando', marca: '↑' },
  confirmando: { texto: 'Enviado, aguardando confirmação', marca: '…' },
  erro: { texto: 'Falha no envio', marca: '!' },
  em_verificacao: { texto: 'Em verificação: ainda não pode ir à curadoria', marca: '…' },
  liberado: { texto: 'Liberado', marca: '✓' },
  bloqueado: { texto: 'Bloqueado: remova ou substitua o arquivo', marca: '✕' },
  indisponivel: { texto: 'Indisponível', marca: '✕' },
};

export interface EditorDeAnexosProps {
  versaoId: string;
  // Chamado quando o servidor informa uma versão mais recente (409 VERSAO_DESATUALIZADA): quem salva a atividade deve usar esta.
  aoMudarVersao?: (versaoId: string) => void;
  // Há transferência em andamento (na fila, enviando ou aguardando confirmação): o "Salvar" da página fica desabilitado.
  aoMudarTransferencia?: (transferindo: boolean) => void;
  servico?: ServicoDeAnexos;
  intervaloDeVerificacaoMs?: number;
}

export function EditorDeAnexos({ versaoId, aoMudarVersao, aoMudarTransferencia, servico, intervaloDeVerificacaoMs }: EditorDeAnexosProps) {
  const e = useEnvioDeAnexos({ versaoInicial: versaoId, servico, intervaloDeVerificacaoMs, aoMudarVersao });
  const idBase = useId();
  const tituloId = `${idBase}-titulo`;
  const listaRef = useRef<HTMLDivElement>(null);
  const entradaRef = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const [paraRemover, setParaRemover] = useState<AnexoDaVersao | null>(null);
  const [removendo, setRemovendo] = useState(false);

  // Avisa a página sobre a transferência e anuncia (uma vez por mudança) o motivo de "Salvar" estar indisponível.
  const anterior = useRef(false);
  useEffect(() => {
    aoMudarTransferencia?.(e.transferindo);
    if (e.transferindo !== anterior.current) {
      e.anunciar(e.transferindo ? 'Salvar indisponível enquanto os arquivos são enviados.' : 'Envio concluído. Salvar disponível.');
      anterior.current = e.transferindo;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.transferindo]);

  const total = e.anexos.length + e.envios.filter((x) => x.arquivo).length;
  const cheio = total >= LIMITES_DE_ANEXO.itensMaxPorVersao;

  function aoSelecionar(arquivos: FileList | null) {
    if (arquivos?.length) e.adicionar(Array.from(arquivos));
    if (entradaRef.current) entradaRef.current.value = ''; // permite escolher o mesmo arquivo de novo
  }
  function aoSoltar(ev: DragEvent<HTMLDivElement>) {
    ev.preventDefault();
    setArrastando(false);
    if (ev.dataTransfer.files.length) e.adicionar(Array.from(ev.dataTransfer.files));
  }

  async function confirmarRemocao() {
    if (!paraRemover) return;
    setRemovendo(true);
    const ok = await e.remover(paraRemover.id);
    setRemovendo(false);
    setParaRemover(null);
    // O botão que abriu o diálogo deixa de existir: o foco volta para a lista (ao botão, se a remoção falhou).
    if (ok) setTimeout(() => listaRef.current?.focus(), 0);
  }

  const vazio = !e.carregando && e.anexos.length === 0 && e.envios.length === 0;

  return (
    <section className="anx" data-anexos="editor" aria-labelledby={tituloId}>
      <h2 id={tituloId} className="text-lg">Materiais e anexos</h2>
      <p className="anx-texto-suave" style={{ marginTop: '0.25rem' }}>{RESUMO_DE_LIMITES} Cada arquivo passa por uma verificação antes de poder ir à curadoria.</p>

      <div className="anx-campo" style={{ marginTop: '0.75rem' }}>
        <label htmlFor={`${idBase}-arquivos`}>Selecionar arquivos</label>
        <input
          ref={entradaRef}
          id={`${idBase}-arquivos`}
          type="file"
          multiple
          accept={ACEITE_DO_INPUT}
          disabled={cheio}
          aria-describedby={`${idBase}-ajuda-arquivos`}
          onChange={(ev) => aoSelecionar(ev.target.files)}
        />
        <p id={`${idBase}-ajuda-arquivos`} className="anx-texto-suave">
          {cheio ? `Limite de ${LIMITES_DE_ANEXO.itensMaxPorVersao} arquivos atingido. Remova um para enviar outro.` : 'Você pode escolher vários arquivos de uma vez; cada um é enviado separadamente.'}
        </p>
      </div>

      <div
        className="anx-soltar"
        data-ativo={arrastando}
        style={{ marginTop: '0.75rem' }}
        onDragOver={(ev) => { ev.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={aoSoltar}
      >
        Opcional: arraste arquivos para esta área.
      </div>

      {/* Região de anúncios: só mudanças de estado, uma frase por vez; o progresso em bytes não é anunciado. */}
      <p className="anx-somente-leitor" role="status" aria-live="polite" aria-atomic="true">{e.anuncio}</p>

      {e.erroDeCarga && <p role="alert" className="anx-erro" style={{ marginTop: '0.75rem' }}>{e.erroDeCarga}</p>}
      {e.carregando && <p role="status" className="anx-texto-suave" style={{ marginTop: '0.75rem' }}>Carregando arquivos…</p>}

      {e.imagensSemAlternativo > 0 && (
        <p className="anx-aviso" style={{ marginTop: '0.75rem' }}>
          {e.imagensSemAlternativo === 1 ? '1 imagem ainda precisa' : `${e.imagensSemAlternativo} imagens ainda precisam`} de texto alternativo para ir à curadoria.
        </p>
      )}

      <div ref={listaRef} tabIndex={-1} role="group" aria-label="Arquivos desta versão" className="anx-grupo">
        {vazio && <p className="anx-texto-suave" style={{ marginTop: '0.75rem' }}>Nenhum arquivo anexado. Você pode salvar a atividade sem anexos.</p>}
        {(e.anexos.length > 0 || e.envios.length > 0) && (
          <ul className="anx-lista">
            {e.anexos.map((a) => (
              <LinhaDeAnexo key={a.id} anexo={a} erro={e.erroDeAcao?.anexoId === a.id ? e.erroDeAcao.mensagem : undefined}
                aoSalvarAlternativo={(t) => e.salvarAlternativo(a.id, t)} aoRemover={() => setParaRemover(a)} />
            ))}
            {e.envios.map((x) => (
              <LinhaDeEnvio key={x.operacao} envio={x} aoRepetir={() => e.repetir(x.operacao)} aoCancelar={() => e.cancelar(x.operacao)} aoDescartar={() => e.descartar(x.operacao)} />
            ))}
          </ul>
        )}
      </div>

      {paraRemover && (
        <DialogoModal titulo={`${idBase}-remover`} fechar={() => !removendo && setParaRemover(null)} classe="anx anx-dialogo">
          <h3 id={`${idBase}-remover`} className="text-lg">Remover arquivo?</h3>
          <p style={{ marginTop: '0.5rem', overflowWrap: 'anywhere' }}>Remover “{paraRemover.nome}” desta versão? O arquivo deixa de fazer parte da atividade.</p>
          <div className="anx-acoes" style={{ marginTop: '1rem' }}>
            <button type="button" className="anx-botao" onClick={() => setParaRemover(null)} disabled={removendo}>Cancelar</button>
            <button type="button" className="anx-botao" data-principal="true" data-perigo="true" onClick={() => void confirmarRemocao()} disabled={removendo}>
              {removendo ? 'Removendo…' : 'Remover arquivo'}
            </button>
          </div>
        </DialogoModal>
      )}
    </section>
  );
}

function Selo({ estado }: { estado: EstadoDoAnexo | EnvioLocal['fase'] }) {
  const r = ROTULO_DO_ESTADO[estado];
  return (
    <span className="anx-selo" data-estado={estado}>
      <span aria-hidden="true">{r.marca}</span>
      {r.texto}
    </span>
  );
}

function LinhaDeAnexo({ anexo, erro, aoSalvarAlternativo, aoRemover }: {
  anexo: AnexoDaVersao; erro: string | undefined; aoSalvarAlternativo: (t: string) => Promise<boolean>; aoRemover: () => void;
}) {
  const id = useId();
  const imagem = ehImagem(anexo.mime);
  const [texto, setTexto] = useState(anexo.alternativo ?? '');
  const [tocado, setTocado] = useState(false);
  useEffect(() => setTexto(anexo.alternativo ?? ''), [anexo.alternativo]);
  const faltando = imagem && tocado && !texto.trim();

  async function aoSair() {
    setTocado(true);
    const limpo = texto.trim();
    if (!limpo || limpo === (anexo.alternativo ?? '')) return;
    await aoSalvarAlternativo(limpo);
  }

  return (
    <li className="anx-linha" data-estado={anexo.estado} aria-labelledby={`${id}-nome`} aria-describedby={`${id}-estado${erro ? ` ${id}-erro` : ''}`}>
      <div className="anx-topo">
        <strong id={`${id}-nome`} className="anx-nome">{anexo.nome}</strong>
        <span className="anx-meta">{rotuloDoFormato(anexo.mime)} · {formatarTamanho(anexo.bytes)}</span>
      </div>
      <p id={`${id}-estado`}><Selo estado={anexo.estado} /></p>
      {imagem && (
        <div className="anx-campo">
          <label htmlFor={`${id}-alt`}>Texto alternativo de {anexo.nome} (obrigatório para imagens)</label>
          <textarea
            id={`${id}-alt`}
            rows={2}
            maxLength={LIMITES_DE_ANEXO.alternativoMaxCaracteres}
            value={texto}
            required
            aria-invalid={faltando}
            aria-describedby={`${id}-alt-ajuda${faltando ? ` ${id}-alt-erro` : ''}`}
            onChange={(ev) => setTexto(ev.target.value)}
            onBlur={() => void aoSair()}
          />
          <p id={`${id}-alt-ajuda`} className="anx-texto-suave">Descreva a imagem para quem não a enxerga. Se ela tiver texto importante, escreva esse texto também.</p>
          {faltando && <p id={`${id}-alt-erro`} className="anx-erro">Descreva a imagem. O texto alternativo é obrigatório para enviar à curadoria.</p>}
        </div>
      )}
      {erro && <p id={`${id}-erro`} role="alert" className="anx-erro">{erro}</p>}
      <div className="anx-acoes">
        <button type="button" className="anx-botao" data-perigo="true" onClick={aoRemover} aria-label={`Remover ${anexo.nome}`}>Remover</button>
      </div>
    </li>
  );
}

function LinhaDeEnvio({ envio, aoRepetir, aoCancelar, aoDescartar }: {
  envio: EnvioLocal; aoRepetir: () => void; aoCancelar: () => void; aoDescartar: () => void;
}) {
  const id = useId();
  const emCurso = envio.fase === 'enviando' || envio.fase === 'confirmando';
  return (
    <li className="anx-linha" data-estado={envio.fase} aria-labelledby={`${id}-nome`} aria-describedby={`${id}-estado${envio.erro ? ` ${id}-erro` : ''}`}>
      <div className="anx-topo">
        <strong id={`${id}-nome`} className="anx-nome">{envio.nome}</strong>
        <span className="anx-meta">{rotuloDoFormato(envio.mime)} · {formatarTamanho(envio.bytes)}</span>
      </div>
      <p id={`${id}-estado`}><Selo estado={envio.fase} /></p>
      {emCurso && (
        <div>
          <progress
            className="anx-progresso"
            max={envio.bytes}
            value={Math.min(envio.enviados, envio.bytes)}
            aria-label={`Envio de ${envio.nome}`}
            aria-valuetext={`${formatarTamanho(envio.enviados)} de ${formatarTamanho(envio.bytes)}`}
          />
          <p className="anx-texto-suave">{formatarTamanho(envio.enviados)} de {formatarTamanho(envio.bytes)}</p>
        </div>
      )}
      {envio.erro && <p id={`${id}-erro`} role="alert" className="anx-erro">{envio.erro.mensagem}</p>}
      <div className="anx-acoes">
        {envio.fase === 'erro' && envio.repetivel && <button type="button" className="anx-botao" data-principal="true" onClick={aoRepetir}>Repetir envio de {envio.nome}</button>}
        {envio.fase === 'erro' && <button type="button" className="anx-botao" onClick={aoDescartar}>Descartar {envio.nome}</button>}
        {(envio.fase === 'enviando' || envio.fase === 'na_fila') && <button type="button" className="anx-botao" onClick={envio.fase === 'enviando' ? aoCancelar : aoDescartar}>Cancelar envio de {envio.nome}</button>}
      </div>
    </li>
  );
}
