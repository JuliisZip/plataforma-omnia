import { concluirOnboarding } from './concluirOnboarding';
import { test, expect, type Page } from '@playwright/test';

// Demonstração pública: vários professores usam a MESMA conta ao mesmo tempo, cada um no seu navegador. Dois contextos do Playwright são dois
// navegadores independentes (cada um com os seus cookies e o seu localStorage). O segundo teste mostra o que muda quando as duas abas são do
// MESMO navegador (mesmo cookie): é o comportamento a conhecer, não um defeito para a demonstração (cada professor usa o próprio aparelho).
const senha = process.env.SEED_PASSWORD;
test.beforeAll(() => {
  if (!senha) throw new Error('Defina SEED_PASSWORD para testar as contas locais.');
});

async function entrar(page: Page) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill('professor@omnia.example');
  await page.getByLabel('Senha', { exact: true }).fill(senha!);
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
  await concluirOnboarding(page);
  await expect(page).toHaveURL(/\/professor\/painel$/);
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible();
}
const logado = (page: Page) => expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible();

test('a mesma conta em dois navegadores: ambos recarregam sem derrubar o outro e o logout de um não encerra o outro', async ({ browser, baseURL }) => {
  const ctxA = await browser.newContext({ baseURL: baseURL! });
  const ctxB = await browser.newContext({ baseURL: baseURL! });
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  await entrar(a);
  await entrar(b);
  const refreshDe = async (ctx: typeof ctxA) => (await ctx.cookies()).find((c) => c.name === 'omnia_refresh')?.value;
  const cookieA0 = await refreshDe(ctxA);
  const cookieB0 = await refreshDe(ctxB);
  expect(cookieA0).toBeTruthy();
  expect(cookieB0).toBeTruthy();
  expect(cookieA0).not.toBe(cookieB0); // uma sessão por navegador

  // Recargas alternadas: cada recarga renova a sessão do próprio navegador (o cookie gira) e não mexe na do outro.
  for (let i = 0; i < 3; i++) {
    await a.reload();
    await logado(a);
    await b.reload();
    await logado(b);
  }
  await a.reload();
  await logado(a);
  const cookieA1 = await refreshDe(ctxA);
  const cookieB1 = await refreshDe(ctxB);
  expect(cookieA1).not.toBe(cookieA0); // a renovação girou o cookie de A...
  expect(cookieB1).not.toBe(cookieB0); // ...e o de B, cada um por conta própria
  expect(cookieA1).not.toBe(cookieB1);

  // A sai: volta ao login, e a rota protegida deixa de abrir em A.
  await a.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(a).toHaveURL(/\/login$/);
  await a.goto('/professor/painel');
  await expect(a).toHaveURL(/\/login$/);

  // B não foi afetado: recarrega, navega e continua logado com os dados da conta.
  await b.reload();
  await logado(b);
  await b.goto('/perfil');
  await expect(b.getByText('professor@omnia.example', { exact: true })).toBeVisible();
  await b.goto('/professor/painel');
  await logado(b);

  await b.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(b).toHaveURL(/\/login$/);
  await ctxA.close();
  await ctxB.close();
});

test('duas abas do MESMO navegador: sair em uma encerra a outra (a sessão e o cookie são um só)', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL: baseURL! });
  const aba1 = await ctx.newPage();
  await entrar(aba1);
  const aba2 = await ctx.newPage();
  await aba2.goto('/professor/painel'); // restaura a sessão pelo cookie compartilhado
  await logado(aba2);
  await aba1.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(aba1).toHaveURL(/\/login$/);
  // A outra aba é avisada pelo evento de armazenamento (omnia:mudanca-de-sessao) e deixa a área logada sem precisar recarregar.
  await expect(aba2.getByRole('button', { name: 'Sair', exact: true })).toBeHidden({ timeout: 10_000 });
  await aba2.reload();
  await expect(aba2).toHaveURL(/\/login$/);
  await ctx.close();
});
