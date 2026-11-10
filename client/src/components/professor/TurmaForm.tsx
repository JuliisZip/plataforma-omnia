import { useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { criarTurma, editarTurma } from '../../services/turmaService';
import type { Turma } from '../../types/turma.types';

// Formulário compartilhado. O responsável é definido pela sessão na API.
export function TurmaForm({ turma, onSaved, onCancel }: { turma?: Turma; onSaved(): Promise<void>; onCancel(): void }) {
  const [nome, setNome] = useState(turma?.nome ?? '');
  const [serie, setSerie] = useState(turma?.serie ?? '');
  const [anoLetivo, setAnoLetivo] = useState(turma?.anoLetivo ?? new Date().getFullYear());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  async function salvar(event: FormEvent) {
    event.preventDefault(); setSalvando(true); setErro('');
    try {
      const dados = { nome: nome.trim(), serie: serie.trim(), anoLetivo };
      if (turma) await editarTurma(turma.id, dados); else await criarTurma(dados);
      await onSaved();
    } catch (error) {
      setErro(axios.isAxiosError(error) && error.response?.status === 409 ? 'Você já possui uma turma com esse nome neste ano letivo.' : 'Não foi possível salvar a turma. Verifique os dados e tente novamente.');
    } finally { setSalvando(false); }
  }
  return <section className="mt-6 rounded-xl border bg-white p-6" aria-labelledby="turma-form-titulo">
    <h2 id="turma-form-titulo" className="mb-4 text-xl font-bold">{turma ? 'Editar turma' : 'Nova turma'}</h2>
    <form onSubmit={salvar} className="space-y-4" aria-busy={salvando}>
      <div><label htmlFor="turma-nome" className="block font-medium">Nome da turma</label><input id="turma-nome" required maxLength={120} value={nome} onChange={e => setNome(e.target.value)} className="mt-1 w-full rounded border p-3" /></div>
      <div><label htmlFor="turma-serie" className="block font-medium">Série</label><input id="turma-serie" required maxLength={80} value={serie} onChange={e => setSerie(e.target.value)} className="mt-1 w-full rounded border p-3" /></div>
      <div><label htmlFor="turma-ano" className="block font-medium">Ano letivo</label><input id="turma-ano" type="number" required min={2000} max={2100} value={anoLetivo} onChange={e => setAnoLetivo(Number(e.target.value))} className="mt-1 w-full rounded border p-3" /></div>
      {erro && <p role="alert" className="text-red-700">{erro}</p>}
      <div className="flex gap-3"><button disabled={salvando} className="min-h-11 rounded bg-indigo-700 px-4 text-white disabled:opacity-60">{salvando ? 'Salvando…' : 'Salvar turma'}</button><button type="button" disabled={salvando} onClick={onCancel} className="min-h-11 rounded border px-4">Cancelar</button></div>
    </form>
  </section>;
}
