import { test, expect } from '@playwright/test';
import { escolasNavegacao } from '../../server/scripts/turmas-e2e.mjs';

test('professor multiescola seleciona o contexto e troca de turma visível', async ({ page }) => {
  const fixture = await escolasNavegacao();
  try {
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill(fixture.email);
    await page.getByLabel('Senha', { exact: true }).fill(fixture.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page).toHaveURL('/professor/painel');
    await page.goto('/professor/turmas');
    const seletor = page.getByRole('combobox', { name: 'Instituição' });
    await expect(seletor).toHaveValue('');
    await expect(page.getByText('Turma da escola 0', { exact: true })).toHaveCount(0);
    for (const indice of [0, 1]) {
      await seletor.selectOption(fixture.escolas[indice]);
      await expect(
        page.getByRole('heading', { name: 'Turma da escola ' + indice, exact: true }),
      ).toBeVisible();
      await expect(page.getByText('Turma da escola ' + (1 - indice), { exact: true })).toHaveCount(0);
    }
  } finally {
    await fixture.limpar();
  }
});
