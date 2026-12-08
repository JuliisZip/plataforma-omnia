import { AplicacoesLegadasPage } from '../pages/aluno/AplicacoesLegadasPage';
/*
 * Arquivo central de rotas do Omnia.
 *
 * Organiza as páginas compartilhadas e as áreas específicas
 * de professor, psicólogo, aluno e administração.
 */

import {
  Route,
  Routes,
} from "react-router-dom";

import {
  SistemaLayout,
} from "../components/shared/SistemaLayout";

import {
  PaginaNaoEncontrada,
} from "../pages/comum/PaginaNaoEncontrada";

import {
  PainelAdministrativoPage,
} from "../pages/administracao/PainelAdministrativoPage";

import {
  DashboardProfessorPage,
} from "../pages/professor/DashboardProfessorPage";

import {
  MinhasTurmasPage,
} from "../pages/professor/MinhasTurmasPage";

import {
  DetalhesTurmaPage,
} from "../pages/professor/DetalhesTurmaPage";

import {
  DetalhesAlunoPage,
} from "../pages/professor/DetalhesAlunoPage";

import {
  AlunosAcompanhamentoPage,
} from "../pages/professor/AlunosAcompanhamentoPage";

import {
  AplicarAtividadePage,
} from "../pages/professor/AplicarAtividadePage";

import {
  AjustarAtividadePage,
} from "../pages/professor/AjustarAtividadePage";

import {
  ConfirmacaoEnvioPage,
} from "../pages/professor/ConfirmacaoEnvioPage";

import {
  DetalhesAtividadePage,
} from "../pages/professor/DetalhesAtividadePage";

import {
  HistoricoCuradoriaAtividadePage,
} from "../pages/professor/HistoricoCuradoriaAtividadePage";

import {
  ErroSalvarAtividadePage,
} from "../pages/professor/ErroSalvarAtividadePage";

import {
  MinhasAtividadesPage,
} from "../pages/professor/MinhasAtividadesPage";

import {
  FilaDeCuradoriaPage,
} from "../pages/psicologo/FilaDeCuradoriaPage";

import {
  HistoricoValidacoesPage,
} from "../pages/psicologo/HistoricoValidacoesPage";

import {
  RevisaoAtividadePage,
} from "../pages/psicologo/RevisaoAtividadePage";

import {
  SolicitarAjustesPage,
} from "../pages/psicologo/SolicitarAjustesPage";

import {
  ExecutarAtividadePage,
} from "../pages/aluno/ExecutarAtividadePage";

import {
  FeedbackAtividadePage,
} from "../pages/aluno/FeedbackAtividadePage";

import {
  PainelAlunoPage,
} from "../pages/aluno/PainelAlunoPage";

import {
  CentralNotificacoesPage,
} from "../pages/comum/CentralNotificacoesPage";

import {
  ConversasPage,
} from "../pages/comum/ConversasPage";

import { ProtectedRoute, HomeRedirect } from './ProtectedRoute';
import { LoginPage } from '../pages/comum/LoginPage';
import { EditarAtividadePage } from '../pages/professor/EditarAtividadePage';

import {
  PerfilContaPage,
} from "../pages/comum/PerfilContaPage";

import {
  RecomendacaoInteligentePage,
} from "../pages/comum/RecomendacaoInteligentePage";

/*
 * Define todas as rotas disponíveis no front-end.
 */
import { BibliotecaPage } from '../pages/comum/BibliotecaPage';
import { AssistentePesquisaPage } from '../pages/comum/AssistentePesquisaPage';
import { assistenteUiHabilitada, ROTA_DO_ASSISTENTE } from '../config/assistenteUi';
import { useAuth } from '../contexts/AuthContext';
import { LandingPage } from '../pages/publico/LandingPage';
import { CadastroPage } from '../pages/publico/CadastroPage';
import { RecuperarSenhaPage, RedefinirSenhaPage } from '../pages/publico/RecuperarSenhaPage';
import { OnboardingPage } from '../pages/publico/OnboardingPage';
function PaginaInicial() {
  const {usuario} = useAuth();
  return usuario ? <HomeRedirect /> : <LandingPage />;
}
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<PaginaInicial />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro" element={<CadastroPage />} />
      <Route path="/recuperar-senha" element={<RecuperarSenhaPage />} />
      <Route path="/redefinir-senha" element={<RedefinirSenhaPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route element={<ProtectedRoute />}>
      <Route
        element={
          <SistemaLayout />
        }
      >
        <Route path="/biblioteca" element={<BibliotecaPage />} />
        {/* Assistente de pesquisa (fase 5): só existe com VITE_ASSISTENTE_UI=true. */}
        {assistenteUiHabilitada() && <Route path={ROTA_DO_ASSISTENTE} element={<AssistentePesquisaPage />} />}
        {/* Rota inicial direciona para o Painel Inteligente. */}


        {/* Dashboard Inteligente será desenvolvido na Etapa 08. */}
        <Route
          path="/painel"
          element={
            <HomeRedirect />
          }
        />

        {/* Dashboard específico do professor. */}
        <Route
          path="/professor/painel"
          element={
            <DashboardProfessorPage />
          }
        />

        {/* Gestão de Turmas do professor. */}
        <Route
          path="/professor/turmas"
          element={
            <MinhasTurmasPage />
          }
        />

        {/* Visualização dos alunos pertencentes a uma turma. */}
        <Route
          path="/professor/turmas/:id"
          element={
            <DetalhesTurmaPage />
          }
        />

        {/* Visualização individual de um aluno da turma. */}
        <Route
          path="/professor/turmas/:id/alunos/:alunoId"
          element={
            <DetalhesAlunoPage />
          }
        />

        {/* Lista somente os alunos marcados para acompanhamento. */}
        <Route
          path="/professor/acompanhamento"
          element={
            <AlunosAcompanhamentoPage />
          }
        />

        {/* Lista de atividades do professor. */}
        <Route
          path="/professor/atividades"
          element={
            <MinhasAtividadesPage />
          }
        />

        {/* Detalhes de uma atividade do professor. */}
        <Route
          path="/professor/atividades/:id"
          element={
            <DetalhesAtividadePage />
          }
        />

        <Route path="/professor/atividades/:id/editar" element={<EditarAtividadePage />} />
        {/* Histórico da curadoria de uma atividade do professor (mesma proteção das rotas vizinhas de /professor). */}
        <Route path="/professor/atividades/:id/historico-curadoria" element={<HistoricoCuradoriaAtividadePage />} />
        {/* Correção de uma atividade com ajustes solicitados. */}
        <Route
          path="/professor/atividades/:id/ajustes"
          element={
            <AjustarAtividadePage />
          }
        />

        {/* Aplicação de uma atividade validada. */}
        <Route
          path="/professor/atividades/:id/aplicar"
          element={
            <AplicarAtividadePage />
          }
        />

        {/* Confirmação de aplicação realizada com sucesso. */}
        <Route
          path="/professor/atividades/:id/aplicar/sucesso"
          element={
            <ConfirmacaoEnvioPage />
          }
        />

        {/* Estado de erro durante a aplicação da atividade. */}
        <Route
          path="/professor/atividades/:id/aplicar/erro"
          element={
            <ErroSalvarAtividadePage />
          }
        />

        {/* Fila de atividades aguardando Curadoria. */}
        <Route
          path="/psicologo/curadoria"
          element={
            <FilaDeCuradoriaPage />
          }
        />

        {/* Revisão de uma atividade pela Curadoria. */}
        <Route
          path="/psicologo/curadoria/:id"
          element={
            <RevisaoAtividadePage />
          }
        />

        {/* Solicitação de ajustes pela Curadoria. */}
        <Route
          path="/psicologo/curadoria/:id/ajustes"
          element={
            <SolicitarAjustesPage />
          }
        />

        {/* Histórico de validações realizadas. */}
        <Route
          path="/psicologo/historico"
          element={
            <HistoricoValidacoesPage />
          }
        />

        {/* Dashboard do aluno. */}
        <Route
          path="/aluno/painel"
          element={
            <PainelAlunoPage />
          }
        />

        {/* Execução de uma atividade pelo aluno. */}
        <Route
          path="/aluno/atividades/:id/executar" element={<AplicacoesLegadasPage destino="executar"/>}/>
        <Route path="/aluno/aplicacoes/:id/executar"
          element={
            <ExecutarAtividadePage />
          }
        />

        {/* Feedback de uma atividade finalizada. */}
        <Route
          path="/aluno/atividades/:id/feedback" element={<AplicacoesLegadasPage destino="feedback"/>}/>
        <Route path="/aluno/aplicacoes/:id/feedback"
          element={
            <FeedbackAtividadePage />
          }
        />

        {/* Recomendações inteligentes — somente o front pertence à Pessoa 3. */}
        <Route
          path="/recomendacoes"
          element={
            <RecomendacaoInteligentePage />
          }
        />

        {/* Painel administrativo mantido conforme estrutura existente. */}
        <Route
          path="/administracao"
          element={
            <PainelAdministrativoPage />
          }
        />

        {/* Perfil e conta mantidos conforme estrutura existente. */}
        <Route
          path="/perfil"
          element={
            <PerfilContaPage />
          }
        />

        {/* Central compartilhada de notificações. */}
        <Route
          path="/notificacoes"
          element={
            <CentralNotificacoesPage />
          }
        />

        {/* Conversas mantidas conforme estrutura existente. */}
        <Route
          path="/conversas"
          element={
            <ConversasPage />
          }
        />

        {/* Qualquer rota desconhecida apresenta página de erro 404. */}
        <Route
          path="*"
          element={
            <PaginaNaoEncontrada />
          }
        />
      </Route>
      </Route>
    </Routes>
    
  );
}
