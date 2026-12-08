import { concluirOnboarding } from '../concluirOnboarding';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { appendFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

// "Ver Histórico da Curadoria" (professor), com o backend REAL: a página HistoricoCuradoriaAtividadePage existia desde o commit 8ce0a02,
// mas a rota /professor/atividades/:id/historico-curadoria nunca foi registrada e o clique caía no 404. Este teste cria o estado real
// (atividade enviada, revisor designado, psicólogo pede ajustes) e confere o clique, a página renderizada, o console e o axe.
const SENHA = process.env.SEED_PASSWORD;
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => {
  if (!SENHA) throw new Error('Defina SEED_PASSWORD.');
});

async function entrar(page: Page, perfil: 'professor' | 'psicologo' | 'admin') {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(`${perfil}@omnia.example`);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA!);
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
  await expect(page).toHaveURL(perfil === 'admin' ? /\/administracao$/ : new RegExp(`/${perfil}/`));
}
async function sair(page: Page) {
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/login$/);
}

// Axe nos três temas, a 320 px, fonte Muito grande e espaçamento ampliado (mesmo procedimento da suíte de anexos).
const ESPACAMENTO = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
const SEM_TRANSICOES = '*,*::before,*::after{transition:none!important;animation:none!important}';
async function auditarTemas(page: Page, rotulo: string) {
  const tamanho = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 900 });
  const semTransicoes = await page.addStyleTag({ content: SEM_TRANSICOES });
  for (const tema of ['claro', 'escuro', 'daltonico', 'alto_contraste']) {
    await page.evaluate((t) => {
      document.documentElement.dataset.omniaTheme = t;
      document.documentElement.dataset.omniaFontSize = 'muito_grande';
    }, tema);
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', tema);
    const estilo = await page.addStyleTag({ content: ESPACAMENTO });
    await page.evaluate(() => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${rotulo}/${tema}: rolagem horizontal`).toBeLessThanOrEqual(320);
    const r = await new AxeBuilder({ page }).analyze();
    const itens = r.violations.flatMap((v) => v.nodes.map((n) => ({ regra: v.id, impacto: v.impact, alvo: n.target.join(' ') })));
    if (process.env.OMNIA_AXE_JSONL)
      await appendFile(process.env.OMNIA_AXE_JSONL, JSON.stringify({ tela: rotulo, tema, largura: 320, fonte: 'muito_grande', espacamento: true, violacoes: itens, incompletas: r.incomplete.map((i) => i.id) }) + '\n');
    // O contraste do tema escuro em componentes antigos é limitação declarada da certificação; qualquer outra violação, e qualquer uma nos temas claro e daltônico, reprova.
    const relevantes = itens.filter((i) => !(tema === 'escuro' && i.regra === 'color-contrast'));
    expect(relevantes, `${rotulo}/${tema}: violações`).toEqual([]);
    await estilo.evaluate((el) => el.remove());
  }
  await page.evaluate(() => {
    document.documentElement.dataset.omniaTheme = 'claro';
    document.documentElement.dataset.omniaFontSize = 'padrao';
  });
  await semTransicoes.evaluate((el) => el.remove());
  await page.setViewportSize(tamanho);
}

const titulo = `E2E Historico ${randomUUID()}`;
let atividadeId = '';

test('professor cria e envia a atividade, o admin designa e o psicólogo pede ajustes', async ({ page }) => {
  await entrar(page, 'professor');
  await page.goto('/professor/atividades');
  await page.getByRole('button', { name: /Nova atividade/i }).click();
  await page.locator('#nova-atividade-titulo').fill(titulo);
  await page.locator('#nova-atividade-disciplina').fill('Ciências');
  await page.locator('#nova-atividade-nivel').fill('5º Ano');
  await page.locator('#nova-atividade-atipicidade').selectOption('tea');
  await page.locator('#nova-atividade-duracao').fill('30');
  await page.locator('#nova-atividade-descricao').fill('Observar e comparar imagens.');
  await page.getByPlaceholder('Digite um objetivo').fill('Identificar semelhanças');
  await page.getByPlaceholder('Digite um objetivo').press('Enter');
  await page.getByPlaceholder('Digite uma instrução').fill('Compare as duas imagens');
  await page.getByPlaceholder('Digite uma instrução').press('Enter');
  const criada = page.waitForResponse((r) => r.url().endsWith('/api/atividades') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Salvar Rascunho', exact: true }).click();
  const resposta = await criada;
  expect(resposta.status()).toBe(201);
  atividadeId = (await resposta.json()).data.id as string;
  await page.goto(`/professor/atividades/${atividadeId}`);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: /Enviar para.*Curadoria/i }).click();
  await expect(page.locator('[role="status"]').filter({ hasText: 'enviada para a Curadoria' })).toBeVisible();
  await sair(page);

  await entrar(page, 'admin');
  const ficha = page.getByRole('article').filter({ hasText: titulo });
  await ficha.getByRole('button', { name: 'Designar revisor' }).click();
  await ficha.getByLabel('Psicólogo elegível').selectOption({ label: 'Demo psicologo' });
  await ficha.getByLabel('Motivo da designação').fill('Revisão do ensaio do histórico');
  await ficha.getByRole('button', { name: 'Confirmar designação' }).click();
  await expect(page.getByRole('status')).toContainText('Designação confirmada');
  await sair(page);

  await entrar(page, 'psicologo');
  await page.goto('/psicologo/curadoria');
  await page.getByRole('article').filter({ hasText: titulo }).getByRole('link', { name: 'Revisar Atividade' }).click();
  await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
  const caixas = await page.getByRole('checkbox').all();
  for (const caixa of caixas.slice(0, 3)) await caixa.check(); // 3 de 5 critérios atendidos: ajustes solicitados
  for (const c of ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes']) await page.locator(`#parecer-${c}`).fill('Parecer registrado no ensaio do histórico.');
  const decidida = page.waitForResponse((r) => r.url().endsWith(`/curadoria/${atividadeId}/solicitar-ajustes`));
  await page.getByRole('button', { name: 'Solicitar Ajustes', exact: true }).click();
  expect((await decidida).status()).toBe(200);
  // o psicólogo não acessa a tela do professor (mesma proteção das rotas vizinhas de /professor)
  await page.goto(`/professor/atividades/${atividadeId}/historico-curadoria`);
  await expect(page.getByRole('heading', { name: 'Acesso não permitido' })).toBeVisible();
  await expect(page.getByText('Erro 404')).toHaveCount(0);
  // a tela de acesso negado não tem o cabeçalho com o botão Sair: volta ao painel do psicólogo antes de sair
  await page.goto('/psicologo/curadoria');
  await sair(page);
});

test('professor clica em "Ver Histórico da Curadoria": a página abre (sem 404), mostra a atividade e o registro da curadoria, sem erros no console', async ({ page }) => {
  const erros: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));
  await entrar(page, 'professor');
  await page.goto(`/professor/atividades/${atividadeId}`);
  await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
  // O 401 da renovação de sessão no carregamento do /login é normal; só contam os erros a partir do clique no botão.
  erros.length = 0;
  await page.getByRole('button', { name: 'Ver Histórico da Curadoria' }).first().click();
  await expect(page).toHaveURL(new RegExp(`/professor/atividades/${atividadeId}/historico-curadoria$`));
  await expect(page.getByText('Erro 404')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
  await expect(page.getByText('Histórico da Curadoria', { exact: true }).first()).toBeVisible();
  const registro = page.getByRole('article').first();
  await expect(registro).toContainText('Ajustes Solicitados');
  await expect(registro).toContainText('Responsável:');
  await expect(registro).toContainText('Demo psicologo');
  await expect(registro).toContainText('Critérios atendidos:');
  // abre os pareceres do registro
  await registro.getByRole('button', { expanded: false }).first().click();
  await expect(page.getByRole('heading', { name: 'Avaliação dos Critérios' })).toBeVisible();
  await expect(page.getByText('Parecer registrado no ensaio do histórico.').first()).toBeVisible();
  await auditarTemas(page, 'histórico da curadoria (professor)');
  expect(erros, 'erros de console ou da página').toEqual([]);
});
