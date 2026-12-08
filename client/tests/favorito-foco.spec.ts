import { concluirOnboarding } from './concluirOnboarding';
import { expect, test } from '@playwright/test';
import { prepararVersaoBiblioteca } from '../../server/scripts/biblioteca-e2e.mjs';

// Ativar "Favorito" pelo teclado alterna aria-pressed e mantém o foco no próprio botão,
// para que a pessoa possa ativá-lo de novo sem procurar o controle outra vez.
test('favorito da biblioteca alterna pelo teclado sem perder o foco', async ({ page }) => {
  test.setTimeout(90000);
  const f = await prepararVersaoBiblioteca();
  const entrar = async (email: string, senha: string) => {
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill(email);
    await page.getByLabel('Senha', { exact: true }).fill(senha);
    await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
    await expect(page).not.toHaveURL(/login$/);
  };
  await entrar(f.email, f.senha);
  await page.goto('/professor/atividades/' + f.atividade);
  await page.getByText('Compartilhamento na biblioteca global', { exact: true }).click();
  await page.getByLabel(/Revisei a prévia/).check();
  await page.getByRole('button', { name: 'Publicar versão' }).click();
  await expect(page.getByText('Material publicado na biblioteca global.')).toBeVisible();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/login$/);

  await entrar('aluno@omnia.example', process.env.SEED_PASSWORD!);
  await page.goto('/biblioteca');
  await page.getByLabel('Pesquisar material').fill(f.titulo);
  const ficha = page.getByRole('article').filter({ has: page.getByRole('heading', { name: f.titulo, exact: true }) });
  const fav = ficha.getByRole('button', { name: 'Favorito', exact: true });
  await expect(fav).toHaveAttribute('aria-pressed', 'false');
  await fav.focus();
  await page.keyboard.press('Enter');
  await expect(fav).toHaveAttribute('aria-pressed', 'true');
  await expect(fav).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(fav).toHaveAttribute('aria-pressed', 'false');
  await expect(fav).toBeFocused();

  // Limpeza pela interface: retira a publicação de teste para não interferir nas buscas de outros testes.
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/login$/);
  await entrar(f.email, f.senha);
  await page.goto('/professor/atividades/' + f.atividade);
  await page.getByText('Compartilhamento na biblioteca global', { exact: true }).click();
  await page.getByRole('button', { name: 'Retirar publicação' }).click();
  await expect(page.getByText(/Publicação retirada/)).toBeVisible();
});
