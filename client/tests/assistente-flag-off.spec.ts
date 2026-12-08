import { concluirOnboarding } from './concluirOnboarding';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { prepararAssistente } from '../../server/scripts/assistente-e2e.mjs';
import { monitorarConsole } from './consoleDoAssistente';

// Interface do assistente DESLIGADA (VITE_ASSISTENTE_UI ausente ou diferente de "true"): a tela e o redirecionamento não existem.
// Este spec roda em um servidor de interface SEM a variável (o outro, assistente.spec.ts, roda com ela ligada).
let f: Awaited<ReturnType<typeof prepararAssistente>>;
test.beforeAll(async () => {
  f = await prepararAssistente();
});
async function entrar(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(f.senha);
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
  await expect(page).not.toHaveURL(/login$/);
}

test('com a interface desligada: /biblioteca/assistente não existe e /recomendacoes não redireciona (professor e aluno)', async ({ page }) => {
  const erros = monitorarConsole(page);
  for (const email of [f.professor.email, f.aluno.email]) {
    await entrar(page, email);
    await page.goto('/recomendacoes');
    await expect(page).toHaveURL(/\/recomendacoes$/);
    // Sem instituição (o caso destes usuários) o comportamento de sempre é a página "Sem vínculo institucional ativo"; o importante é NÃO haver redirecionamento.
    await expect(page.getByRole('heading', { level: 1, name: 'Sem vínculo institucional ativo' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toHaveCount(0);
    await page.goto('/biblioteca/assistente');
    await expect(page.getByRole('heading', { level: 1, name: 'Página Não Encontrada' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toHaveCount(0);
    await page.goto('/biblioteca'); // a biblioteca de sempre continua
    await expect(page.getByLabel('Pesquisar material')).toBeVisible();
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL('/login');
  }
  expect(erros).toEqual([]);
});
