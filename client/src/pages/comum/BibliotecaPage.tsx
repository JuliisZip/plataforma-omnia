import { useTituloPagina } from '../../hooks/useTituloPagina';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import type { AtividadeDetalhada } from '../../types/atividade.types';

const base = '/biblioteca';
const botao = 'min-h-11 rounded border px-3 py-2 font-semibold';
type Ficha = {
  id: string;
  titulo: string;
  descricao: string;
  disciplina: string;
  nivel: string;
  objetivos: string[];
  instrucoes: string[];
  credito: string;
  origem_publica: string;
  versao_numero: number;
  termos_aceitos: string;
  permite_copia_adaptacao: boolean;
  favorito: boolean;
  pode_retirar: boolean;
};

export function PublicarMaterial({ atividade }: { atividade: AtividadeDetalhada }) {
  const { usuario, escola, escolas } = useAuth();
  const origem = escolas.find((e) => e.id === escola)?.nome;
  const [credito, setCredito] = useState(usuario?.nome ?? '');
  const [copia, setCopia] = useState(false),
    [aceito, setAceito] = useState(false);
  const [termos, setTermos] = useState<{ leitura: string; adaptacao: string; versao: string }>();
  const [publicacao, setPublicacao] = useState<string | null>(null),
    [msg, setMsg] = useState(''),
    [ocupado, setOcupado] = useState(false);
  const chave = useRef(crypto.randomUUID());
  useEffect(() => {
    let ativa = true;
    Promise.all([api.get(base + '/termos'), api.get(base + '/minhas/' + atividade.versaoId)])
      .then(([t, p]) => {
        if (ativa) {
          setTermos(t.data);
          setPublicacao(p.data.id);
        }
      })
      .catch(() => {
        if (ativa) setMsg('Não foi possível carregar as condições de publicação. Atualize a página.');
      });
    return () => {
      ativa = false;
    };
  }, [atividade.versaoId]);
  async function alterar() {
    setOcupado(true);
    try {
      if (publicacao) {
        await api.delete(base + '/publicacoes/' + publicacao);
        setPublicacao(null);
        setAceito(false);
        chave.current = crypto.randomUUID();
        setMsg('Publicação retirada. As cópias anteriores foram preservadas.');
      } else {
        const r = await api.post(base + '/publicacoes', {
          versaoId: atividade.versaoId,
          chave: chave.current,
          credito,
          origem,
          permiteCopia: copia,
          termosVersao: termos?.versao,
          aceito,
        });
        setPublicacao(r.data.id);
        setMsg('Material publicado na biblioteca global.');
      }
    } catch {
      setMsg('Operação não confirmada. Atualize para conferir a situação.');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <details className="m-4 rounded border p-4">
      <summary className="cursor-pointer font-semibold">Compartilhamento na biblioteca global</summary>
      <p>
        Prévia pública: {atividade.titulo} · versão {atividade.numeroVersao} · {origem} ·{' '}
        {atividade.disciplina} · {atividade.nivelEnsino}
      </p>
      <p>{atividade.descricao}</p>
      <h3>Objetivos</h3>
      <ul>
        {atividade.objetivosAprendizagem.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ul>
      <h3>Instruções</h3>
      <ol>
        {atividade.instrucoesAplicacao.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ol>
      {!publicacao && (
        <fieldset disabled={ocupado} className="grid gap-3">
          <legend>Autorização de publicação</legend>
          <label>
            Crédito profissional público{' '}
            <input
              className="border"
              value={credito}
              maxLength={160}
              onChange={(e) => {
                setCredito(e.target.value);
                setAceito(false);
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={copia}
              onChange={(e) => {
                setCopia(e.target.checked);
                setAceito(false);
              }}
            />{' '}
            Permitir cópia e adaptação
          </label>
          <p>{copia ? termos?.adaptacao : termos?.leitura}</p>
          <label>
            <input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} /> Revisei a
            prévia, confirmei a ausência de dados de alunos e autorizo a divulgação global do conteúdo,
            crédito e instituição nos termos acima.
          </label>
        </fieldset>
      )}
      <button
        className={botao}
        disabled={ocupado || !termos || (!publicacao && (!aceito || !credito.trim() || !origem))}
        onClick={() => void alterar()}
      >
        {publicacao ? 'Retirar publicação' : 'Publicar versão'}
      </button>
      <p role="status">{msg}</p>
    </details>
  );
}

export function BibliotecaPage() {
  useTituloPagina('Biblioteca global');
  const { usuario, escola, escolas, escolher } = useAuth(),
    navigate = useNavigate();
  const [busca, setBusca] = useState(''),
    [nivel, setNivel] = useState(''),
    [disciplina, setDisciplina] = useState(''),
    [favoritos, setFavoritos] = useState(false);
  const [pagina, setPagina] = useState(1),
    [revisao, setRevisao] = useState(0),
    [lista, setLista] = useState<Ficha[]>([]),
    [erro, setErro] = useState(''),
    [carregando, setCarregando] = useState(false),
    [ocupado, setOcupado] = useState(false);
  const [externos,setExternos] = useState<{titulo:string;autor:string;fonte:string;url:string;descricao:string;condicoes:string}[]>([]);
  const [reformular,setReformular] = useState(false);
  const [minutos, setMinutos] = useState('30');
  const tentativa = useRef<{ id: string; minutos: string; chave: string } | null>(null);
  useEffect(() => {
    const control = new AbortController();
    setCarregando(true);
    setErro('');
    setLista([]);
    setExternos([]);
    setReformular(false);
    const filtros = {disciplina: disciplina || undefined, nivel: nivel || undefined, pagina};
    const timer = window.setTimeout(() => {
      const pedido = busca.trim()
        ? api.post(base + '/pesquisa', {...filtros, busca: busca.trim(), favoritos}, {signal:control.signal})
        : api.get(base + '/publicacoes', {signal:control.signal, params:{...filtros, favoritos:favoritos?'sim':undefined}});
      pedido.then(({data}) => {
        if (control.signal.aborted) return;
        if (Array.isArray(data)) setLista(data);
        else {
          setLista(data.internos);
          setExternos(data.externos);
          setReformular(data.estado === 'reformular');
        }
      })
      .catch(() => {
        if (!control.signal.aborted) setErro('Não foi possível consultar os materiais.');
      })
      .finally(() => {
        if (!control.signal.aborted) setCarregando(false);
      });
    }, busca.trim() ? 250 : 0);
    return () => { window.clearTimeout(timer); control.abort(); };
  }, [busca, nivel, disciplina, favoritos, pagina, revisao]);
  async function marcar(f: Ficha) {
    if (ocupado) return;
    setOcupado(true);
    try {
      await api[f.favorito ? 'delete' : 'put'](base + '/favoritos/' + f.id);
      setLista((itens) =>
        itens
          .map((item) => (item.id === f.id ? { ...item, favorito: !f.favorito } : item))
          .filter((item) => !favoritos || item.favorito),
      );
    } catch {
      setErro('Não foi possível atualizar o favorito.');
    } finally {
      setOcupado(false);
    }
  }
  async function copiar(f: Ficha) {
    setOcupado(true);
    try {
      if (tentativa.current?.id !== f.id || tentativa.current.minutos !== minutos)
        tentativa.current = { id: f.id, minutos, chave: crypto.randomUUID() };
      const r = await api.post(base + '/publicacoes/' + f.id + '/copias', {
        chave: tentativa.current.chave,
        minutos: Number(minutos),
      });
      tentativa.current = null;
      navigate('/professor/atividades/' + r.data.id);
    } catch {
      setErro('Não foi possível confirmar a cópia. Tente novamente ou atualize a biblioteca.');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <main className="mx-auto grid min-w-0 max-w-4xl break-words gap-4 p-4 text-gray-900">
      <h1 className="text-2xl font-bold">Biblioteca global</h1>
      <p>Estude gratuitamente. A leitura não registra resposta nem progresso escolar.</p>
      {usuario?.perfil === 'professor' && escolas.length > 1 && (
        <label>
          Instituição para criar cópias{' '}
          <select value={escola ?? ''} onChange={(e) => escolher(e.target.value)}>
            <option value="" disabled>
              Selecionar
            </option>
            {escolas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Pesquisar material{' '}
        <input
          className="max-w-full border"
          maxLength={200}
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setPagina(1);
          }}
        />
      </label>
      <label>
        Disciplina{' '}
        <input
          className="max-w-full border"
          value={disciplina}
          onChange={(e) => {
            setDisciplina(e.target.value);
            setPagina(1);
          }}
        />
      </label>
      <label>
        Nível de ensino{' '}
        <input
          className="max-w-full border"
          value={nivel}
          onChange={(e) => {
            setNivel(e.target.value);
            setPagina(1);
          }}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={favoritos}
          onChange={(e) => {
            setFavoritos(e.target.checked);
            setPagina(1);
          }}
        />{' '}
        Somente meus favoritos
      </label>
      {usuario?.perfil === 'professor' && escola && (
        <label>
          Duração da adaptação em minutos{' '}
          <input
            type="number"
            className="w-20 border"
            min={1}
            max={1440}
            value={minutos}
            onChange={(e) => setMinutos(e.target.value)}
          />
        </label>
      )}
      <p role="status">
        {carregando
          ? 'Buscando materiais…'
          : erro || (reformular ? 'Informe um tema educacional mais específico.' : externos.length ? 'Referências externas encontradas no catálogo local.' : !lista.length ? 'Nenhum material encontrado.' : 'Página ' + pagina)}
      </p>
      {erro && (
        <button className={botao} onClick={() => setRevisao((v) => v + 1)}>
          Atualizar biblioteca
        </button>
      )}
      {externos.map(f => <article key={f.url} className="grid gap-2 rounded border p-4">
        <h2 className="text-xl font-semibold">{f.titulo}</h2>
        <p>Referência externa · {f.fonte} · {f.autor}</p><p>{f.descricao}</p>
        <p>Referência externa, sem validação pela curadoria do Omnia. {f.condicoes}</p>
        <a href={f.url} referrerPolicy="no-referrer" rel="noreferrer" className="underline">Consultar na fonte: {f.url}</a>
      </article>)}
      {lista.map((f) => (
        <article key={f.id} className="grid gap-2 rounded border p-4">
          <h2 className="text-xl font-semibold">{f.titulo}</h2>
          <p>
            {f.credito} · {f.origem_publica} · versão {f.versao_numero}
          </p>
          <p>
            {f.disciplina} · {f.nivel}
          </p>
          <details>
            <summary className="cursor-pointer">Estudar material</summary>
            <p>{f.descricao}</p>
            <h3>Objetivos</h3>
            <ul>
              {f.objetivos.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ul>
            <h3>Instruções</h3>
            <ol>
              {f.instrucoes.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ol>
            <p>{f.termos_aceitos}</p>
          </details>
          <button
            className={botao}
            aria-pressed={f.favorito}
            aria-disabled={ocupado || undefined}
            onClick={() => void marcar(f)}
          >
            Favorito
          </button>
          {f.pode_retirar && (
            <details>
              <summary>Retirar este material</summary>
              <p>Novas leituras e cópias serão encerradas. As cópias já autorizadas serão preservadas.</p>
              <button
                className={botao}
                disabled={ocupado}
                onClick={async () => {
                  setOcupado(true);
                  try {
                    await api.delete(base + '/publicacoes/' + f.id);
                    setRevisao((v) => v + 1);
                  } catch {
                    setErro('Não foi possível confirmar a retirada.');
                  } finally {
                    setOcupado(false);
                  }
                }}
              >
                Confirmar retirada
              </button>
            </details>
          )}
          {usuario?.perfil === 'professor' && escola && f.permite_copia_adaptacao && (
            <button
              className={botao}
              disabled={ocupado || Number(minutos) < 1 || Number(minutos) > 1440}
              onClick={() => void copiar(f)}
            >
              Criar rascunho em {escolas.find((e) => e.id === escola)?.nome}
            </button>
          )}
        </article>
      ))}
      <div>
        <button className={botao} disabled={pagina === 1} onClick={() => setPagina((p) => p - 1)}>
          Página anterior
        </button>{' '}
        <button className={botao} disabled={lista.length < 20} onClick={() => setPagina((p) => p + 1)}>
          Próxima página
        </button>
      </div>
    </main>
  );
}
