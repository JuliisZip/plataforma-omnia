import { concluirOnboarding } from './concluirOnboarding';
import { expect, test } from '@playwright/test';
import { prepararVersaoBiblioteca } from '../../server/scripts/biblioteca-e2e.mjs';

// A página de uma versão validada deve exibir um único bloco de compartilhamento depois de uma
// nova renderização. A renderização é provocada por uma ação visível (alternar "Favoritos"), que
// atualiza o estado da página depois do carregamento, e não por uma segunda carga do modo estrito.
// Assim o teste vale no servidor de desenvolvimento e no build de produção.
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
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
  await expect(page).not.toHaveURL(/login$/);
  await page.goto('/professor/atividades/' + f.atividade);
  await expect(page.getByRole('heading', { name: f.titulo, exact: true })).toBeVisible();
  const blocos = page.locator('summary', { hasText: 'Compartilhamento na biblioteca global' });
  const favorito = page.getByRole('button', { name: /Favoritos/ });
  await expect(favorito).toHaveAttribute('aria-pressed', 'false');
  await page.waitForLoadState('networkidle');
  expect.soft(await blocos.count(), 'blocos após o carregamento').toBe(1);

  // Cada alternância atualiza o estado da página já montada. O atributo aria-pressed muda na mesma
  // atualização do DOM, então a contagem seguinte já observa o resultado da nova renderização.
  await favorito.click();
  await expect(favorito).toHaveAttribute('aria-pressed', 'true');
  expect.soft(await blocos.count(), 'blocos após marcar como favorito').toBe(1);
  await favorito.click();
  await expect(favorito).toHaveAttribute('aria-pressed', 'false');
  expect.soft(await blocos.count(), 'blocos após desmarcar o favorito').toBe(1);
  expect.soft(avisos, 'avisos de chave duplicada no console').toEqual([]);
});
