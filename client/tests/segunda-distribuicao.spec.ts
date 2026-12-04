import { expect, test, type Page } from '@playwright/test';
import { auditarAxe } from './auditarAxe';
import { distribuicaoE2E } from '../../server/scripts/distribuicao-e2e.mjs';

async function entrar(page: Page, email: string, senha: string, destino: RegExp) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(destino);
}

// Uma atividade validada pode ser distribuída mais de uma vez pela interface.
test('professor distribui a mesma atividade duas vezes e o aluno escolhe a distribuição', async ({
  page,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(10000);
  const fx = await distribuicaoE2E();
  const dia = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const detalhes = `/professor/atividades/${fx.atividadeId}`;
  const aplicar = page.getByRole('button', { name: 'Aplicar Atividade', exact: true });

  // Botão dos detalhes -> formulário -> POST /api/aplicacoes.
  async function distribuir(inicio: string, fim: string, anteriores: number) {
    await page.goto(detalhes);
    await expect(aplicar).toBeEnabled();
    await aplicar.click();
    await expect(page).toHaveURL(detalhes + '/aplicar');
    const nota = page.getByText(/^Esta atividade já tem \d+ distribuiç/);
    if (anteriores === 0) await expect(nota).toHaveCount(0);
    else
      await expect(nota).toHaveText(
        `Esta atividade já tem ${anteriores} ${anteriores === 1 ? 'distribuição' : 'distribuições'}.`,
      );
    await page.locator('#turma').selectOption({ index: 1 });
    await page.getByRole('radio', { name: /Turma Completa/ }).check();
    await page.locator('#data-inicio').fill(inicio + 'T08:00');
    await page.locator('#data-encerramento').fill(fim + 'T18:00');
    const resposta = page.waitForResponse(
      (r) => r.url().endsWith('/api/aplicacoes') && r.request().method() === 'POST',
    );
    await aplicar.click();
    const feita = await resposta;
    expect(feita.status()).toBe(201);
    await expect(page).toHaveURL(/aplicar\/sucesso/);
    return (await feita.json()).data as { id: string; alunosIds: string[] };
  }

  try {
    await entrar(page, fx.professor.email, fx.professor.senha, /\/professor\//);
    await page.goto(detalhes);
    await expect(page.getByRole('heading', { name: fx.tituloAtividade, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Atividade distribuída/ })).toHaveCount(0);

    const primeira = await distribuir(dia(-1), dia(1), 0);
    expect(primeira.alunosIds).toHaveLength(1);

    // Depois da primeira distribuição o botão continua habilitado e descreve o estado.
    await page.goto(detalhes);
    await expect(page.getByRole('heading', { name: fx.tituloAtividade, exact: true })).toBeVisible();
    await expect(aplicar).toBeEnabled();
    await expect(page.getByRole('heading', { name: 'Atividade distribuída 1 vez' })).toBeVisible();
    await expect(aplicar).toHaveAccessibleDescription(
      'Esta atividade já foi distribuída. Você pode distribuí-la novamente para outra turma ou período.',
    );

    // O aluno só vê distribuições em vigor; a sobreposição de períodos na mesma turma é permitida.
    const segunda = await distribuir(dia(-2), dia(3), 1);
    expect(segunda.id).not.toBe(primeira.id);
    expect(segunda.alunosIds).toHaveLength(1);

    // Resumo: as duas distribuições, da mais recente para a mais antiga.
    await page.goto(detalhes);
    await expect(page.getByText('Distribuída', { exact: true })).toBeVisible();
    const resumo = page.getByRole('region', { name: 'Atividade distribuída 2 vezes' });
    await expect(resumo).toBeVisible();
    const itens = resumo.getByRole('listitem');
    await expect(itens).toHaveCount(2);
    await expect(itens.nth(0).getByRole('heading', { level: 3 })).toHaveText('Distribuição 2: Turma de ensaio');
    await expect(itens.nth(1).getByRole('heading', { level: 3 })).toHaveText('Distribuição 1: Turma de ensaio');
    for (const item of await itens.all()) {
      await expect(item.getByText('Versão 1', { exact: true })).toBeVisible();
      await expect(item.getByText('Distribuída em', { exact: true })).toBeVisible();
      await expect(item.getByText('Turma inteira — 1 alunos', { exact: true })).toBeVisible();
    }
    await expect(aplicar).toBeEnabled();
    await auditarAxe(page, 'detalhes: duas distribuições');

    // Aluno: um cartão por distribuição e, na URL antiga, a escolha entre as duas.
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL(/login$/);
    await entrar(page, fx.aluno.email, fx.aluno.senha, /\/aluno\//);
    const cartoes = page
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: fx.tituloAtividade, exact: true }) });
    await expect(cartoes).toHaveCount(2);
    await page.goto('/aluno/atividades/' + fx.atividadeId + '/executar');
    await expect(page.getByRole('heading', { name: 'Escolha a distribuição' })).toBeVisible();
    for (const id of [primeira.id, segunda.id])
      await expect(page.locator(`a[href="/aluno/aplicacoes/${id}/executar"]`)).toBeVisible();
    await auditarAxe(page, 'aluno: escolher distribuição');
  } finally {
    await fx.limpar();
  }
});
