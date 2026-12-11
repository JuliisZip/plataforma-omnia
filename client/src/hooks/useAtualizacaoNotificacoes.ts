import { useCallback, useEffect, useRef, useState } from 'react';
import { EVENTO_NOTIFICACOES_ATUALIZADAS } from '../services/notificacaoService';

// Atualiza apenas enquanto a página estiver visível; sem mudar a API ou a sessão.
export const INTERVALO_NOTIFICACOES_MS = 30_000;

export function useAtualizacaoNotificacoes<T>(consultar: (signal: AbortSignal) => Promise<T>, habilitado = true) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(habilitado);
  const atual = useRef<AbortController | null>(null);

  const atualizar = useCallback(async (substituir = true) => {
    if (!habilitado || document.visibilityState === 'hidden') return;
    if (atual.current && !substituir) return;
    atual.current?.abort();
    const controller = new AbortController();
    atual.current = controller;
    setCarregando(true);
    try {
      const resultado = await consultar(controller.signal);
      if (!controller.signal.aborted) {
        setDados(resultado);
        setErro(false);
      }
    } catch {
      // Não apaga o último resultado válido por causa de uma falha temporária.
      if (!controller.signal.aborted) setErro(true);
    } finally {
      if (atual.current === controller) {
        atual.current = null;
        setCarregando(false);
      }
    }
  }, [consultar, habilitado]);

  useEffect(() => {
    if (!habilitado) return;
    const rotina = () => { void atualizar(false); };
    const mudou = () => { void atualizar(); };
    const visibilidade = () => {
      if (document.visibilityState === 'visible') rotina();
      else { atual.current?.abort(); atual.current = null; setCarregando(false); }
    };
    rotina();
    const timer = window.setInterval(rotina, INTERVALO_NOTIFICACOES_MS);
    window.addEventListener('focus', rotina);
    window.addEventListener('online', rotina);
    window.addEventListener(EVENTO_NOTIFICACOES_ATUALIZADAS, mudou);
    document.addEventListener('visibilitychange', visibilidade);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', rotina);
      window.removeEventListener('online', rotina);
      window.removeEventListener(EVENTO_NOTIFICACOES_ATUALIZADAS, mudou);
      document.removeEventListener('visibilitychange', visibilidade);
      atual.current?.abort();
      atual.current = null;
    };
  }, [atualizar, habilitado]);

  return { dados, setDados, erro, setErro, carregando, atualizar };
}
