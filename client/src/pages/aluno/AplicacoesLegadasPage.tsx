import { useTituloPagina } from "../../hooks/useTituloPagina";
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../../services/api';
type Opcao = {
  aplicacaoId: string;
  turma: string;
  dataInicio: string;
  dataEncerramento: string;
  aplicadaEm: string;
};
export function AplicacoesLegadasPage({ destino }: { destino: 'executar' | 'feedback' }) {
  useTituloPagina("Escolher distribuição");
  const { id } = useParams();
  const navigate = useNavigate();
  const [opcoes, setOpcoes] = useState<Opcao[] | null>(null);
  useEffect(() => {
    let ativa = true;
    setOpcoes(null);
    api
      .get<{ data: Opcao[] }>('/aluno/atividades/' + id + '/aplicacoes')
      .then(({ data }) => {
        if (!ativa) return;
        if (data.data.length === 1)
          navigate('/aluno/aplicacoes/' + data.data[0].aplicacaoId + '/' + destino, { replace: true });
        else setOpcoes(data.data);
      })
      .catch(() => {
        if (ativa) setOpcoes([]);
      });
    return () => {
      ativa = false;
    };
  }, [id, destino, navigate]);
  if (!opcoes) return <p role="status">Consultando distribuições…</p>;
  if (!opcoes.length) return <p role="alert">Atividade indisponível.</p>;
  return (
    <main className="p-8">
      <h1>Escolha a distribuição</h1>
      <ul>
        {opcoes.map((o) => (
          <li key={o.aplicacaoId}>
            <Link className="underline" to={'/aluno/aplicacoes/' + o.aplicacaoId + '/' + destino}>
              {o.turma} · distribuída em {new Date(o.aplicadaEm).toLocaleString('pt-BR')} · de{' '}
              {new Date(o.dataInicio).toLocaleString('pt-BR')} até{' '}
              {new Date(o.dataEncerramento).toLocaleString('pt-BR')} · {o.aplicacaoId}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
