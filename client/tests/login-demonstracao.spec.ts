import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Aviso de ambiente de demonstração na tela de login (variável de COMPILAÇÃO VITE_AVISO_DEMONSTRACAO).
// Este spec lê a mesma variável do ambiente em que o Playwright roda e escolhe o teste certo:
//  - VITE_AVISO_DEMONSTRACAO=true (servidor de interface ligado com ela): o aviso aparece, com o texto exato, e o axe não acha violações;
//  - ausente ou diferente de "true" (o padrão de todos os outros specs): o aviso NÃO existe e a tela de login é a de sempre.
// A tela de login não precisa da API: sem ela a verificação de sessão falha de imediato e o formulário aparece.
const TEXTO = 'Ambiente de demonstração com dados fictícios. Não digite dados pessoais reais.';
const ligado = process.env.VITE_AVISO_DEMONSTRACAO === 'true';

test.describe('aviso de demonstração no login', () => {
  test('sem a variável: o aviso não existe e o login é o de sempre', async ({ page }) => {
    test.skip(ligado, 'ambiente com VITE_AVISO_DEMONSTRACAO=true');
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 2, name: 'Entre na sua conta' })).toBeVisible();
    await expect(page.getByText(TEXTO)).toHaveCount(0);
    await expect(page.getByTestId('aviso-demonstracao')).toHaveCount(0);
  });

  test('com a variável: aviso visível acima do formulário, texto exato, sem violações do axe (3 temas e 320 px)', async ({ page }) => {
    test.skip(!ligado, 'ambiente sem VITE_AVISO_DEMONSTRACAO=true');
    await page.goto('/login');
    const aviso = page.getByTestId('aviso-demonstracao');
    await expect(aviso).toBeVisible();
    await expect(aviso).toHaveText(TEXTO);
    await expect(page.getByRole('note').filter({ hasText: TEXTO })).toHaveCount(1);
    // Vem antes do formulário na ordem do documento (leitor de tela lê o aviso antes dos campos).
    const ordem = await page.evaluate(() => {
      const a = document.querySelector('[data-testid="aviso-demonstracao"]')!;
      const f = document.querySelector('form')!;
      return Boolean(a.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(ordem).toBe(true);
    // O texto não promete conformidade com lei nem tratamento de dados.
    expect((await aviso.innerText()).toLowerCase()).not.toMatch(/lgpd|conform|lei\b|privacidade/);

    for (const tema of ['claro', 'escuro', 'daltonico'] as const) {
      await page.evaluate((t) => {
        if (t === 'claro') document.documentElement.removeAttribute('data-omnia-theme');
        else document.documentElement.setAttribute('data-omnia-theme', t);
      }, tema);
      for (const largura of [1280, 320]) {
        await page.setViewportSize({ width: largura, height: 800 });
        await expect(aviso).toBeVisible();
        const r = await new AxeBuilder({ page }).analyze();
        expect(r.violations.map((v) => `${tema}/${largura}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
      }
    }
  });
});
