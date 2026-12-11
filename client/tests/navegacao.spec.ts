import { test, expect } from '@playwright/test';
import { obterTrilhaInterna } from '../src/routes/trilhaNavegacao';
import { concluirOnboarding } from './concluirOnboarding';

test('hierarquia de atividades e turmas preserva os identificadores somente nos links', () => {
  expect(obterTrilhaInterna('/professor/turmas/turma-1/alunos/aluno-2', 'professor', false)).toEqual([
    { rotulo: 'Painel do professor', rota: '/professor/painel' },
    { rotulo: 'Minhas turmas', rota: '/professor/turmas' },
    { rotulo: 'Detalhes da turma', rota: '/professor/turmas/turma-1' },
    { rotulo: 'Detalhes do aluno' },
  ]);
  expect(obterTrilhaInterna('/professor/atividades/a%20b/aplicar/sucesso', 'professor', false).slice(-2)).toEqual([
    { rotulo: 'Aplicar atividade', rota: '/professor/atividades/a%20b/aplicar' },
    { rotulo: 'Confirmação de envio' },
  ]);
  expect(obterTrilhaInterna('/psicologo/curadoria/abc/ajustes', 'psicologo', false).map(i => i.rotulo)).toEqual(['Curadoria', 'Revisar atividade', 'Solicitar ajustes']);
  expect(obterTrilhaInterna('/aluno/aplicacoes/abc/feedback', 'aluno', false)).toEqual([{ rotulo: 'Painel do aluno', rota: '/aluno/painel' }, { rotulo: 'Feedback da atividade' }]);
  expect(obterTrilhaInterna('/biblioteca/assistente', 'aluno', false).at(-1)?.rotulo).toBe('Página não encontrada');
  expect(obterTrilhaInterna('/biblioteca/assistente', 'aluno', true).at(-1)?.rotulo).toBe('Assistente de pesquisa');
  expect(obterTrilhaInterna('/administracao', 'admin', false)).toEqual([{ rotulo: 'Administração' }]);
});

test('trilha pública mantém os links úteis e não inclui dados de redefinição', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/recuperar-senha');
  const trilha = page.getByRole('navigation', { name: 'Caminho de navegação' });
  await expect(trilha.locator('[aria-current="page"]')).toHaveText('Recuperar senha');
  await trilha.getByRole('link', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL('/login');
  await expect(trilha.locator('[aria-current="page"]')).toHaveText('Entrar');
  await trilha.getByRole('link', { name: 'Início', exact: true }).click();
  await expect(page).toHaveURL('/');
});

for (const [perfil, painel, rotulo] of [
  ['aluno', '/aluno/painel', 'Painel do aluno'],
  ['professor', '/professor/painel', 'Painel do professor'],
  ['psicologo', '/psicologo/curadoria', 'Curadoria'],
  ['admin', '/administracao', 'Administração'],
]) {
  test(`trilha, teclado e retorno ao painel: ${perfil}`, async ({ page }) => {
    test.skip(!process.env.SEED_PASSWORD, 'Requer contas de demonstração e servidor local de testes');
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill(`${perfil}@omnia.example`);
    await page.getByLabel('Senha', { exact: true }).fill(process.env.SEED_PASSWORD!);
    await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
    await expect(page).toHaveURL(painel);
    await page.goto('/perfil');
    const trilha = page.getByRole('navigation', { name: 'Caminho de navegação' });
    await expect(trilha.locator('[aria-current="page"]')).toHaveText('Perfil e conta');
    const pular = page.getByRole('link', { name: 'Ir para o conteúdo principal' });
    await pular.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#omnia-conteudo')).toBeFocused();
    expect(await trilha.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await trilha.getByRole('link', { name: rotulo, exact: true }).click();
    await expect(page).toHaveURL(painel);
  });
}
