import { test, expect } from '@playwright/test';

test('as seis telas públicas abrem sem sessão e o tema persiste', async ({page}) => {
  await page.route('**/api/auth/browser/refresh', route => route.fulfill({status: 401, json: {success: false}}));
  await page.goto('/');
  await expect(page.getByRole('heading', {name: /Educação acessível/})).toBeVisible();
  await page.getByRole('button', {name: 'Abrir configurações de acessibilidade'}).click();
  await page.getByRole('button', {name: /^Escuro/}).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-omnia-theme','escuro');
  for (const [rota, titulo] of [
    ['/login','Entre na sua conta'], ['/cadastro','Crie sua conta'], ['/recuperar-senha','Esqueceu sua senha?'],
    ['/redefinir-senha?token='+'a'.repeat(64),'Crie uma nova senha'], ['/onboarding','Um espaço que se adapta a você.'],
  ]) {
    await page.goto(rota);
    await expect(page.getByRole('heading',{name: titulo,exact:true})).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme','escuro');
  }
  await page.goto('/professor/painel');
  await expect(page).toHaveURL(/\/login$/);
});


test('quatro temas independentes, persistência e seleção no onboarding', async ({page}) => {
  await page.route('**/api/auth/browser/refresh', route => route.fulfill({status: 401, json: {success: false}}));
  await page.goto('/login');
  for (const [nome, tema] of [['Claro', 'claro'], ['Escuro', 'escuro'], ['Modo daltônico', 'daltonico'], ['Alto contraste', 'alto_contraste']]) {
    await page.getByRole('button', {name: 'Abrir configurações de acessibilidade'}).click();
    const dialogo = page.getByRole('dialog');
    const opcao = dialogo.getByRole('button', {name: new RegExp('^' + nome)});
    await opcao.click();
    await expect(opcao).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', tema);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', tema);
  }
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await page.goto('/onboarding');
  const alto = page.getByRole('button', {name: /^Alto contraste/});
  const daltonico = page.getByRole('button', {name: /^Modo daltônico/});
  await expect(alto).toHaveAttribute('aria-pressed', 'true');
  await daltonico.click();
  await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', 'daltonico');
  await expect(alto).toHaveAttribute('aria-pressed', 'false');
});
