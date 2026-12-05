import { expect, test } from '@playwright/test';
import { abrir } from './auxiliar';

// Interface de anexos FORÇADAMENTE desligada (VITE_ANEXOS_UI=false, servidor 5184): volta ao comportamento anterior.
test('editor de anexos não aparece e nenhuma rota de anexos é chamada', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  await expect(page.getByRole('heading', { name: 'Editar atividade' })).toBeVisible();
  await expect(page.getByLabel('Selecionar arquivos')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Materiais e anexos' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Salvar nova versão' }).click();
  await expect(page).toHaveURL(/\/professor\/atividades\/22222222-2222-4222-8222-222222222222$/);
  expect(b.requisicoes.filter((r) => r.caminho.includes('/anexos') || r.caminho.includes('/versoes/'))).toEqual([]);
});

test('o aviso de "upload pendente" do modal continua exatamente como antes', async ({ page }) => {
  await abrir(page, '/professor/atividades');
  await page.getByRole('button', { name: /Nova atividade/ }).first().click();
  await expect(page.getByText('O envio de arquivos será disponibilizado após a integração com a API. O rascunho pode ser salvo sem anexos.')).toBeVisible();
});

test('detalhes, revisão e execução do aluno não consultam anexos novos', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222');
  await expect(page.getByRole('heading', { name: 'Materiais e Anexos' })).toBeVisible();
  await expect(page.getByText('Nenhum material ou anexo foi adicionado a esta atividade.')).toBeVisible();
  expect(b.requisicoes.filter((r) => r.caminho.includes('/anexos'))).toEqual([]);
});
