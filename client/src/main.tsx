import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import { AuthProvider } from "./contexts/AuthContext";
import { ConfiguracoesAcessibilidadeProvider } from "./contexts/ConfiguracoesAcessibilidadeContext";
import "./index.css";

const rootElement =
  document.getElementById("root");

if (!rootElement) {
  throw new Error(
    "Elemento root não encontrado.",
  );
}

createRoot(rootElement).render(
  <StrictMode>
    <ConfiguracoesAcessibilidadeProvider>
      <BrowserRouter>
        <AuthProvider><App /></AuthProvider>
      </BrowserRouter>
    </ConfiguracoesAcessibilidadeProvider>
  </StrictMode>,
);
