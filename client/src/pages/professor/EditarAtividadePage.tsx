import { useTituloPagina } from '../../hooks/useTituloPagina';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { editarAtividade, getAtividadeById } from '../../services/atividadeService';
import type { AtividadeDetalhada, Atipicidade } from '../../types/atividade.types';
import { anexosHabilitados } from '../../config/anexosUi';
import { EditorDeAnexos } from '../../components/anexos/EditorDeAnexos';
import { MateriaisDaVersao } from '../../components/anexos/MateriaisDaVersao';
import { leituraDaVersao } from '../../services/anexosService';

export function EditarAtividadePage() {
  useTituloPagina('Editar atividade');
  const { id } = useParams(); const navigate = useNavigate();
  const [atividade, setAtividade] = useState<AtividadeDetalhada | null>(null);
  const [erro, setErro] = useState(''); const [salvando, setSalvando] = useState(false);
  // Anexos (fase 4, desligados por padrão): versão que recebe os envios e se há transferência em andamento.
  const comAnexos = anexosHabilitados();
  const [versaoDosAnexos, setVersaoDosAnexos] = useState<string | null>(null);
  const [transferindo, setTransferindo] = useState(false);
  useEffect(() => { if (id) void getAtividadeById(id).then(a => { setAtividade(a); setVersaoDosAnexos(a.versaoId ?? null); }).catch(() => setErro('Não foi possível carregar a atividade.')); }, [id]);
  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!atividade?.versaoId || !id || transferindo) return;
    const form = new FormData(e.currentTarget);
    const value = (key: string) => String(form.get(key) ?? '').trim();
    const lines = (key: string) => value(key).split('\n').map(s => s.trim()).filter(Boolean);
    setSalvando(true); setErro('');
    try {
      await editarAtividade(id, (comAnexos && versaoDosAnexos) || atividade.versaoId, { titulo: value('titulo'), disciplina: value('disciplina'), nivelEnsino: value('nivelEnsino'),
        tempoEstimadoMinutos: Number(value('tempo')), atipicidade: value('atipicidade') as Atipicidade, descricao: value('descricao'),
        objetivosAprendizagem: lines('objetivos'), instrucoesAplicacao: lines('instrucoes'), adaptacoesPropostas: lines('adaptacoes') });
      navigate(`/professor/atividades/${id}`);
    } catch (error) { setErro(axios.isAxiosError(error) && error.response?.status === 409 ? 'A atividade mudou. Recarregue antes de editar.' : 'Não foi possível salvar. Confira os campos.'); }
    finally { setSalvando(false); }
  }
  return <main className="mx-auto max-w-3xl p-6">
    <Link to={`/professor/atividades/${id}`} className="text-indigo-700 underline">Voltar à atividade</Link>
    <h1 className="my-4 text-2xl font-bold">Editar atividade</h1>
    <p className="mb-4">Salvar cria uma nova versão em rascunho. Pareceres anteriores permanecem no histórico.</p>
    {erro && <p role="alert" className="mb-4 text-red-700">{erro}</p>}
    {!atividade && !erro && <p role="status">Carregando…</p>}
    {atividade && !['rascunho','validada','recusada'].includes(atividade.status) && <p>Esta versão não pode ser editada neste estado.</p>}
    {atividade && ['rascunho','validada','recusada'].includes(atividade.status) && <form onSubmit={salvar} className="space-y-4 rounded-xl border bg-white p-6">
      {(['titulo','disciplina','nivelEnsino'] as const).map((key, i) => <label key={key} className="block">{['Título','Disciplina','Nível de ensino'][i]}<input name={key} defaultValue={atividade[key]} maxLength={[200,100,80][i]} required className="mt-1 block w-full rounded border p-3" /></label>)}
      <label className="block">Tempo estimado (minutos)<input name="tempo" type="number" min={1} max={1440} defaultValue={atividade.tempoEstimadoMinutos} required className="block w-full rounded border p-3" /></label>
      <label className="block">Perfil de adaptação<select name="atipicidade" defaultValue={atividade.atipicidade} className="block w-full rounded border p-3">{['geral','tdah','tea','dislexia'].map(v => <option key={v}>{v}</option>)}</select></label>
      <label className="block">Descrição<textarea name="descricao" maxLength={4000} defaultValue={atividade.descricao} required className="block w-full rounded border p-3" /></label>
      <label className="block">Objetivos (um por linha)<textarea name="objetivos" defaultValue={atividade.objetivosAprendizagem.join('\n')} required className="block w-full rounded border p-3" /></label>
      <label className="block">Instruções (uma por linha)<textarea name="instrucoes" defaultValue={atividade.instrucoesAplicacao.join('\n')} required className="block w-full rounded border p-3" /></label>
      <label className="block">Adaptações (uma por linha)<textarea name="adaptacoes" defaultValue={atividade.adaptacoesPropostas?.join('\n')} className="block w-full rounded border p-3" /></label>
      {comAnexos && atividade.status === 'rascunho' && versaoDosAnexos && (
        <EditorDeAnexos versaoId={versaoDosAnexos} aoMudarVersao={setVersaoDosAnexos} aoMudarTransferencia={setTransferindo} />
      )}
      {comAnexos && atividade.status !== 'rascunho' && atividade.versaoId && (
        <div>
          <MateriaisDaVersao servico={leituraDaVersao(atividade.versaoId)} perspectiva="professor" />
          <p className="mt-2 text-sm">Os arquivos desta versão passam para a nova versão ao salvar. Para adicionar ou remover arquivos, salve a nova versão e edite o rascunho.</p>
        </div>
      )}
      <button disabled={salvando || transferindo} aria-describedby={transferindo ? 'motivo-salvar' : undefined} className="min-h-11 rounded bg-indigo-700 px-5 text-white disabled:opacity-60">{salvando ? 'Salvando…' : 'Salvar nova versão'}</button>
      {transferindo && <p id="motivo-salvar" className="text-sm">Salvar fica indisponível enquanto os arquivos são enviados. Aguarde o fim do envio.</p>}
    </form>}
  </main>;
}
