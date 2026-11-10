/** Pré-visualização isolada da Landing Page, sem alterar AppRoutes e AuthContext. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LandingPage } from './pages/publico/LandingPage';
import './index.css';

const elemento = document.getElementById('root');
if (!elemento) throw new Error('Elemento root da pré-visualização não encontrado.');

createRoot(elemento).render(
  <StrictMode>
    <LandingPage />
  </StrictMode>,
);
