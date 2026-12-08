import type {Page} from '@playwright/test';
export async function concluirOnboarding(page: Page) {
  await page.waitForURL(url => url.pathname !== '/login');
  if (new URL(page.url()).pathname === '/onboarding') await page.getByRole('button', {name: 'Ir para meu espaço'}).click();
}
