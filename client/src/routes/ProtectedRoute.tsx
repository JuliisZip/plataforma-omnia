import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { painelPorPerfil, useAuth } from '../contexts/AuthContext';
import { assistenteUiHabilitada, ROTA_DO_ASSISTENTE } from '../config/assistenteUi';

export function ProtectedRoute() {
  const { usuario, carregando, erro, restaurar, escola, escolas, escolher, sair } = useAuth();
  const { pathname } = useLocation();
  if (carregando)
    return (
      <p role="status" className="p-8">
        Verificando sessão…
      </p>
    );
  if (erro)
    return (
      <main className="p-8">
        <p role="alert">{erro}</p>
        <button onClick={() => void restaurar()} className="mt-4 rounded bg-indigo-700 px-4 py-2 text-white">
          Tentar novamente
        </button>
      </main>
    );
  if (!usuario) return <Navigate to="/login" replace />;
  const area = pathname.split('/')[1];
  const required =
    area === 'administracao' ? 'admin' : ['professor', 'psicologo', 'aluno'].includes(area) ? area : null;
  if (required && required !== usuario.perfil) {
    return (
      <main className="p-8">
        <h1 className="text-2xl font-bold">Acesso não permitido</h1>
        <p className="my-4">Esta área não está disponível para seu perfil.</p>
        <a className="text-indigo-700 underline" href={painelPorPerfil[usuario.perfil]}>
          Voltar ao meu painel
        </a>
      </main>
    );
  }
  // Assistente de pesquisa ligado: /recomendacoes leva professor e aluno ao assistente (mesmo sem instituição, como /biblioteca). Para psicólogo e
  // administrador, e com a interface desligada, a página reservada continua como está.
  if (area === 'recomendacoes' && assistenteUiHabilitada() && ['professor', 'aluno'].includes(usuario.perfil)) return <Navigate to={ROTA_DO_ASSISTENTE} replace />;
  if(area==='biblioteca' && ['professor','aluno'].includes(usuario.perfil)) return <Outlet key={[usuario.id,escola,pathname].join('/')} />;
  if(area==='biblioteca') return <Navigate to={painelPorPerfil[usuario.perfil]} replace />;
  if (area === 'perfil') return <Outlet />;
  if (!escola && !escolas.length)
    return (
      <main className="p-8">
        <h1>Sem vínculo institucional ativo</h1>{['professor','aluno'].includes(usuario.perfil)&&<a href="/biblioteca">Biblioteca global</a>}
        <a href="/perfil">Minha conta</a>
        <button onClick={() => void sair()}>Sair</button>
      </main>
    );
  const seletor = escolas.length > 1 && (
    <label className="block p-3">
      Instituição{' '}
      <select value={escola ?? ''} onChange={(ev) => escolher(ev.target.value)}>
        <option value="" disabled>
          Selecione uma instituição
        </option>
        {escolas.map((e) => (
          <option key={e.id} value={e.id}>
            {e.nome}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      {seletor && <div role={escola ? 'region' : 'main'} aria-label="Seleção institucional">
        {!escola && <h1 className="px-3 pt-3 text-2xl font-bold">Escolha uma instituição</h1>}
        {seletor}
      </div>}
      {escola && <Outlet key={[usuario.id, escola, pathname].join('/')} />}
    </>
  );
}
export function HomeRedirect() {
  const { usuario } = useAuth();
  return <Navigate to={usuario ? painelPorPerfil[usuario.perfil] : '/login'} replace />;
}
