import { useEffect, useState } from 'react';
import api from '../../services/api';

type Pedido = {usuarioId: string; criadaEm: string; usuario: {nome: string; email: string; perfil: string}};
export function SolicitacoesAcesso() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [revisao, setRevisao] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [motivos, setMotivos] = useState<Record<string,string>>({});
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setCarregando(true);
    setErro('');
    api.get<{data: Pedido[]}>('/gestao/solicitacoes-acesso', {signal: controller.signal}).then(r => setPedidos(r.data.data)).catch(() => {
      if (!controller.signal.aborted) setErro('Não foi possível carregar as solicitações.');
    }).finally(() => { if (!controller.signal.aborted) setCarregando(false); });
    return () => controller.abort();
  }, [revisao]);
  async function decidir(id: string, decisao: 'aprovar' | 'recusar') {
    if (enviando || (motivos[id] ?? '').trim().length < 3) return;
    setEnviando(true); setErro(''); setMensagem('');
    try {
      await api.patch(`/gestao/solicitacoes-acesso/${id}`, {decisao, motivo: motivos[id].trim()});
      setPedidos(p => p.filter(v => v.usuarioId !== id));
      setMensagem(decisao === 'aprovar' ? 'Acesso aprovado.' : 'Solicitação recusada.');
    } catch { setErro('Não foi possível registrar a decisão. Atualize a lista e tente novamente.'); }
    finally { setEnviando(false); }
  }
  return <section className="grid gap-3 rounded-lg border border-gray-200 p-4" aria-labelledby="titulo-solicitacoes">
    <h2 id="titulo-solicitacoes" className="text-xl font-semibold">Solicitações de acesso</h2>
    <p className="text-sm text-gray-600">Revise a identidade e o vínculo profissional antes de aprovar.</p>
    <button type="button" className="min-h-11 rounded border px-3 py-2" disabled={carregando || enviando} onClick={() => setRevisao(v => v+1)}>Atualizar solicitações</button>
    {erro && <p role="alert" className="text-red-700">{erro}</p>}
    <p role="status">{carregando ? 'Carregando solicitações…' : mensagem || (!pedidos.length && !erro ? 'Nenhuma solicitação pendente.' : '')}</p>
    {!carregando && pedidos.map(p => <article key={p.usuarioId} className="grid gap-2 rounded border p-3">
      <h3 className="font-semibold">{p.usuario.nome}</h3>
      <p className="break-words text-sm">{p.usuario.email} · {p.usuario.perfil === 'professor' ? 'Professor' : 'Psicólogo'}</p>
      <label className="grid gap-1">Motivo da decisão<input className="min-h-11 rounded border bg-white p-2" value={motivos[p.usuarioId] ?? ''} onChange={e => setMotivos(m => ({...m, [p.usuarioId]: e.target.value}))} maxLength={500} disabled={enviando} /></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-11 rounded bg-indigo-700 px-3 py-2 text-white disabled:opacity-50" disabled={enviando || (motivos[p.usuarioId] ?? '').trim().length < 3} onClick={() => void decidir(p.usuarioId,'aprovar')}>Aprovar</button>
        <button type="button" className="min-h-11 rounded border px-3 py-2 disabled:opacity-50" disabled={enviando || (motivos[p.usuarioId] ?? '').trim().length < 3} onClick={() => void decidir(p.usuarioId,'recusar')}>Recusar</button>
      </div>
    </article>)}
  </section>;
}
