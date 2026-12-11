import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';

type Atividade = {
  aplicacaoId: string;
  titulo: string;
  disciplina: string;
  aplicadaEm: string;
  dataInicio: string;
  dataEncerramento: string;
  status: 'pendente' | 'em_andamento' | 'concluida';
  concluidaEm: string | null;
};
type Resumo = { recebidas: number; emAndamento: number; concluidas: number; atividades: Atividade[] };
const formatoData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

export function ResumoAtividadesAluno(props: { turmaId: string; alunoId: string }) {
  const { usuario, escola } = useAuth();
  if (!usuario || !escola) return null;
  // Descarta o histórico ao trocar de sessão, instituição, turma ou aluno.
  return <Resumo key={`${usuario.id}:${escola}:${props.turmaId}:${props.alunoId}`} {...props} />;
}

function Resumo({ turmaId, alunoId }: { turmaId: string; alunoId: string }) {
  const [dados, setDados] = useState<Resumo | null>(null);
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [revisao, setRevisao] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let ocupado = false;
    async function carregar() {
      if (ocupado || controller.signal.aborted || document.visibilityState === 'hidden') return;
      ocupado = true;
      setCarregando(true);
      try {
        const resposta = await api.get<{ data: Resumo }>(
          `/turmas/${turmaId}/alunos/${alunoId}/atividades`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setDados(resposta.data.data);
        setErro(false);
      } catch {
        if (controller.signal.aborted) return;
        setDados(null);
        setErro(true);
      } finally {
        ocupado = false;
        if (!controller.signal.aborted) setCarregando(false);
      }
    }
    void carregar();
    const intervalo = window.setInterval(carregar, 30000);
    const aoVoltar = () => { if (document.visibilityState === 'visible') void carregar(); };
    window.addEventListener('focus', aoVoltar);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      controller.abort();
      window.clearInterval(intervalo);
      window.removeEventListener('focus', aoVoltar);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [turmaId, alunoId, revisao]);

  return (
    <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="titulo-atividades-aluno">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="titulo-atividades-aluno" className="text-xl font-bold text-gray-900">Atividades</h2>
        <button type="button" disabled={carregando} onClick={() => setRevisao((v) => v + 1)} className="min-h-10 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60">
          {carregando ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>
      <p className="mt-2 text-sm leading-6 text-gray-600">Atividades atribuídas por você a este aluno nesta turma. Recebidas inclui todas as atribuições, inclusive as agendadas e as concluídas.</p>
      {erro ? (
        <p role="alert" className="mt-5 rounded-lg border border-gray-300 p-4 text-sm text-gray-700">Não foi possível consultar as atividades. Tente atualizar novamente.</p>
      ) : !dados ? (
        <p role="status" className="mt-5 text-sm text-gray-600">Carregando atividades…</p>
      ) : (
        <>
          <dl className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {([['Recebidas', dados.recebidas], ['Em andamento', dados.emAndamento], ['Concluídas', dados.concluidas]] as const).map(([titulo, quantidade]) => (
              <div key={titulo} className="min-w-0 rounded-lg border border-gray-200 bg-gray-50 p-4">
                <dt className="break-words text-sm font-semibold text-gray-600">{titulo}</dt>
                <dd className="mt-2 text-2xl font-bold tabular-nums text-gray-900">{quantidade}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-6 font-semibold text-gray-900">Histórico de atividades</h3>
          {dados.atividades.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-600">Nenhuma atividade atribuída a este aluno nesta turma.</p>
          ) : (
            <ul className="mt-3 divide-y divide-gray-200 rounded-lg border border-gray-200">
              {dados.atividades.map((atividade) => {
                const status = atividade.status === 'concluida' ? 'Concluída' : atividade.status === 'em_andamento' ? 'Em andamento' : Date.parse(atividade.dataInicio) > Date.now() ? 'Agendada' : 'Não iniciada';
                return (
                  <li key={atividade.aplicacaoId} className="min-w-0 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 break-words font-semibold text-gray-900">{atividade.titulo}</p>
                      <span className="rounded-md border border-gray-300 bg-gray-50 px-2 py-1 text-xs font-semibold text-gray-800">{status}</span>
                    </div>
                    <p className="mt-1 break-words text-sm text-gray-600">{atividade.disciplina} · Atribuída em {formatoData.format(new Date(atividade.aplicadaEm))}</p>
                    <p className="mt-1 text-sm text-gray-600">Prazo: {formatoData.format(new Date(atividade.dataEncerramento))}{atividade.concluidaEm ? ` · Concluída em ${formatoData.format(new Date(atividade.concluidaEm))}` : ''}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
