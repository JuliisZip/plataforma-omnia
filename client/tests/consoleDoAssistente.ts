import type { Page } from '@playwright/test';

// Monitor do console dos specs do assistente. Devolve a lista (viva) de mensagens de ERRO do console e de erros de página.
// Ficam FORA da lista só as respostas HTTP de erro do próprio aplicativo inteiro no início de sessão e no cabeçalho
// (/api/auth/... e /api/notificacoes/...: renovação sem sessão e contagem de notificações de quem não tem instituição): são comportamento
// anterior a esta etapa, não da tela do assistente. Qualquer outra mensagem de erro reprova o teste.
export function monitorarConsole(page: Page): string[] {
  const erros: string[] = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = m.location().url;
    if (m.text().startsWith('Failed to load resource') && (url.includes('/api/auth/') || url.includes('/api/notificacoes/'))) return;
    erros.push(`${m.text()} @ ${url}`);
  });
  page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  return erros;
}
