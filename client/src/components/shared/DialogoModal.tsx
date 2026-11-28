import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function DialogoModal({ titulo, fechar, classe, children }: {
  titulo: string; fechar: () => void; classe: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const anterior = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (anterior instanceof HTMLElement && anterior.isConnected) anterior.focus();
    };
  }, []);
  return <dialog ref={ref} aria-labelledby={titulo} className={classe}
    onCancel={event => { event.preventDefault(); fechar(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const itens = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'
      )).filter(item => item.getClientRects().length && item.tabIndex >= 0);
      const primeiro = itens[0], ultimo = itens[itens.length - 1];
      if (event.shiftKey && document.activeElement === primeiro) { event.preventDefault(); ultimo?.focus(); }
      if (!event.shiftKey && document.activeElement === ultimo) { event.preventDefault(); primeiro?.focus(); }
    }}>{children}</dialog>;
}
