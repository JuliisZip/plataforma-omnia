/** Ícones vetoriais consistentes, sem depender do desenho de emoji do sistema. */
export function IconeInterface({ tipo }: { tipo: 'acessibilidade' | 'notificacoes' }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="shrink-0">
      {tipo === 'acessibilidade' ? <><circle cx="12" cy="4.5" r="2" /><path d="M4 8.5h16M12 9v5m0 0-4 7m4-7 4 7" /></> : <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>}
    </svg>
  );
}
