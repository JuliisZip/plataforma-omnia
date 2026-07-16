import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { SistemaLayout } from "../components/shared/SistemaLayout";

import { MinhasAtividadesPage } from "../pages/professor/MinhasAtividadesPage";
import { DetalhesAtividadePage } from "../pages/professor/DetalhesAtividadePage";
import { AplicarAtividadePage } from "../pages/professor/AplicarAtividadePage";
import { ConversasPage } from "../pages/professor/ConversasPage";

import { FilaDeCuradoriaPage } from "../pages/psicologo/FilaDeCuradoriaPage";
import { RevisaoAtividadePage } from "../pages/psicologo/RevisaoAtividadePage";
import { SolicitarAjustesPage } from "../pages/psicologo/SolicitarAjustesPage";
import { HistoricoValidacoesPage } from "../pages/psicologo/HistoricoValidacoesPage";

import { PainelAlunoPage } from "../pages/aluno/PainelAlunoPage";
import { ExecutarAtividadePage } from "../pages/aluno/ExecutarAtividadePage";
import { FeedbackAtividadePage } from "../pages/aluno/FeedbackAtividadePage";
import { RecomendacaoInteligentePage } from "../pages/aluno/RecomendacaoInteligentePage";

import { PainelAdministrativoPage } from "../pages/administracao/PainelAdministrativoPage";

import { PerfilContaPage } from "../pages/comum/PerfilContaPage";
import { CentralNotificacoesPage } from "../pages/comum/CentralNotificacoesPage";
import { PainelInteligentePage } from "../pages/comum/PainelInteligentePage";

import { ConfirmacaoEnvioPage } from "../pages/professor/ConfirmacaoEnvioPage";
import { ErroSalvarAtividadePage } from "../pages/professor/ErroSalvarAtividadePage";

function PaginaNaoEncontrada() {
  return (
    <main className="px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-4xl rounded-xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">
          Página não encontrada
        </h1>

        <p className="mt-3 text-gray-600">
          Verifique se o endereço informado está correto.
        </p>
      </section>
    </main>
  );
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<SistemaLayout />}>
          <Route
            path="/"
            element={<Navigate to="/painel" replace />}
          />

          <Route
            path="/professor/atividades"
            element={<MinhasAtividadesPage />}
          />

          <Route
            path="/professor/atividades/:id"
            element={<DetalhesAtividadePage />}
          />

          <Route
            path="/professor/atividades/:id/aplicar/sucesso"
            element={<ConfirmacaoEnvioPage />}
          />

          <Route
            path="/professor/atividades/:id/aplicar/erro"
            element={<ErroSalvarAtividadePage />}
          />

          <Route
            path="/professor/atividades/:id/aplicar"
            element={<AplicarAtividadePage />}
          />

          <Route
            path="/psicologo/curadoria"
            element={<FilaDeCuradoriaPage />}
          />

          <Route
            path="/psicologo/curadoria/:id"
            element={<RevisaoAtividadePage />}
          />

          <Route
            path="/psicologo/curadoria/:id/ajustes"
            element={<SolicitarAjustesPage />}
          />

          <Route
            path="/psicologo/historico"
            element={<HistoricoValidacoesPage />}
          />

          <Route
            path="/aluno/painel"
            element={<PainelAlunoPage />}
          />

          <Route
            path="/aluno/atividades/:id/executar"
            element={<ExecutarAtividadePage />}
          />

          <Route
            path="/aluno/atividades/:id/feedback"
            element={<FeedbackAtividadePage />}
          />

          <Route
            path="/recomendacoes"
            element={<RecomendacaoInteligentePage />}
          />

          <Route
            path="/administracao"
            element={<PainelAdministrativoPage />}
          />

          <Route
            path="/perfil"
            element={<PerfilContaPage />}
          />

          <Route
            path="/notificacoes"
            element={<CentralNotificacoesPage />}
          />

          <Route
            path="/conversas"
            element={<ConversasPage />}
          />

          <Route
            path="/painel"
            element={<PainelInteligentePage />}
          />

          <Route
            path="*"
            element={<PaginaNaoEncontrada />}
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}