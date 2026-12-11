import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { assistenteUiHabilitada } from '../../config/assistenteUi';
import { obterTrilhaInterna, type ItemTrilha } from '../../routes/trilhaNavegacao';

/** Breadcrumb acessível, reutilizado em todas as áreas. */
export function TrilhaNavegacao({ itens }: { itens: readonly ItemTrilha[] }) {
  if (itens.length === 0) return null;
  return (
    <nav aria-label="Caminho de navegação" className="omnia-trilha">
      <ol role="list" className="omnia-trilha-lista">
        {itens.map((item, indice) => {
          const atual = indice === itens.length - 1;
          return (
            <li key={indice}>
              {indice > 0 && <svg className="omnia-trilha-separador" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6" /></svg>}
              {atual ? <span aria-current="page" className="omnia-trilha-atual">{item.rotulo}</span> : item.rota ? <Link to={item.rota} className="omnia-trilha-link">{item.rotulo}</Link> : <span>{item.rotulo}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function TrilhaInterna() {
  const { pathname } = useLocation();
  const { usuario } = useAuth();
  if (!usuario) return null;
  return (
    <div className="omnia-trilha-interna border-b border-gray-200 bg-white">
      <div className="omnia-container-amplo mx-auto w-full max-w-7xl px-4 sm:px-8">
        <TrilhaNavegacao itens={obterTrilhaInterna(pathname, usuario.perfil, assistenteUiHabilitada())} />
      </div>
    </div>
  );
}
