import { concluirOnboarding } from './concluirOnboarding';
import { expect, test } from '@playwright/test';

// Defeito D1 (relatório 544): no painel do professor, a 390 px, um título comprido em "Atividades recentes" empurrava o cartão para fora da
// tela (rolagem horizontal). O título usa `truncate` (não quebra linha); numa grade de uma coluna sem `minmax(0, 1fr)` a coluna cresce até o
// tamanho do texto inteiro. Os dados de teste não trazem título comprido, então a resposta de GET /api/atividades é substituída por quatro
// atividades fictícias (nada é gravado; as demais chamadas do painel são as reais).
const TITULO_LONGO = 'Rosa dos ventos e pontos cardeais na sala de aula com orientação por mapas e bússolas feitas à mão';

function atividadesFicticias() {
  return [1, 2, 3, 4].map((n) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    titulo: `${TITULO_LONGO} (${n})`,
    disciplina: 'Geografia',
    nivelEnsino: '6º ano',
    tempoEstimadoMinutos: 30,
    atipicidade: 'geral',
    status: 'validada',
    enviadaEm: `2026-12-0${n}T12:00:00.000Z`,
  }));
}

for (const largura of [390, 320]) {
  test(`painel do professor sem rolagem horizontal a ${largura} px, com títulos longos nas atividades recentes`, async ({ page }) => {
    const senha = process.env.SEED_PASSWORD;
    if (!senha) throw new Error('Configure SEED_PASSWORD.');
    await page.route(/\/api\/atividades(\?.*)?$/, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: { success: true, data: atividadesFicticias() } }) : route.continue(),
    );
    await page.setViewportSize({ width: largura, height: 844 });
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill('professor@omnia.example');
    await page.getByLabel('Senha', { exact: true }).fill(senha);
    await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
    await expect(page).toHaveURL(/\/professor\/painel$/);
    // Garante que a resposta substituída chegou à tela: sem isto o teste passaria sem exercitar o defeito.
    const titulos = page.getByRole('heading', { level: 3, name: new RegExp(`^${TITULO_LONGO}`) });
    await expect(titulos).toHaveCount(4);

    const medidas = await page.evaluate(() => {
      const raiz = document.documentElement;
      const excedentes = [...document.querySelectorAll('body *')]
        .filter((el) => el.getBoundingClientRect().right > raiz.clientWidth + 0.5)
        .slice(0, 8)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)}`);
      return { largura: raiz.scrollWidth, janela: raiz.clientWidth, excedentes };
    });
    expect(medidas.largura, `rolagem horizontal a ${largura} px; elementos fora da tela: ${JSON.stringify(medidas.excedentes)}`).toBeLessThanOrEqual(medidas.janela);
    expect(medidas.excedentes).toEqual([]);

    // O título continua em uma linha, cortado com reticências, e o cartão cabe na tela.
    const primeiro = titulos.first();
    const caixa = (await primeiro.boundingBox())!;
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    expect(await primeiro.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).textOverflow === 'ellipsis')).toBe(true);
  });
}
