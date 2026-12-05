import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ServicoDeLeitura } from '../../services/anexosService';
import { paraErroDeAnexo } from '../../services/anexosService';
import type { AnexoDaVersao } from '../../types/anexo.types';
import { ehImagem, formatarTamanho, MENSAGENS_DE_ERRO, rotuloDoFormato } from '../../utils/anexos';
import './anexos.css';

// Leitura dos materiais de uma versão. Quem lê (aluno, psicólogo) só vê "indisponível" para o que não está liberado, sem
// link; o autor vê o estado real. PNG, JPEG e TXT podem ser exibidos; PDF só como download. Os bytes são buscados com a sessão
// (cabeçalho Authorization) e exibidos por URL local do navegador, nunca por endereço público.
export type Perspectiva = 'professor' | 'psicologo' | 'aluno';

export interface MateriaisDaVersaoProps {
  servico: ServicoDeLeitura;
  perspectiva: Perspectiva;
  // Nível do título da seção (padrão h3).
  nivelDoTitulo?: 2 | 3;
  titulo?: string;
}

export function MateriaisDaVersao({ servico, perspectiva, nivelDoTitulo = 3, titulo = 'Materiais e anexos' }: MateriaisDaVersaoProps) {
  const id = useId();
  const [itens, setItens] = useState<AnexoDaVersao[] | null>(null);
  const [erro, setErro] = useState('');
  const servicoRef = useRef(servico);
  servicoRef.current = servico;

  const carregar = useCallback(() => {
    setErro('');
    servicoRef.current
      .listar()
      .then(setItens)
      .catch(() => setErro('Não foi possível carregar os materiais. Tente de novo mais tarde.'));
  }, []);
  useEffect(() => carregar(), [carregar]);

  const Titulo = nivelDoTitulo === 2 ? 'h2' : 'h3';
  const leitor = perspectiva !== 'professor';
  const nao = (itens ?? []).filter((i) => i.estado !== 'liberado');
  const semAlt = (itens ?? []).filter((i) => ehImagem(i.mime) && !i.alternativo?.trim());

  return (
    <section className="anx" data-anexos={`leitura-${perspectiva}`} aria-labelledby={`${id}-titulo`}>
      <Titulo id={`${id}-titulo`} className="text-xl font-bold">{titulo}</Titulo>
      {erro && <p role="alert" className="anx-erro" style={{ marginTop: '0.5rem' }}>{erro}</p>}
      {!itens && !erro && <p role="status" className="anx-texto-suave" style={{ marginTop: '0.5rem' }}>Carregando materiais…</p>}
      {itens && itens.length === 0 && <p className="anx-texto-suave" style={{ marginTop: '0.5rem' }}>Nenhum material anexado.</p>}
      {perspectiva === 'professor' && itens && (nao.length > 0 || semAlt.length > 0) && (
        <p className="anx-aviso" style={{ marginTop: '0.5rem' }}>
          Para enviar à curadoria, todo arquivo precisa estar liberado e toda imagem precisa de texto alternativo.
          {nao.length > 0 && ` ${nao.length === 1 ? '1 arquivo ainda não está liberado' : `${nao.length} arquivos ainda não estão liberados`}: aguarde a verificação, corrija ou remova o item na edição da atividade.`}
          {semAlt.length > 0 && ` ${semAlt.length === 1 ? '1 imagem está sem texto alternativo.' : `${semAlt.length} imagens estão sem texto alternativo.`}`}
        </p>
      )}
      {itens && itens.length > 0 && (
        <ul className="anx-lista">
          {itens.map((i) => <ItemDeLeitura key={i.id} item={i} leitor={leitor} servico={servico} />)}
        </ul>
      )}
    </section>
  );
}

function ItemDeLeitura({ item, leitor, servico }: { item: AnexoDaVersao; leitor: boolean; servico: ServicoDeLeitura }) {
  const id = useId();
  const [indisponivelAgora, setIndisponivelAgora] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [imagemUrl, setImagemUrl] = useState('');
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const urlRef = useRef('');
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const liberado = item.estado === 'liberado' && !indisponivelAgora;
  // Quem só lê não distingue "em verificação" de "bloqueado": tudo vira "indisponível", sem motivo técnico.
  const estadoMostrado = liberado ? 'liberado' : leitor ? 'indisponivel' : item.estado === 'liberado' ? 'indisponivel' : item.estado;
  const rotulo = { liberado: 'Disponível', indisponivel: 'Indisponível', em_verificacao: 'Em verificação', bloqueado: 'Bloqueado' }[estadoMostrado];

  async function buscar(): Promise<Blob | undefined> {
    setOcupado(true);
    setErro('');
    try {
      return await servico.conteudo(item.id);
    } catch (e) {
      const a = await paraErroDeAnexo(e);
      if (a.codigo === 'ANEXO_INDISPONIVEL') setIndisponivelAgora(true);
      else setErro(`Não foi possível abrir ${item.nome}. ${MENSAGENS_DE_ERRO[a.codigo]}`);
      return undefined;
    } finally {
      setOcupado(false);
    }
  }

  async function alternar() {
    if (aberto) {
      setAberto(false);
      return;
    }
    const blob = await buscar();
    if (!blob) return;
    if (ehImagem(item.mime)) {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      setImagemUrl(urlRef.current);
    } else setTexto(await blob.text());
    setAberto(true);
  }

  async function baixarPdf() {
    const blob = await buscar();
    if (!blob) return;
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = item.nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <li className="anx-linha" data-estado={estadoMostrado} aria-labelledby={`${id}-nome`} aria-describedby={`${id}-estado${erro ? ` ${id}-erro` : ''}`}>
      <div className="anx-topo">
        <strong id={`${id}-nome`} className="anx-nome">{item.nome}</strong>
        <span className="anx-meta">{rotuloDoFormato(item.mime)} · {formatarTamanho(item.bytes)}</span>
      </div>
      <p id={`${id}-estado`}><span className="anx-selo" data-estado={estadoMostrado}><span aria-hidden="true">{liberado ? '✓' : '✕'}</span>{rotulo}</span></p>
      {!liberado && leitor && <p className="anx-texto-suave">Este material não está disponível no momento.</p>}
      {erro && <p id={`${id}-erro`} role="alert" className="anx-erro">{erro}</p>}
      {liberado && (
        <div className="anx-acoes">
          {item.mime === 'application/pdf' ? (
            <button type="button" className="anx-botao" onClick={() => void baixarPdf()} disabled={ocupado}>Baixar {item.nome}</button>
          ) : (
            <button type="button" className="anx-botao" aria-expanded={aberto} onClick={() => void alternar()} disabled={ocupado}>
              {aberto ? 'Ocultar' : ehImagem(item.mime) ? 'Ver imagem' : 'Ler texto'} {item.nome}
            </button>
          )}
        </div>
      )}
      {liberado && aberto && ehImagem(item.mime) && (
        <figure style={{ margin: 0 }}>
          <img className="anx-previa" src={imagemUrl} alt={item.alternativo?.trim() ?? ''} />
          {!item.alternativo?.trim() && <figcaption className="anx-texto-suave">Esta imagem não tem descrição.</figcaption>}
        </figure>
      )}
      {liberado && aberto && item.mime === 'text/plain' && (
        <pre className="anx-texto-previa" tabIndex={0} role="region" aria-label={`Conteúdo de ${item.nome}`}>{texto}</pre>
      )}
    </li>
  );
}
