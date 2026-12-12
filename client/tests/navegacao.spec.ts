import { test, expect } from '@playwright/test';
import { obterTrilhaInterna, obterSecaoAtiva } from '../src/routes/trilhaNavegacao';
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
  expect(obterTrilhaInterna('/biblioteca/assistente', 'aluno', true).at(-1)?.rotulo).toBe('Recomendações');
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

test('seção ativa é exclusiva e respeita as rotas de todos os perfis', () => {
  const casos = [
    ['aluno', '/aluno/painel', true, '/aluno/painel'],
    ['aluno', '/aluno/aplicacoes/a/executar', true, '/aluno/painel'],
    ['aluno', '/aluno/atividades/a/feedback', true, '/aluno/painel'],
    ['aluno', '/biblioteca/assistente', true, '/biblioteca/assistente'],
    ['aluno', '/recomendacoes', false, '/recomendacoes'],
    ['aluno', '/biblioteca', true, '/biblioteca'],
    ['professor', '/professor/painel', true, '/professor/painel'],
    ['professor', '/professor/atividades/a/editar', true, '/professor/atividades'],
    ['professor', '/professor/atividades/a/aplicar/sucesso', true, '/professor/atividades'],
    ['professor', '/professor/turmas/a/alunos/b', true, '/professor/turmas'],
    ['professor', '/professor/acompanhamento', true, '/professor/turmas'],
    ['professor', '/conversas', true, '/conversas'],
    ['professor', '/biblioteca/assistente', true, '/biblioteca/assistente'],
    ['professor', '/biblioteca', true, '/biblioteca'],
    ['psicologo', '/psicologo/curadoria/a/ajustes', true, '/psicologo/curadoria'],
    ['psicologo', '/psicologo/historico', true, '/psicologo/historico'],
    ['admin', '/administracao', true, '/administracao'],
    ['admin', '/biblioteca/assistente', true, null],
    ['aluno', '/biblioteca/assistente', false, null],
    ['aluno', '/professor/turmas/a', true, null],
    ['professor', '/inexistente', true, null],
  ] as const;
  for (const [perfil, rota, flag, esperado] of casos) expect(obterSecaoAtiva(rota, perfil, flag)).toBe(esperado);
  for (const perfil of ['aluno', 'professor', 'psicologo', 'admin'] as const) {
    expect(obterSecaoAtiva('/notificacoes', perfil, true)).toBe('/notificacoes');
    expect(obterSecaoAtiva('/perfil', perfil, true)).toBe('/perfil');
  }
});
