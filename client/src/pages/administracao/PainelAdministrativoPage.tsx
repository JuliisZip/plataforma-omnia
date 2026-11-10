import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useTituloPagina } from '../../hooks/useTituloPagina';
import {
  aprovarSolicitacaoAcesso,
  getSolicitacoesAcesso,
  recusarSolicitacaoAcesso,
  type PerfilSolicitacao,
  type SolicitacaoAcesso,
  type StatusSolicitacao,
} from '../../services/solicitacaoAcessoService';

type FiltroStatus = 'todas' | StatusSolicitacao;
type FiltroPerfil = 'todos' | PerfilSolicitacao;

const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2';
const CLASSE_CONTROLE = `min-h-11 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 ${FOCO}`;

const ROTULOS_STATUS: Record<StatusSolicitacao, string> = {
  pendente: 'Aguardando análise',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
};

const CLASSES_STATUS: Record<StatusSolicitacao, string> = {
  pendente: 'border-amber-200 bg-amber-50 text-amber-800',
  aprovada: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  recusada: 'border-gray-200 bg-gray-100 text-gray-700',
};

function formatarData(valor: string): string {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data);
}

function obterMensagemErro(erro: unknown): string {
  if (axios.isAxiosError(erro)) {
    if (erro.response?.status === 401 || erro.response?.status === 403) {
      return 'Seu acesso não permite consultar ou alterar solicitações. Entre com uma conta de administrador.';
    }
    if (erro.response?.status === 404) {
      return 'A gestão de solicitações ainda não está disponível na API. É necessário integrar os endpoints administrativos.';
    }
    if (erro.response?.status === 409) {
      return 'Esta solicitação já foi analisada. Atualize a lista para consultar o status atual.';
    }
  }
  return 'Não foi possível conectar à gestão de solicitações. Verifique a API e tente novamente.';
}

/** Usa o layout interno da Omnia (HeaderSistema e FooterSistema já vêm da rota). */
export function PainelAdministrativoPage() {
  useTituloPagina('Painel Administrativo');

  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoAcesso[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroConsulta, setErroConsulta] = useState('');
  const [erroAcao, setErroAcao] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('pendente');
  const [filtroPerfil, setFiltroPerfil] = useState<FiltroPerfil>('todos');
  const [busca, setBusca] = useState('');
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [recusandoId, setRecusandoId] = useState<string | null>(null);
  const [motivoRecusa, setMotivoRecusa] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroConsulta('');
    try {
      const resultado = await getSolicitacoesAcesso();
      setSolicitacoes(resultado);
    } catch (erro) {
      setSolicitacoes([]);
      setErroConsulta(obterMensagemErro(erro));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const resumo = useMemo(() => ({
    pendente: solicitacoes.filter((item) => item.status === 'pendente').length,
    aprovada: solicitacoes.filter((item) => item.status === 'aprovada').length,
    recusada: solicitacoes.filter((item) => item.status === 'recusada').length,
  }), [solicitacoes]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    return solicitacoes.filter((item) =>
      (filtroStatus === 'todas' || item.status === filtroStatus) &&
      (filtroPerfil === 'todos' || item.perfil === filtroPerfil) &&
      (!termo || `${item.nome} ${item.email}`.toLocaleLowerCase('pt-BR').includes(termo))
    );
  }, [busca, filtroPerfil, filtroStatus, solicitacoes]);

  async function aprovar(item: SolicitacaoAcesso) {
    if (processandoId || item.status !== 'pendente') return;
    if (!window.confirm(`Aprovar o acesso de ${item.nome} como ${item.perfil === 'professor' ? 'Professor' : 'Psicólogo'}?`)) return;
    setProcessandoId(item.id);
    setErroAcao('');
    setMensagem('');
    try {
      await aprovarSolicitacaoAcesso(item.id);
      setSolicitacoes((anteriores) => anteriores.map((atual) => atual.id === item.id ? { ...atual, status: 'aprovada' } : atual));
      setMensagem(`A solicitação de ${item.nome} foi aprovada.`);
    } catch (erro) {
      setErroAcao(obterMensagemErro(erro));
    } finally {
      setProcessandoId(null);
    }
  }

  async function confirmarRecusa(item: SolicitacaoAcesso) {
    if (processandoId || item.status !== 'pendente') return;
    const motivo = motivoRecusa.trim();
    if (motivo.length < 5) {
      setErroAcao('Informe um motivo com pelo menos 5 caracteres.');
      return;
    }
    setProcessandoId(item.id);
    setErroAcao('');
    setMensagem('');
    try {
      await recusarSolicitacaoAcesso(item.id, motivo);
      setSolicitacoes((anteriores) => anteriores.map((atual) => atual.id === item.id ? { ...atual, status: 'recusada', motivoRecusa: motivo } : atual));
      setRecusandoId(null);
      setMotivoRecusa('');
      setMensagem(`A solicitação de ${item.nome} foi recusada.`);
    } catch (erro) {
      setErroAcao(obterMensagemErro(erro));
    } finally {
      setProcessandoId(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 text-gray-900 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-indigo-700">Administração · Omnia</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Painel administrativo</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600 sm:text-base">
            Analise solicitações de professores e psicólogos e gerencie a liberação de acesso à plataforma.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setMensagem(''); setErroAcao(''); void carregar(); }}
          disabled={carregando || processandoId !== null}
          className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 ${FOCO}`}
        >
          Atualizar solicitações
        </button>
      </header>

      <section className="mt-8 grid gap-4 sm:grid-cols-3" aria-label="Resumo de solicitações">
        {([
          { chave: 'pendente', rotulo: 'Aguardando análise', descricao: 'Solicitações a revisar' },
          { chave: 'aprovada', rotulo: 'Aprovadas', descricao: 'Acessos autorizados' },
          { chave: 'recusada', rotulo: 'Recusadas', descricao: 'Solicitações não autorizadas' },
        ] as const).map((card) => (
          <div key={card.chave} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-600">{card.rotulo}</p>
            <p className="mt-2 text-3xl font-bold text-gray-900" aria-label={`${card.rotulo}: ${erroConsulta ? 'indisponível' : resumo[card.chave]}`}>
              {erroConsulta || carregando ? '—' : resumo[card.chave]}
            </p>
            <p className="mt-1 text-xs text-gray-500">{card.descricao}</p>
          </div>
        ))}
      </section>

      <section className="mt-8 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm" aria-labelledby="titulo-solicitacoes">
        <div className="border-b border-gray-200 p-5 sm:p-6">
          <h2 id="titulo-solicitacoes" className="text-xl font-bold text-gray-900">Solicitações de acesso</h2>
          <p className="mt-1 text-sm text-gray-600">Consulte pedidos recebidos e registre sua decisão.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_175px]">
            <div>
              <label htmlFor="pesquisa-solicitacao" className="mb-1 block text-xs font-semibold text-gray-700">Buscar nome ou e-mail</label>
              <input id="pesquisa-solicitacao" type="search" value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Pesquisar solicitação" className={`w-full ${CLASSE_CONTROLE}`} />
            </div>
            <div>
              <label htmlFor="filtro-status" className="mb-1 block text-xs font-semibold text-gray-700">Situação</label>
              <select id="filtro-status" value={filtroStatus} onChange={(event) => setFiltroStatus(event.target.value as FiltroStatus)} className={`w-full ${CLASSE_CONTROLE}`}>
                <option value="pendente">Aguardando análise</option>
                <option value="todas">Todas</option>
                <option value="aprovada">Aprovadas</option>
                <option value="recusada">Recusadas</option>
              </select>
            </div>
            <div>
              <label htmlFor="filtro-perfil" className="mb-1 block text-xs font-semibold text-gray-700">Perfil</label>
              <select id="filtro-perfil" value={filtroPerfil} onChange={(event) => setFiltroPerfil(event.target.value as FiltroPerfil)} className={`w-full ${CLASSE_CONTROLE}`}>
                <option value="todos">Todos os perfis</option>
                <option value="professor">Professor</option>
                <option value="psicologo">Psicólogo</option>
              </select>
            </div>
          </div>
        </div>

        <div aria-live="polite" className="px-5 pt-4 sm:px-6">
          {mensagem && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{mensagem}</p>}
          {erroAcao && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erroAcao}</p>}
        </div>

        {carregando ? (
          <p role="status" className="px-6 py-12 text-center text-sm text-gray-600">Carregando solicitações…</p>
        ) : erroConsulta ? (
          <div className="px-6 py-12 text-center">
            <p role="alert" className="text-sm font-medium text-red-700">{erroConsulta}</p>
            <button type="button" onClick={() => void carregar()} className={`mt-4 min-h-11 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 ${FOCO}`}>Tentar novamente</button>
          </div>
        ) : filtradas.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-base font-semibold text-gray-900">Nenhuma solicitação encontrada</p>
            <p className="mt-2 text-sm text-gray-600">Altere os filtros ou aguarde novos pedidos de acesso.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-200">
            {filtradas.map((item) => (
              <li key={item.id} className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words text-base font-semibold text-gray-900">{item.nome}</h3>
                      <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${CLASSES_STATUS[item.status]}`}>{ROTULOS_STATUS[item.status]}</span>
                    </div>
                    <p className="mt-1 break-all text-sm text-gray-600">{item.email}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                      <span>Perfil: <strong className="text-gray-700">{item.perfil === 'psicologo' ? 'Psicólogo' : 'Professor'}</strong></span>
                      <span>Solicitado em: {formatarData(item.criadoEm)}</span>
                    </div>
                    {item.status === 'recusada' && item.motivoRecusa && <p className="mt-3 rounded-md bg-gray-50 p-3 text-sm text-gray-600">Motivo da recusa: {item.motivoRecusa}</p>}
                  </div>
                  {item.status === 'pendente' && (
                    <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                      <button type="button" onClick={() => void aprovar(item)} disabled={processandoId !== null} className={`min-h-11 flex-1 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:flex-none ${FOCO}`}>{processandoId === item.id ? 'Processando…' : 'Aprovar'}</button>
                      <button type="button" onClick={() => { setRecusandoId(item.id); setMotivoRecusa(''); setErroAcao(''); setMensagem(''); }} disabled={processandoId !== null} className={`min-h-11 flex-1 rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 sm:flex-none ${FOCO}`}>Recusar</button>
                    </div>
                  )}
                </div>
                {item.status === 'pendente' && recusandoId === item.id && (
                  <form className="mt-5 rounded-lg border border-gray-200 bg-gray-50 p-4" onSubmit={(event) => { event.preventDefault(); void confirmarRecusa(item); }}>
                    <label htmlFor={`motivo-${item.id}`} className="block text-sm font-semibold text-gray-900">Motivo da recusa</label>
                    <p className="mt-1 text-xs text-gray-600">Registre uma justificativa para o histórico administrativo.</p>
                    <textarea id={`motivo-${item.id}`} required minLength={5} maxLength={1000} value={motivoRecusa} onChange={(event) => setMotivoRecusa(event.target.value)} disabled={processandoId !== null} rows={3} className={`mt-3 block w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 ${FOCO}`} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="submit" disabled={processandoId !== null || motivoRecusa.trim().length < 5} className={`min-h-11 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 ${FOCO}`}>Confirmar recusa</button>
                      <button type="button" onClick={() => { setRecusandoId(null); setMotivoRecusa(''); setErroAcao(''); }} disabled={processandoId !== null} className={`min-h-11 rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-700 hover:bg-gray-100 ${FOCO}`}>Cancelar</button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
