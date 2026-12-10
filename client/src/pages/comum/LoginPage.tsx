import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { painelPorPerfil, useAuth } from '../../contexts/AuthContext';
import { useTituloPagina } from '../../hooks/useTituloPagina';
import { avisoDemonstracaoVisivel, TEXTO_AVISO_DEMONSTRACAO } from '../../config/ambienteDemonstracao';
import { LoginPublicoView } from '../publico/LoginPublicoView';

/**
 * Conecta a interface pública do Login à autenticação existente.
 * Não modifica AuthContext, API, backend, rotas ou dashboards.
 */
export function LoginPage() {
  useTituloPagina('Entrar');
  const { usuario, carregando, entrar } = useAuth();
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function handleEntrar(email: string, senha: string): Promise<void> {
    setErro('');
    setEnviando(true);

    try {
      await entrar(email.trim().toLowerCase(), senha);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        setErro('E-mail ou senha inválidos.');
      } else if (axios.isAxiosError(error) && error.response?.status === 429) {
        setErro('Muitas tentativas. Aguarde e tente novamente.');
      } else if (axios.isAxiosError(error) && error.response?.status === 403) {
        setErro('Sua conta ainda não tem autorização para acessar a plataforma.');
      } else if (axios.isAxiosError(error) && error.response?.status && error.response.status >= 500) {
        setErro('O serviço de autenticação está indisponível. Tente novamente mais tarde.');
      } else {
        setErro('Não foi possível conectar ao serviço de autenticação. Verifique sua conexão e tente novamente.');
      }
    } finally {
      setEnviando(false);
    }
  }

  if (carregando) {
    return <p role="status" className="p-8">Verificando sessão…</p>;
  }

  if (usuario) {
    // Mostra o onboarding no primeiro login. O progresso é marcado pela própria
    // página quando a pessoa escolhe continuar, sem solicitar nada ao backend.
    let onboardingConcluido = false;
    try {
      onboardingConcluido = window.localStorage.getItem(`omnia:onboarding-concluido:${usuario.id}`) === 'sim';
    } catch {
      // Sem armazenamento local, o acesso não deve ser bloqueado.
      onboardingConcluido = true;
    }
    return <Navigate to={onboardingConcluido ? painelPorPerfil[usuario.perfil] : '/onboarding'} replace />;
  }

  return (
    <LoginPublicoView
      onEntrar={handleEntrar}
      enviando={enviando}
      erro={erro}
      avisoDemonstracao={avisoDemonstracaoVisivel() ? TEXTO_AVISO_DEMONSTRACAO : undefined}
    />
  );
}
