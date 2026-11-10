import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LoginPublicoView } from './pages/publico/LoginPublicoView';
import './index.css';

export function LoginPreview() {
  const [aviso, setAviso] = useState('');
  const simularClique = () => {
    setAviso('Pré-visualização: o formulário não enviou dados nem acessou a API.');
  };

  return (
    <LoginPublicoView
      onEntrar={simularClique}
      erro={aviso}
      mensagemPreview="PRÉ-VISUALIZAÇÃO VISUAL — o login real permanece inalterado. Não use suas credenciais reais nesta tela."
      linkPaginaInicial="/landing-preview.html"
    />
  );
}

const elemento = document.getElementById('root');
if (!elemento) throw new Error('Elemento root não encontrado.');
createRoot(elemento).render(<StrictMode><LoginPreview /></StrictMode>);
