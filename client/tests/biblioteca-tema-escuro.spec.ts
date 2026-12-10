import { concluirOnboarding } from './concluirOnboarding';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Biblioteca global no tema escuro: o texto precisa ter contraste suficiente (regra color-contrast do axe).
// O axe devolve texto com razão de contraste ~1:1 (cor igual à do fundo) como "incompleta" (equalRatio), não como violação;
// aqui qualquer nó com razão abaixo do mínimo exigido conta como falha, venha de violações ou de incompletas.
for (const conta of ['professor@omnia.example', 'aluno@omnia.example']) {
  test(`biblioteca no tema escuro: contraste de cor legível (${conta.split('@')[0]})`, async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill(conta);
    await page.getByLabel('Senha', { exact: true }).fill(process.env.SEED_PASSWORD!);
    await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
    await expect(page).not.toHaveURL(/login$/);

    await page.getByRole('button', { name: 'Abrir configurações de acessibilidade' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Escuro/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', 'escuro');

    await page.goto('/biblioteca'); // recarrega: a preferência vem do localStorage do usuário
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', 'escuro');
    await expect(page.getByRole('heading', { name: 'Biblioteca global', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Pesquisar material')).toBeVisible();

    const resultado = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    const razaoBaixa = (no: { any: { data?: unknown }[] }) => {
      const d = (no.any[0]?.data ?? {}) as { contrastRatio?: number; expectedContrastRatio?: string };
      return typeof d.contrastRatio === 'number' && d.contrastRatio < parseFloat(d.expectedContrastRatio ?? '4.5');
    };
    const falhas = [
      ...resultado.violations.flatMap((v) => v.nodes),
      ...resultado.incomplete.flatMap((v) => v.nodes).filter(razaoBaixa),
    ].map((no) => `${no.target.join(' ')} -> ${JSON.stringify(no.any[0]?.data ?? {})}`);
    expect(falhas, 'elementos da Biblioteca com contraste insuficiente no tema escuro').toEqual([]);
  });
}
