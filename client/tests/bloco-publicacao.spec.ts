import { expect, test } from '@playwright/test';
import { prepararVersaoBiblioteca } from '../../server/scripts/biblioteca-e2e.mjs';

// A página de uma versão validada deve exibir um único bloco de compartilhamento, mesmo quando a
// segunda carga do modo estrito termina depois da montagem e provoca uma nova renderização.
test('detalhes da versão validada exibem um único bloco de compartilhamento', async ({ page }) => {
  test.setTimeout(60000);
  const f = await prepararVersaoBiblioteca();
  const avisos: string[] = [];
  page.on('console', (m) => {
    if (/same key/i.test(m.text())) avisos.push(m.text());
  });
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(f.email);
  await page.getByLabel('Senha', { exact: true }).fill(f.senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).not.toHaveURL(/login$/);
  // Atrasa a segunda consulta ao histórico desta página: força uma atualização após a montagem.
  let historicos = 0;
  await page.route('**/api/curadoria/historico', async (route) => {
    historicos += 1;
    if (historicos === 2) await new Promise((ok) => setTimeout(ok, 600));
    await route.continue();
  });
  await page.goto('/professor/atividades/' + f.atividade);
  await expect(page.getByRole('heading', { name: f.titulo, exact: true })).toBeVisible();
  await expect.poll(() => historicos).toBeGreaterThanOrEqual(2);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  const blocos = page.locator('summary', { hasText: 'Compartilhamento na biblioteca global' });
  expect.soft(await blocos.count(), 'blocos de compartilhamento').toBe(1);
  expect.soft(avisos, 'avisos de chave duplicada no console').toEqual([]);
});
