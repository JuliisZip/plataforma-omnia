import { concluirOnboarding } from './concluirOnboarding';
import { expect, test } from '@playwright/test';
import { prepararVersaoBiblioteca } from '../../server/scripts/biblioteca-e2e.mjs';
import { auditarAxe } from './auditarAxe';

test('biblioteca global: autorização, estudo e cópia entre escolas pelo navegador', async ({ page }) => {
  test.setTimeout(120000);
  const f = await prepararVersaoBiblioteca();
  async function entrar(email: string, senha: string) {
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill(email);
    await page.getByLabel('Senha', { exact: true }).fill(senha);
    await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
    await expect(page).not.toHaveURL(/login$/);
  }
  const sair = async () => {
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL('/login');
  };
  await entrar(f.email, f.senha);
  await page.goto('/professor/atividades/' + f.atividade);
  await page.getByText('Compartilhamento na biblioteca global', { exact: true }).click();
  await page.getByLabel('Crédito profissional público').fill('Autoria profissional de ensaio');
  await page.getByLabel('Permitir cópia e adaptação').check();
  await page.getByLabel(/Revisei a prévia/).check();
  await page.getByRole('button', { name: 'Publicar versão' }).click();
  await expect(page.getByText('Material publicado na biblioteca global.')).toBeVisible();
  await sair();
  await entrar('aluno@omnia.example', process.env.SEED_PASSWORD!);
  await page.goto('/biblioteca');
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByLabel('Pesquisar material').fill(f.titulo);
  const estudar = page.getByText('Estudar material', { exact: true });
  await estudar.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Escolha uma forma', { exact: true })).toBeVisible();
  const fav = page.getByRole('button', { name: 'Favorito', exact: true });
  await fav.focus();
  await page.keyboard.press('Enter');
  await expect(fav).toHaveAttribute('aria-pressed', 'true');
  for (const tema of [/^Escuro/, /^Modo daltônico/, /^Claro/]) {
    await page.getByRole('button', { name: 'Abrir configurações de acessibilidade' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: tema }).click();
    await dialog.getByRole('button', { name: 'Muito grande', exact: true }).click();
    await page.keyboard.press('Escape');
    const estilo = await page.addStyleTag({
      content:
        '*{letter-spacing:.12em!important;word-spacing:.16em!important;line-height:1.5!important}p{margin-bottom:2em!important}',
    });
    await fav.focus();
    await expect(fav).toBeFocused();
    await auditarAxe(page, 'biblioteca: leitura ampliada em três temas');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await estilo.evaluate((el) => el.remove());
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await sair();
  await entrar('professor@omnia.example', process.env.SEED_PASSWORD!);
  await page.goto('/biblioteca');
  await page.getByLabel('Pesquisar material').fill(f.titulo);
  await expect(fav).toHaveAttribute('aria-pressed', 'false');
  await fav.click();
  await expect(fav).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Criar rascunho em/ }).click();
  await expect(page.getByText(/Material original: Autoria profissional de ensaio/)).toBeVisible();
  await page.goto('/biblioteca');
  await page.getByLabel('Pesquisar material').fill('porcentagem');
  const fonte = page.getByRole('link', {name:/Consultar na fonte/}).first();
  await expect(fonte).toBeVisible();
  await expect(fonte).toHaveAttribute('referrerpolicy','no-referrer');
  await fonte.focus();
  await expect(fonte).toBeFocused();
  await auditarAxe(page,'biblioteca: catálogo externo');
  await page.getByLabel('Pesquisar material').fill('de e para');
  await expect(page.getByRole('status')).toContainText('mais específico');
  await sair();
});
