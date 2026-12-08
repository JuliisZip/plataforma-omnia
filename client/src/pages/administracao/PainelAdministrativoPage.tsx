import { SolicitacoesAcesso } from "../../components/shared/SolicitacoesAcesso";
import { useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import api from '../../services/api';
import { useTituloPagina } from '../../hooks/useTituloPagina';

type Profissional = { id: string; nome: string };
type Versao = { id:string; titulo:string; numero:number; enviadaEm:string|null; esperada:string|null; revisor:Profissional|null };
const controle = 'min-h-11 max-w-full rounded border px-3 py-2';
const statusHttp = (e:unknown) => isAxiosError(e) ? e.response?.status : undefined;

export function PainelAdministrativoPage() {
  useTituloPagina('Painel administrativo');
  const [fila,setFila] = useState<Versao[]>([]);
  const [equipe,setEquipe] = useState<Profissional[]>([]);
  const [edicao,setEdicao] = useState<Versao|null>(null);
  const [destino,setDestino] = useState('');
  const [motivo,setMotivo] = useState('');
  const [mensagem,setMensagem] = useState('');
  const [erro,setErro] = useState('');
  const [carregando,setCarregando] = useState(true);
  const [enviando,setEnviando] = useState(false);
  const [revisao,setRevisao] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const seletor = useRef<HTMLSelectElement>(null);
  const envio = useRef<AbortController|null>(null);
  useEffect(() => () => envio.current?.abort(), []);
  useEffect(() => { if (edicao) seletor.current?.focus(); }, [edicao]);
  useEffect(() => {
    const c = new AbortController();
    setCarregando(true);
    setFila([]); setEquipe([]);
    Promise.all([api.get('/gestao/versoes-pendentes',{signal:c.signal}),api.get('/gestao/psicologos-elegiveis',{signal:c.signal})])
      .then(([v,p]) => { if (!c.signal.aborted) { setFila(v.data.data); setEquipe(p.data.data); } })
      .catch(e => { if (!c.signal.aborted) setErro([401,403].includes(statusHttp(e) ?? 0)
        ? 'Você perdeu o acesso a esta instituição.' : 'Não foi possível carregar a fila.'); })
      .finally(() => { if (!c.signal.aborted) setCarregando(false); });
    return () => c.abort();
  }, [revisao]);
  function fechar() { setEdicao(null); setDestino(''); setMotivo(''); titulo.current?.focus(); }
  async function confirmar(e:React.FormEvent) {
    e.preventDefault();
    if (!edicao || !destino || motivo.trim().length < 3 || envio.current) return;
    const c=new AbortController();
    envio.current=c; setEnviando(true); setErro(''); setMensagem('');
    try {
      await api.put('/gestao/versoes/'+edicao.id+'/designacao',{vinculoId:destino,motivo:motivo.trim(),esperada:edicao.esperada},{signal:c.signal});
      if (!c.signal.aborted) setMensagem('Designação confirmada.');
    } catch (e) {
      if (c.signal.aborted) return;
      const status = statusHttp(e);
      setErro(status===409 ? 'A designação mudou. Confira a fila e confirme novamente se desejar alterar.'
        : status===404 ? 'Versão ou profissional indisponível para alteração.'
        : status===401 || status===403 ? 'Você perdeu a autorização para esta operação.'
        : 'Não foi possível confirmar a operação. Confira a fila atualizada.');
    } finally {
      if (!c.signal.aborted) { fechar(); setFila([]); setEquipe([]); setEnviando(false); setRevisao(v=>v+1); }
      envio.current=null;
    }
  }
  return <main className="mx-auto grid grid-cols-1 min-w-0 max-w-4xl gap-4 break-words p-4">
    <h1 tabIndex={-1} ref={titulo} className="text-2xl font-bold">Painel administrativo</h1>
    <SolicitacoesAcesso />
    <h2 className="text-xl font-semibold">Designações de curadoria</h2>
    <p role="status">{carregando ? 'Carregando fila…' : mensagem || (!fila.length && !erro ? 'Nenhuma versão em análise.' : '')}</p>
    {erro && <p role="alert">{erro}</p>}
    {!carregando && !edicao && <button className={controle} onClick={()=>{setErro('');setMensagem('');setRevisao(v=>v+1);}}>Atualizar fila</button>}
    {fila.map(v=><article key={v.id} className="grid grid-cols-1 min-w-0 gap-2 rounded border p-4">
      <h3 className="font-semibold">{v.titulo}</h3>
      <p>Versão {v.numero} · Em análise{v.enviadaEm && ' · Enviada em '+new Date(v.enviadaEm).toLocaleDateString('pt-BR')}</p>
      <p>{v.revisor ? 'Revisor atual: '+v.revisor.nome : 'Sem revisor'}</p>
      {edicao?.id===v.id ? <form className="grid gap-3" onSubmit={confirmar}>
        <label className="grid grid-cols-1 min-w-0">Psicólogo elegível <select ref={seletor} className={controle + " w-full min-w-0"} value={destino} onChange={e=>setDestino(e.target.value)} required disabled={enviando}>
          <option value="">Selecione</option>{equipe.filter(p=>p.id!==v.revisor?.id).map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}
        </select></label>
        <label className="grid min-w-0">Motivo da designação <input className={controle} value={motivo} maxLength={500} disabled={enviando} required onChange={e=>setMotivo(e.target.value)}/></label>
        <button className={controle} disabled={enviando || !destino || motivo.trim().length<3}>Confirmar designação</button>
        <button type="button" className={controle} disabled={enviando} onClick={fechar}>Cancelar</button>
      </form> : equipe.some(p=>p.id!==v.revisor?.id) ? <button className={controle} disabled={!!edicao} onClick={()=>{setErro('');setMensagem('');setEdicao(v);}}>{v.revisor?'Substituir revisor':'Designar revisor'}</button>
       : <p>Indisponível para alteração: nenhum outro psicólogo elegível.</p>}
    </article>)}
  </main>;
}
