import { concluirOnboarding } from './concluirOnboarding';
import { test, expect } from '@playwright/test';

const senha = process.env.SEED_PASSWORD;
test.beforeAll(() => { if (!senha) throw new Error('Defina SEED_PASSWORD para testar as contas locais.'); });
test('login, recarga, identidade, perfil e logout', async ({ page, context }) => {
  await page.goto('/professor/atividades');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('E-mail', { exact: true }).fill('professor@omnia.example');
  await page.getByLabel('Senha', { exact: true }).fill('senha-incorreta');
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha inválidos.');
  await page.getByLabel('Senha', { exact: true }).fill(senha!);
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
  await expect(page).toHaveURL(/\/professor\/painel$/);
  await expect(page.getByRole('link', { name: /Demo professor — abrir perfil e conta/i })).toContainText('Demo professor');
  const cookie = (await context.cookies()).find(c => c.name === 'omnia_refresh');
  expect(cookie?.httpOnly).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible();
  await page.goto('/perfil');
  await expect(page.getByText('professor@omnia.example', { exact: true })).toBeVisible();
  await page.goto('/psicologo/curadoria');
  await expect(page.getByRole('heading', { name: 'Acesso não permitido' })).toBeVisible();
  await page.getByRole('link', { name: 'Voltar ao meu painel' }).click();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/professor/painel');
  await expect(page).toHaveURL(/\/login$/);
});

for (const [perfil, painel] of [['aluno', '/aluno/painel'], ['psicologo', '/psicologo/curadoria'], ['admin', '/administracao']]) {
  test(`redireciona ${perfil} e bloqueia outra área`, async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill(`${perfil}@omnia.example`);
    await page.getByLabel('Senha', { exact: true }).fill(senha!);
    await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
    await expect(page).toHaveURL(painel);
    await page.goto('/professor/turmas');
    await expect(page.getByRole('heading', { name: 'Acesso não permitido' })).toBeVisible();
    await page.getByRole('link', { name: 'Voltar ao meu painel' }).click();
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
}
