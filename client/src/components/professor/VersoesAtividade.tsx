import { useState } from 'react';
import { getVersoesAtividade } from '../../services/atividadeService';
import type { AtividadeDetalhada } from '../../types/atividade.types';
export function VersoesAtividade({ id }: { id: string }) {
  const [versoes, setVersoes] = useState<AtividadeDetalhada[]>([]);
  const [erro, setErro] = useState('');
  async function carregar() { try { setVersoes(await getVersoesAtividade(id)); setErro(''); } catch { setErro('Não foi possível carregar o histórico.'); } }
  return <section className="border-b bg-white p-6"><button type="button" onClick={() => void carregar()} className="min-h-11 rounded border px-4">Consultar versões</button>
    {erro && <p role="alert">{erro}</p>}
    {versoes.map(v => <details key={v.versaoId} className="mt-3 rounded border p-3"><summary>Versão {v.numeroVersao} — {v.status} — {v.titulo}</summary><p className="mt-2 whitespace-pre-wrap">{v.descricao}</p><h3 className="mt-3 font-bold">Objetivos</h3><ul>{v.objetivosAprendizagem.map((s,i) => <li key={i}>{s}</li>)}</ul><h3 className="mt-3 font-bold">Instruções</h3><ol>{v.instrucoesAplicacao.map((s,i) => <li key={i}>{s}</li>)}</ol></details>)}
  </section>;
}
