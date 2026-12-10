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

test('com a interface desligada: o menu do professor é o de sempre, sem "Assistente de pesquisa", e o do aluno não muda', async ({ page }) => {
  const erros = monitorarConsole(page);
  const principal = page.getByRole('navigation', { name: 'Navegação principal', exact: true });
  await entrar(page, f.professor.email);
  await page.goto('/biblioteca');
  await expect(principal.getByRole('link')).toHaveText(['Painel', 'Atividades', 'Turmas', 'Conversas', 'Biblioteca']);
  await expect(page.getByRole('link', { name: 'Assistente de pesquisa' })).toHaveCount(0);
  // "Biblioteca" continua casando a própria rota e as que começam com ela (comportamento de sempre).
  await expect(principal.getByRole('link', { name: 'Biblioteca', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL('/login');
  await entrar(page, f.aluno.email);
  await page.goto('/biblioteca'); // sem instituição, o cabeçalho só existe em /biblioteca
  await expect(principal.getByRole('link')).toHaveText(['Painel', 'Recomendações', 'Biblioteca']);
  await expect(page.getByRole('link', { name: 'Assistente de pesquisa' })).toHaveCount(0);
  expect(erros).toEqual([]);
});
