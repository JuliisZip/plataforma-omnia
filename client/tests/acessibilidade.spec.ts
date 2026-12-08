import { concluirOnboarding } from './concluirOnboarding';
import { auditarAxe } from './auditarAxe';
import { test, expect } from '@playwright/test';

test('diálogo, reflow e preferências nas quatro contas do dispositivo', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 800 });
  for (const [perfil, destino] of [
    ['professor','/professor/painel'], ['psicologo','/psicologo/curadoria'],
    ['aluno','/aluno/painel'], ['admin','/administracao'], ['professor','/professor/painel'],
  ]) {
    await page.goto('/login');
    await auditarAxe(page, 'login');
    await page.getByLabel('E-mail',{exact:true}).fill(perfil+'@omnia.example');
    await page.getByLabel('Senha',{exact:true}).fill(process.env.SEED_PASSWORD!);
    await page.getByRole('button',{name:'Entrar na plataforma',exact:true}).click();
    await concluirOnboarding(page);
    await expect(page).toHaveURL(destino);
    const abrir = page.getByRole('button',{name:'Abrir configurações de acessibilidade'});
    const conta = page.locator('header a[href="/perfil"]');
    const iniciais = (await conta.locator('[data-iniciais]').innerText()).trim();
    const nome = (await conta.locator('span').first().textContent())!.trim();
    await expect(conta).toHaveAccessibleName(iniciais+' '+nome+' — abrir perfil e conta');
    await expect(page.locator('header a').first()).toHaveAccessibleName(/^Omnia Educação inclusiva/);
    await abrir.focus();
    await page.keyboard.press('Enter');
    const modal = page.getByRole('dialog');
    const primeiro = modal.getByRole('button',{name:'Fechar configurações'});
    const ultimo = modal.getByRole('button',{name:'Restaurar configurações padrão'});
    await expect(primeiro).toBeFocused();
    await auditarAxe(page, 'preferências');
    await page.keyboard.press('Shift+Tab');
    await expect(ultimo).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(primeiro).toBeFocused();
    const grande = modal.getByRole('button',{name:'Muito grande',exact:true});
    if(perfil !== 'professor') await expect(grande).toHaveAttribute('aria-pressed','false');
    if(perfil === 'professor' && await page.evaluate(()=>sessionStorage.getItem('prof-visitado'))) {
      await expect(grande).toHaveAttribute('aria-pressed','true');
    }
    for (const tamanho of ['Pequena','Padrão','Grande','Muito grande']) {
      const opcao = modal.getByRole('button',{name:tamanho,exact:true});
      await opcao.click();
      await expect(opcao).toHaveAttribute('aria-pressed','true');
    }
    await expect(grande).toBeFocused();
    await page.keyboard.press('Escape');
    await auditarAxe(page, 'painel ampliado');
    await expect(abrir).toBeFocused();
    await page.addStyleTag({content:'*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}'});
    await auditarAxe(page,'extra: espaçamento ampliado');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    if(perfil==='aluno'){
      await page.goto('/biblioteca');
      await expect(page.getByRole('heading',{name:'Biblioteca global'})).toBeVisible();
      const pesquisar=page.getByLabel('Pesquisar material');
      await pesquisar.focus(); await page.keyboard.type('Consulta ficticia');
      await expect(page.getByText('Nenhum material encontrado.')).toBeVisible();
      await auditarAxe(page,'biblioteca: pesquisa a 320 px');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    }
    if(perfil==='professor') await page.evaluate(()=>sessionStorage.setItem('prof-visitado','1'));
    await page.getByRole('button',{name:'Sair',exact:true}).click();
    await expect(page).toHaveURL('/login');
    await expect(page.locator('html')).toHaveAttribute('data-omnia-font-size','padrao');
  }
});
