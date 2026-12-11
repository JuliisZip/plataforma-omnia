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

test('preferências atravessam login, onboarding e logout no mesmo navegador', async ({page}) => {
  let autenticado = false;
  const usuario = {id: 'teste-acessibilidade', nome: 'Pessoa de Teste', email: 'teste@omnia.example', perfil: 'professor'};
  await page.route('**/api/**', async route => {
    const caminho = new URL(route.request().url()).pathname;
    if (caminho.endsWith('/auth/browser/refresh')) return route.fulfill({status: autenticado ? 200 : 401, json: autenticado ? {data: {token: 'token-teste'}} : {success: false}});
    if (caminho.endsWith('/auth/browser/login')) {
      autenticado = true;
      return route.fulfill({json: {data: {token: 'token-teste', usuario}}});
    }
    if (caminho.endsWith('/auth/browser/logout')) {
      autenticado = false;
      return route.fulfill({json: {success: true}});
    }
    if (caminho.endsWith('/auth/me')) return route.fulfill({json: {data: usuario}});
    if (caminho.endsWith('/auth/instituicoes')) return route.fulfill({json: {data: [{id: 'escola-teste', nome: 'Escola de Teste'}]}});
    return route.fulfill({status: 503, json: {success: false}});
  });
  await page.goto('/login');
  await page.getByRole('button', {name: 'Abrir configurações de acessibilidade'}).click();
  await page.getByRole('button', {name: /^Escuro/}).click();
  await page.getByRole('button', {name: 'Muito grande', exact: true}).click();
  await page.getByRole('button', {name: 'Voz masculina'}).click();
  await page.keyboard.press('Escape');
  await page.getByLabel('E-mail', {exact: true}).fill(usuario.email);
  await page.getByLabel('Senha', {exact: true}).fill('senha-de-teste');
  await page.getByRole('button', {name: 'Entrar na plataforma', exact: true}).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByRole('button', {name: /^Escuro/})).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', {name: 'Muito grande', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', {name: 'Voz masculina'})).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', {name: 'Ir para meu espaço'}).click();
  await expect(page).toHaveURL(/\/professor\/painel$/);
  await expect(page.locator('header img').first()).toHaveAttribute('src', '/branding/02_omnia_logo_fundo_preto.svg');
  for (const largura of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({width: largura, height: 900});
    await expect(page.getByRole('button', {name: 'Abrir configurações de acessibilidade'})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
  }
  await page.getByRole('button', {name: 'Sair', exact: true}).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', 'escuro');
  await expect(page.locator('html')).toHaveAttribute('data-omnia-font-size', 'muito_grande');
});
