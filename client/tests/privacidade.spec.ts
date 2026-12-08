import { concluirOnboarding } from './concluirOnboarding';
import { expect, test, type Page } from '@playwright/test';
import { escolasNavegacao } from '../../server/scripts/turmas-e2e.mjs';

async function entrar(page: Page, email: string, senha: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
}

test('descarta rascunho e resposta tardia ao mudar de escola', async ({ page }) => {
  test.setTimeout(90000);
  const fixture = await escolasNavegacao(),
    marcador = 'Observação fictícia desta distribuição';
  let liberar = () => {};
  try {
    await entrar(page, fixture.email, fixture.senha);
    await expect(page).toHaveURL('/professor/painel');
    const base = '/professor/atividades/' + fixture.atividadeId + '/aplicar';
    await page.goto(base);
    const seletor = page.getByRole('combobox', { name: 'Instituição' });
    await seletor.selectOption(fixture.escolas[0]);
    await page.locator('#turma').selectOption({ index: 1 });
    await page.locator('#data-inicio').fill('2026-11-01T08:00');
    await page.locator('#data-encerramento').fill('2026-12-31T18:00');
    await page.locator('#observacoes').fill(marcador);
    const botao = page.getByRole('button', { name: 'Aplicar Atividade', exact: true });
    await page.route('**/api/aplicacoes', (r) =>
      r.fulfill({ status: 503, json: { message: 'Falha de teste' } }),
    );
    await botao.click();
    await expect(page).toHaveURL(base + '/erro');
    expect(
      await page.evaluate(() => JSON.stringify([history.state, localStorage, sessionStorage])),
    ).not.toContain(marcador);
    await page.getByRole('button', { name: 'Tentar Novamente' }).click();
    await expect(page.locator('#observacoes')).toHaveValue(marcador);
    await page.unroute('**/api/aplicacoes');
    const barreira = new Promise<void>((ok) => {
      liberar = ok;
    });
    await page.route('**/api/aplicacoes', async (r) => {
      await barreira;
      await r.fulfill({ status: 503, json: { message: 'Resposta atrasada' } });
    });
    const enviado = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/aplicacoes'));
    await botao.click();
    await enviado;
    const abrir = page.getByRole('button',{name:'Abrir configurações de acessibilidade'});
    await abrir.click();
    await page.getByRole('button',{name:'Grande',exact:true}).click();
    await page.keyboard.press('Escape');
    await seletor.selectOption(fixture.escolas[1]);
    await expect(page.locator('html')).toHaveAttribute('data-omnia-font-size','grande');
    const retorno = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/aplicacoes'),
    );
    liberar();
    await retorno;
    await seletor.selectOption(fixture.escolas[0]);
    await expect(page.locator('#observacoes')).toHaveValue('');
    await expect(page).toHaveURL(base);
  } finally {
    liberar();
    await fixture.limpar();
  }
});

test('logout em outra aba limpa identidade, legado e histórico operacional', async ({ page, context }) => {
  const senha = process.env.SEED_PASSWORD!;
  await page.goto('/login');
  await page.evaluate(() => {
    localStorage.setItem('omnia:rascunho-aplicacao:antigo', 'texto fictício');
    sessionStorage.setItem('omnia:respostas-aluno', 'texto fictício');
  });
  await entrar(page, 'professor@omnia.example', senha);
  await expect(page).toHaveURL('/professor/painel');
  expect(
    await page.evaluate(() => [
      localStorage.getItem('omnia:rascunho-aplicacao:antigo'),
      sessionStorage.getItem('omnia:respostas-aluno'),
    ]),
  ).toEqual([null, null]);
  await page.goto('/perfil');
  await expect(page.getByText('professor@omnia.example', { exact: true })).toBeVisible();
  await page.getByRole('button',{name:'Abrir configurações de acessibilidade'}).click();
  await page.getByRole('button',{name:'Muito grande',exact:true}).click();
  await page.keyboard.press('Escape');
  const segunda = await context.newPage();
  await segunda.goto('/professor/painel');
  await expect(segunda.locator('html')).toHaveAttribute('data-omnia-font-size','muito_grande');
  await segunda.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.locator('html')).toHaveAttribute('data-omnia-font-size','padrao');
  await entrar(segunda, 'admin@omnia.example', senha);
  await expect(segunda).toHaveURL('/administracao');
  await segunda.getByRole('link', { name: /notifica/i }).click();
  await expect(segunda).toHaveURL('/notificacoes');
  await page.goBack();
  await expect(page.getByText('professor@omnia.example', { exact: true })).toHaveCount(0);
  await page.goto('/perfil');
  await expect(page.getByText('admin@omnia.example', { exact: true })).toBeVisible();
});
