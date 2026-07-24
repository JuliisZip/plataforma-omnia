import {
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { SistemaLayout } from "../components/shared/SistemaLayout";

import { PaginaNaoEncontrada } from "../pages/comum/PaginaNaoEncontrada";

import { PainelAdministrativoPage } from "../pages/administracao/PainelAdministrativoPage";

import { AplicarAtividadePage } from "../pages/professor/AplicarAtividadePage";
import { AjustarAtividadePage } from "../pages/professor/AjustarAtividadePage";
import { ConfirmacaoEnvioPage } from "../pages/professor/ConfirmacaoEnvioPage";
import { DetalhesAtividadePage } from "../pages/professor/DetalhesAtividadePage";
import { ErroSalvarAtividadePage } from "../pages/professor/ErroSalvarAtividadePage";
import { MinhasAtividadesPage } from "../pages/professor/MinhasAtividadesPage";

import { FilaDeCuradoriaPage } from "../pages/psicologo/FilaDeCuradoriaPage";
import { HistoricoValidacoesPage } from "../pages/psicologo/HistoricoValidacoesPage";
import { RevisaoAtividadePage } from "../pages/psicologo/RevisaoAtividadePage";
import { SolicitarAjustesPage } from "../pages/psicologo/SolicitarAjustesPage";

import { ExecutarAtividadePage } from "../pages/aluno/ExecutarAtividadePage";
import { FeedbackAtividadePage } from "../pages/aluno/FeedbackAtividadePage";
import { PainelAlunoPage } from "../pages/aluno/PainelAlunoPage";

import { CentralNotificacoesPage } from "../pages/comum/CentralNotificacoesPage";
import { ConversasPage } from "../pages/comum/ConversasPage";
import { PainelInteligentePage } from "../pages/comum/PainelInteligentePage";
import { PerfilContaPage } from "../pages/comum/PerfilContaPage";
import { RecomendacaoInteligentePage } from "../pages/comum/RecomendacaoInteligentePage";

export function AppRoutes() {
  return (
    <Routes>
      <Route
        element={
          <SistemaLayout />
        }
      >
        <Route
          path="/"
          element={
            <Navigate
              to="/painel"
              replace
            />
          }
        />

        <Route
          path="/painel"
          element={
            <PainelInteligentePage />
          }
        />

        <Route
          path="/professor/atividades"
          element={
            <MinhasAtividadesPage />
          }
        />

        <Route
          path="/professor/atividades/:id"
          element={
            <DetalhesAtividadePage />
          }
        />

        <Route
          path="/professor/atividades/:id/ajustes"
          element={
            <AjustarAtividadePage />
          }
        />

        <Route
          path="/professor/atividades/:id/aplicar"
          element={
            <AplicarAtividadePage />
          }
        />

        <Route
          path="/professor/atividades/:id/aplicar/sucesso"
          element={
            <ConfirmacaoEnvioPage />
          }
        />

        <Route
          path="/professor/atividades/:id/aplicar/erro"
          element={
            <ErroSalvarAtividadePage />
          }
        />

        <Route
          path="/psicologo/curadoria"
          element={
            <FilaDeCuradoriaPage />
          }
        />

        <Route
          path="/psicologo/curadoria/:id"
          element={
            <RevisaoAtividadePage />
          }
        />

        <Route
          path="/psicologo/curadoria/:id/ajustes"
          element={
            <SolicitarAjustesPage />
          }
        />

        <Route
          path="/psicologo/historico"
          element={
            <HistoricoValidacoesPage />
          }
        />

        <Route
          path="/aluno/painel"
          element={
            <PainelAlunoPage />
          }
        />

        <Route
          path="/aluno/atividades/:id/executar"
          element={
            <ExecutarAtividadePage />
          }
        />

        <Route
          path="/aluno/atividades/:id/feedback"
          element={
            <FeedbackAtividadePage />
          }
        />

        <Route
          path="/recomendacoes"
          element={
            <RecomendacaoInteligentePage />
          }
        />

        <Route
          path="/administracao"
          element={
            <PainelAdministrativoPage />
          }
        />

        <Route
          path="/perfil"
          element={
            <PerfilContaPage />
          }
        />

        <Route
          path="/notificacoes"
          element={
            <CentralNotificacoesPage />
          }
        />

        <Route
          path="/conversas"
          element={
            <ConversasPage />
          }
        />

        <Route
          path="*"
          element={
            <PaginaNaoEncontrada />
          }
        />
      </Route>
    </Routes>
  );
}