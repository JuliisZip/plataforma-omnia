import { concluirOnboarding } from './concluirOnboarding';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { prepararAssistente, prepararPaginacao } from '../../server/scripts/assistente-e2e.mjs';
import { auditarAxe } from './auditarAxe';
import { monitorarConsole } from './consoleDoAssistente';

// Tela do assistente de pesquisa (E9) com o backend REAL (API e banco descartável subidos pelo script de ambiente), com a API SIMULADA só
// nos estados de erro, limite e indisponível. Exige a interface ligada (VITE_ASSISTENTE_UI=true) e ASSISTENTE_ATIVO=true na API.
// Variáveis opcionais: OMNIA_AXE_JSONL (resultado do axe por estado e tema, como nos outros specs) e OMNIA_CAPTURAS (pasta das capturas).
// Todas as consultas são sintéticas; nenhuma é texto de pessoa real e as capturas não trazem dado pessoal.
const ROTA_API = '**/api/biblioteca/assistente/pesquisa';
const TEMAS = [['Claro', 'claro'], ['Escuro', 'escuro'], ['Modo daltônico', 'daltonico']] as const;
const CAPTURAS = process.env.OMNIA_CAPTURAS;
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
// O navegador registra no console a resposta HTTP de erro de uma chamada (404, 429, 500) mesmo quando o código a trata. Só nos testes que
// SIMULAM essas respostas esta mensagem do próprio navegador é aceita; qualquer outra mensagem de erro do console reprova o teste.
const RECURSO_COM_ERRO_HTTP = /^Failed to load resource: the server responded with a status of (404|429|500).* @ .*\/assistente\/pesquisa$/;

// Cada teste audita estados em três temas (axe e captura) e leva de 7 a 15 s; o limite padrão de 30 s não deixa folga com a máquina ocupada.
test.describe.configure({ timeout: 90_000 });

let f: Awaited<ReturnType<typeof prepararAssistente>>;
test.beforeAll(async () => {
  f = await prepararAssistente();
  await prepararPaginacao(); // 21 publicações do mesmo tema ("Poliedro de cristal"): 20 na página 1 e 1 na página 2
});

async function entrar(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(f.senha);
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
  await expect(page).not.toHaveURL(/login$/);
}
async function irParaAssistente(page: Page, email = f.professor.email) {
  await entrar(page, email);
  await page.goto('/biblioteca/assistente');
  await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toBeVisible();
}
async function definirTema(page: Page, nome: (typeof TEMAS)[number][0], fonte?: string) {
  await page.getByRole('button', { name: 'Abrir configurações de acessibilidade' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: new RegExp('^' + nome) }).click();
  if (fonte) await dialog.getByRole('button', { name: fonte, exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}
async function pesquisar(page: Page, texto: string) {
  await page.getByLabel('Descreva o tema da atividade').fill(texto);
  await page.getByRole('button', { name: 'Pesquisar', exact: true }).click();
}
// Volta ao topo antes de auditar e de capturar: depois de "Ir para os resultados" a página fica rolada e o cabeçalho fixo cobriria o topo (o axe
// não decide o contraste de elementos cobertos e a captura de página inteira sairia com o cabeçalho no meio).
const noTopo = (page: Page) => page.evaluate(() => window.scrollTo(0, 0));
async function auditar(page: Page, estado: string): Promise<string[]> {
  await noTopo(page);
  await auditarAxe(page, estado);
  const r = await new AxeBuilder({ page }).analyze();
  // Itens "incompletos" (o axe não decide sozinho): registrados à parte, com os elementos, para revisão manual.
  if (process.env.OMNIA_AXE_JSONL && r.incomplete.length)
    await appendFile(process.env.OMNIA_AXE_JSONL + '.incompletas', JSON.stringify({ estado, tema: await page.locator('html').getAttribute('data-omnia-theme'), incompletas: r.incomplete.map((v) => ({ regra: v.id, alvos: v.nodes.map((n) => n.target.join(' ')), dado: v.nodes[0]?.any[0]?.message ?? v.nodes[0]?.failureSummary })) }) + '\n');
  return r.violations.map((v) => `${estado}: ${v.id} (${v.impact}) em ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}
async function capturar(page: Page, estado: string, sufixo: string) {
  if (CAPTURAS) await noTopo(page);
  if (CAPTURAS) await page.screenshot({ path: join(CAPTURAS, `${estado}_${sufixo}.png`), fullPage: true });
}
// Audita o estado atual nos três temas (axe + captura) e, se pedido, em 320 px no tema claro. Devolve as violações encontradas.
async function emTresTemas(page: Page, estado: string, opcoes: { largura320?: boolean } = {}): Promise<string[]> {
  const violacoes: string[] = [];
  for (const [nome, valor] of TEMAS) {
    await definirTema(page, nome);
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', valor);
    violacoes.push(...(await auditar(page, `assistente: ${estado} [${valor}]`)));
    await capturar(page, estado, valor);
  }
  if (opcoes.largura320) {
    await definirTema(page, 'Claro');
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${estado}: rolagem horizontal em 320 px`).toBeLessThanOrEqual(320);
    violacoes.push(...(await auditar(page, `assistente: ${estado} [320 px]`)));
    await capturar(page, estado, '320');
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  await definirTema(page, 'Claro');
  return violacoes;
}

test('acesso: /recomendacoes leva professor e aluno ao assistente; psicólogo e administrador são redirecionados e a página reservada continua', async ({ page }) => {
  const erros = monitorarConsole(page);
  for (const email of [f.professor.email, f.aluno.email]) {
    await entrar(page, email);
    await page.goto('/recomendacoes');
    await expect(page).toHaveURL(/\/biblioteca\/assistente$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toBeVisible();
    await page.goto('/biblioteca/assistente');
    await expect(page).toHaveURL(/\/biblioteca\/assistente$/);
    // Menu (sem login a mais: o limite de tentativas por IP é compartilhado e este spec já usa quase todo ele). O professor ganha "Assistente de
    // pesquisa" depois de "Biblioteca"; o aluno segue com "Recomendações". Usuários sem instituição só têm cabeçalho em /biblioteca (e subrotas).
    const principal = page.getByRole('navigation', { name: 'Navegação principal', exact: true });
    const assistente = principal.getByRole('link', { name: 'Assistente de pesquisa', exact: true });
    const biblioteca = principal.getByRole('link', { name: 'Biblioteca', exact: true });
    if (email === f.professor.email) {
      await expect(principal.getByRole('link')).toHaveText(['Painel', 'Atividades', 'Turmas', 'Conversas', 'Biblioteca', 'Assistente de pesquisa']);
      await expect(assistente).toHaveAttribute('aria-current', 'page'); // só ele é a página atual, nada marcado em dobro
      await expect(biblioteca).not.toHaveAttribute('aria-current', 'page');
      await biblioteca.click();
      await expect(page).toHaveURL(/\/biblioteca$/);
      await expect(biblioteca).toHaveAttribute('aria-current', 'page');
      await expect(assistente).not.toHaveAttribute('aria-current', 'page');
      await assistente.focus(); // alcançável pelo teclado
      await expect(assistente).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/biblioteca\/assistente$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toBeVisible();
      await page.setViewportSize({ width: 390, height: 800 }); // navegação móvel com o mesmo item
      await expect(page.getByRole('navigation', { name: 'Navegação principal móvel', exact: true }).getByRole('link')).toHaveText(['Painel', 'Atividades', 'Turmas', 'Conversas', 'Biblioteca', 'Assistente de pesquisa']);
      await page.setViewportSize({ width: 1280, height: 720 });
    } else {
      await expect(principal.getByRole('link')).toHaveText(['Painel', 'Recomendações', 'Biblioteca']);
    }
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL('/login');
  }
  for (const [email, painel] of [[f.psicologo.email, /\/psicologo\//], [f.admin.email, /\/administracao/]] as const) {
    await entrar(page, email);
    await expect(page.getByRole('navigation', { name: 'Navegação principal', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Assistente de pesquisa' })).toHaveCount(0); // psicólogo e administrador não ganham o item
    await page.goto('/biblioteca/assistente');
    await expect(page).toHaveURL(painel); // redirecionado ao próprio painel
    await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toHaveCount(0);
    await page.goto('/recomendacoes');
    await expect(page).toHaveURL(/\/recomendacoes$/); // continua como está
    await expect(page.getByRole('heading', { level: 1, name: 'Recomendação Inteligente' })).toBeVisible();
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL('/login');
  }
  await page.goto('/biblioteca/assistente');
  await expect(page).toHaveURL(/login$/); // sem sessão
  expect(erros).toEqual([]);
});

test('estado inicial: foco no h1, aviso fixo ANTES do campo, rótulo, região de busca e descrição ligada ao campo', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toBeFocused();
  await expect(page).toHaveTitle('Assistente de pesquisa | Omnia');
  const busca = page.getByRole('search', { name: 'Pesquisar materiais com o assistente' });
  await expect(busca).toBeVisible();
  const campo = page.getByLabel('Descreva o tema da atividade');
  await expect(campo).toHaveAttribute('aria-describedby', /aviso-dados-pessoais.*instrucoes-busca/);
  const avisoAntes = await page.evaluate(() => {
    const aviso = document.getElementById('aviso-dados-pessoais')!;
    const input = document.getElementById('campo-busca')!;
    return !!(aviso.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(avisoAntes).toBe(true);
  await expect(page.locator('#aviso-dados-pessoais')).toContainText('Não digite dados pessoais');
  await expect(page.locator('#instrucoes-busca')).toContainText('Digite o tema, a disciplina e a série.');
  expect(await page.locator('main').count()).toBe(1);
  expect(await page.locator('h1').count()).toBe(1);
  // Campo vazio: orientação ligada ao campo e foco nele; nada é enviado.
  let chamadas = 0;
  await page.route(ROTA_API, (r) => { chamadas++; return r.continue(); });
  await page.getByRole('button', { name: 'Pesquisar', exact: true }).click();
  await expect(page.locator('#erro-campo')).toHaveText('Digite o tema da atividade antes de pesquisar.');
  await expect(campo).toBeFocused();
  expect(chamadas).toBe(0);
  await campo.fill('');
  const violacoes = await emTresTemas(page, 'inicial', { largura320: true });
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('carregando: botão desabilitado com "Pesquisando…" anunciado em região viva e foco que não se perde', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await page.route(ROTA_API, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
  const botao = page.getByRole('button', { name: 'Pesquisar', exact: true });
  await page.getByLabel('Descreva o tema da atividade').fill('frações equivalentes');
  await botao.focus();
  await page.keyboard.press('Enter');
  const ocupado = page.getByRole('button', { name: 'Pesquisando…', exact: true });
  await expect(ocupado).toBeDisabled();
  await expect(ocupado).toBeFocused(); // o foco continua no botão (aria-disabled, não disabled)
  await expect(page.getByRole('status')).toHaveText('Pesquisando…');
  const violacoes = await emTresTemas(page, 'carregando');
  await expect(page.getByRole('status')).toContainText('materiais validados', { timeout: 15000 });
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('resultado interno: contagem na região viva, "Como entendi sua busca", grupos e artigos, foco não roubado e botão "Ir para os resultados"', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page, f.aluno.email);
  await pesquisar(page, 'frações equivalentes');
  await expect(page.getByRole('status')).toHaveText('3 materiais validados.');
  await expect(page.getByRole('button', { name: 'Pesquisar', exact: true })).toBeFocused(); // o foco não foi roubado
  await expect(page.getByRole('heading', { level: 2, name: 'Como entendi sua busca' })).toBeVisible();
  await expect(page.getByText('Texto usado na busca:')).toContainText('frações equivalentes');
  await expect(page.getByRole('heading', { level: 2, name: 'Materiais validados do Omnia' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Referências externas do catálogo local' })).toHaveCount(0);
  await expect(page.locator('article h3')).toHaveCount(3); // dois pela busca literal e um pelo sinônimo ("fração" aciona "porção")
  await expect(page.getByText('Sinônimos acrescentados à busca: 1.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Frações equivalentes na reta' })).toBeVisible();
  await page.getByText('Estudar material').first().click();
  await expect(page.getByRole('heading', { level: 4, name: 'Objetivos' }).first()).toBeVisible();
  await page.getByText('Estudar material').first().click();
  await page.getByRole('button', { name: 'Ir para os resultados' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Materiais validados do Omnia' })).toBeFocused();
  await expect(page.getByText(/^Buscas restantes: \d+ neste minuto, \d+ hoje\.$/)).toBeVisible();
  const violacoes = await emTresTemas(page, 'interno', { largura320: true });
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('resultado externo: grupo próprio, aviso de que não passou pela curadoria e link sem referrer', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await pesquisar(page, 'problemas de razões e proporção');
  await expect(page.getByRole('status')).toHaveText('1 referência externa.');
  await expect(page.getByRole('heading', { level: 2, name: 'Referências externas do catálogo local' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Materiais validados do Omnia' })).toHaveCount(0);
  await expect(page.getByText('Referência externa, sem validação pela curadoria do Omnia.')).toBeVisible();
  // O nome acessível do link inclui "abre em nova aba" (o texto também é visível); o link abre em outra aba sem referrer e sem window.opener.
  const link = page.getByRole('link', { name: /^Consultar na fonte: .*\(abre em nova aba\)$/ });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('referrerpolicy', 'no-referrer');
  const rel = ((await link.getAttribute('rel')) ?? '').split(/\s+/);
  expect(rel).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
  await expect(link).toContainText('(abre em nova aba)');
  await page.getByRole('button', { name: 'Ir para os resultados' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Referências externas do catálogo local' })).toBeFocused();
  const violacoes = await emTresTemas(page, 'externo');
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('sem resultado e reformular: mensagens, termos não encontrados e nenhum grupo de resultados', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  // tema fora do catálogo externo (ampliado para 30 fichas na etapa 552; 'equações' passou a casar com fichas reais) e fora das fixtures
  await pesquisar(page, 'logaritmos e trigonometria');
  await expect(page.getByRole('status')).toHaveText('Nenhum material encontrado.');
  await expect(page.getByText(/^Estas palavras não apareceram em nenhum material: .*logaritmos.*Tente reformular a busca\.$/)).toBeVisible();
  await expect(page.locator('article')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ir para os resultados' })).toHaveCount(0);
  let violacoes = await emTresTemas(page, 'vazio', { largura320: true });
  await pesquisar(page, 'atividades');
  await expect(page.getByRole('status')).toHaveText('Informe um tema educacional mais específico.');
  violacoes = violacoes.concat(await emTresTemas(page, 'reformular'));
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('recusada: orientação da categoria sem repetir o texto, campo e memória limpos, foco na mensagem e nada guardado no navegador', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  const digitado = 'contato fulano.ficticio@escola.exemplo sobre frações';
  await pesquisar(page, digitado);
  const alerta = page.getByRole('alert');
  await expect(alerta).toHaveText('Sua busca parece conter um e-mail. Por segurança, não digite dados pessoais. Descreva só o tema da atividade.');
  await expect(alerta).toBeFocused();
  await expect(page.getByLabel('Descreva o tema da atividade')).toHaveValue('');
  const conteudo = await page.content();
  expect(conteudo).not.toContain('fulano.ficticio');
  await expect(page.getByRole('heading', { level: 2, name: 'Como entendi sua busca' })).toHaveCount(0);
  const guardado = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]));
  expect(guardado).not.toContain('fulano');
  expect(guardado).not.toContain('frações');
  const violacoes = await emTresTemas(page, 'recusada', { largura320: true });
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('filtros deduzidos: chips removíveis refazem a busca com semFiltrosInferidos e o foco vai à faixa; filtro relaxado é avisado', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  const corpos: unknown[] = [];
  page.on('request', (r) => { if (r.url().endsWith('/assistente/pesquisa') && r.method() === 'POST') corpos.push(JSON.parse(r.postData() ?? '{}')); });
  await pesquisar(page, 'frações equivalentes do 6º ano de matemática');
  const chipNivel = page.getByRole('button', { name: 'Remover filtro de nível: 6º ano' });
  const chipDisciplina = page.getByRole('button', { name: 'Remover filtro de disciplina: Matemática' });
  await expect(chipNivel).toBeVisible();
  await expect(chipDisciplina).toBeVisible();
  const violacoes = await emTresTemas(page, 'filtros-deduzidos', { largura320: true });
  // por teclado: foca o chip e aciona com Enter
  await chipNivel.focus();
  await page.keyboard.press('Enter');
  await expect(chipNivel).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Como entendi sua busca' })).toBeFocused();
  expect(corpos.at(-1)).toMatchObject({ busca: 'frações equivalentes do 6º ano de matemática', pagina: 1, semFiltrosInferidos: ['nivel'] });
  await expect(chipDisciplina).toBeVisible(); // o outro filtro continua
  await chipDisciplina.click();
  expect(corpos.at(-1)).toMatchObject({ semFiltrosInferidos: ['nivel', 'disciplina'] });
  await expect(page.getByRole('heading', { level: 2, name: 'Como entendi sua busca' })).toBeFocused();
  await expect(page.getByRole('button', { name: /^Remover filtro/ })).toHaveCount(0);
  // filtro relaxado: o nível deduzido não achou nada, a busca foi repetida sem ele
  await pesquisar(page, 'poemas rimados do 6º ano');
  await expect(page.getByText(/^Nenhum material atendeu ao filtro que o assistente deduziu/)).toBeVisible();
  await expect(page.getByText('Filtro de nível deduzido e não aplicado: 6º ano')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Remover filtro/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 3, name: 'Leitura de poemas rimados' })).toBeVisible();
  const relaxado = await emTresTemas(page, 'filtros-relaxados');
  expect(violacoes.concat(relaxado)).toEqual([]);
  expect(erros).toEqual([]);
});

test('faixa "Como entendi": termos não encontrados, só a contagem de sinônimos e o aviso neutro de nome provável', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await pesquisar(page, 'porções zzqqxx');
  await expect(page.getByText('Sinônimos acrescentados à busca: 1.')).toBeVisible();
  await expect(page.getByText(/^Estas palavras não apareceram em nenhum material: zzqqxx\./)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('fracao'); // os termos acrescentados nunca aparecem
  await pesquisar(page, 'atividades de frações para o João');
  await expect(page.getByText('Sua busca pode conter um nome; não é necessário.')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('LGPD');
  const violacoes = await emTresTemas(page, 'aviso-de-nome');
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

// Cor e luminância relativa (WCAG) a partir de "rgb(r, g, b)" / "rgba(r, g, b, a)" calculados pelo navegador.
const rgb = (css: string): [number, number, number] => {
  const m = css.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
  return [m[0]!, m[1]!, m[2]!];
};
const luminancia = ([r, g, b]: [number, number, number]) => {
  const c = [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contraste = (a: [number, number, number], b: [number, number, number]) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

// Cada teste do assistente faz um login e a API limita 20 logins por IP a cada 15 minutos (por processo): por isso a verificação do estilo do
// botão bloqueado (5.36, item 3) fica NESTE teste, que já passa pelo limite, e não em um teste novo com mais um login.
test('limite (simulado): mensagem com a espera, botão bloqueado com cor própria (sem depender de opacidade) até lá, foco na mensagem e liberação depois', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  const botao = page.getByRole('button', { name: 'Pesquisar', exact: true });
  const estilo = () => botao.evaluate((el) => { const s = getComputedStyle(el); return { fundo: s.backgroundColor, texto: s.color, opacidade: s.opacity, borda: s.borderTopStyle }; });
  // Cores do botão HABILITADO em cada tema (antes de qualquer busca).
  const habilitado = new Map<string, Awaited<ReturnType<typeof estilo>>>();
  for (const [nome, valor] of TEMAS) {
    await definirTema(page, nome);
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', valor);
    await expect(botao).not.toHaveAttribute('aria-disabled', 'true');
    habilitado.set(valor, await estilo());
  }
  await definirTema(page, 'Claro');
  await page.route(ROTA_API, (r) =>
    r.fulfill({ status: 429, contentType: 'application/json', headers: { 'Retry-After': '30' },
      body: JSON.stringify({ success: false, code: 'RATE_LIMITED', message: 'Limite.', janela: 'minuto', retryAfter: 30 }) }));
  await pesquisar(page, 'frações equivalentes');
  const alerta = page.getByRole('alert');
  await expect(alerta).toHaveText('Você chegou ao limite de buscas por minuto. Tente de novo em 30 segundos.');
  await expect(alerta).toBeFocused();
  await expect(botao).toBeDisabled();
  await expect(botao).toHaveAttribute('aria-disabled', 'true');
  // Bloqueado: fundo, texto e borda próprios nos três temas, opacidade 1 e contraste legível.
  for (const [nome, valor] of TEMAS) {
    await definirTema(page, nome);
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', valor);
    await expect(botao).toHaveAttribute('aria-disabled', 'true');
    const antes = habilitado.get(valor)!, agora = await estilo();
    expect(agora.opacidade, `${valor}: o bloqueio não pode depender de opacidade`).toBe('1');
    expect(agora.fundo, `${valor}: cor de fundo do bloqueado difere do habilitado`).not.toBe(antes.fundo);
    expect(agora.texto, `${valor}: cor do texto do bloqueado difere do habilitado`).not.toBe(antes.texto);
    expect(agora.borda, `${valor}: a borda também muda (não só a cor)`).toBe('dashed');
    expect(contraste(rgb(agora.texto), rgb(agora.fundo)), `${valor}: contraste do texto bloqueado`).toBeGreaterThanOrEqual(4.5);
    expect(contraste(rgb(agora.fundo), rgb(antes.fundo)), `${valor}: o fundo bloqueado se distingue do habilitado`).toBeGreaterThanOrEqual(1.15);
  }
  await definirTema(page, 'Claro');
  const violacoes = await emTresTemas(page, 'limite', { largura320: true }); // axe e capturas com o botão bloqueado
  await expect(botao).toBeEnabled({ timeout: 45000 }); // a espera simulada é de 30 s: o botão segue bloqueado durante os três temas e os 320 px
  // depois da espera, a busca volta a funcionar (a API real responde)
  await page.unroute(ROTA_API);
  await pesquisar(page, 'frações equivalentes');
  await expect(page.getByRole('status')).toHaveText('3 materiais validados.');
  expect(violacoes).toEqual([]);
  expect(erros.filter((e) => !RECURSO_COM_ERRO_HTTP.test(e))).toEqual([]);
});

test('erro genérico (simulado): mensagem, "Tentar novamente" repete a busca e o foco vai à mensagem', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await page.route(ROTA_API, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' }) }));
  await pesquisar(page, 'frações equivalentes');
  const alerta = page.getByRole('alert');
  await expect(alerta).toContainText('Não foi possível pesquisar agora. Tente de novo.');
  await expect(alerta).toBeFocused();
  const violacoes = await emTresTemas(page, 'erro', { largura320: true });
  await page.unroute(ROTA_API);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('status')).toHaveText('3 materiais validados.');
  expect(violacoes).toEqual([]);
  expect(erros.filter((e) => !RECURSO_COM_ERRO_HTTP.test(e))).toEqual([]);
});

test('indisponível (simulado, a API devolve 404): "O assistente de pesquisa ainda não está disponível." e nenhum erro de aplicação no console', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await page.route(ROTA_API, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, code: 'NOT_FOUND', message: 'Rota não encontrada.' }) }));
  await pesquisar(page, 'frações equivalentes');
  const alerta = page.getByRole('alert');
  await expect(alerta).toHaveText('O assistente de pesquisa ainda não está disponível.');
  await expect(alerta).toBeFocused();
  const violacoes = await emTresTemas(page, 'indisponivel');
  expect(violacoes).toEqual([]);
  expect(erros.filter((e) => !RECURSO_COM_ERRO_HTTP.test(e))).toEqual([]);
});

test('leitura ampliada: fonte "muito grande" e espaçamento de texto ampliado em 320 px, nos três temas, sem rolagem horizontal e sem violações', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await pesquisar(page, 'frações equivalentes do 6º ano');
  await expect(page.getByRole('status')).toContainText('materiais validados');
  await page.setViewportSize({ width: 320, height: 800 });
  const violacoes: string[] = [];
  for (const [nome, valor] of TEMAS) {
    await definirTema(page, nome, 'Muito grande');
    const estilo = await page.addStyleTag({ content: '*{letter-spacing:.12em!important;word-spacing:.16em!important;line-height:1.5!important}p{margin-bottom:2em!important}' });
    await expect(page.locator('html')).toHaveAttribute('data-omnia-font-size', 'muito_grande');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `rolagem horizontal (${valor})`).toBeLessThanOrEqual(320);
    violacoes.push(...(await auditar(page, `assistente: leitura ampliada [${valor}]`)));
    await capturar(page, 'leitura-ampliada', valor + '_320');
    await estilo.evaluate((el) => el.remove());
  }
  // Movimento reduzido NÃO é coberto por este spec (a tela não cria animação nem rolagem suave própria; não há teste que prove isso).
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

// Resposta simulada só para a paginação de referências externas: o catálogo externo real tem 3 entradas, pouco para formar uma segunda página.
function respostaExterna(pagina: number) {
  const quantas = pagina === 1 ? 20 : 1;
  const externos = Array.from({ length: quantas }, (_, i) => {
    const n = (pagina - 1) * 20 + i + 1;
    return { titulo: `Referência externa sintética ${String(n).padStart(2, '0')}`, autor: 'Autoria fictícia', fonte: 'Fonte fictícia', url: `https://exemplo.invalid/ref-${n}`, descricao: 'Descrição sintética.', condicoes: 'Condições sintéticas.' };
  });
  const janela = { limite: 100, restante: 90, reiniciaEmSegundos: 30 };
  return {
    estado: 'externo', internos: [], externos,
    assistente: {
      textoUsado: 'tema sintético', filtrosInferidos: { disciplina: null, nivel: null }, filtrosRelaxados: false, termosNaoEncontrados: [],
      dadosPessoais: { recusa: null, avisoNomeProvavel: false }, sinonimos: { versao: null, termosAcrescentados: 0, truncado: false }, limite: { minuto: janela, dia: janela },
    },
  };
}

test('paginação com 21 publicações (API real): "Próxima página" e "Página anterior", resultados mantidos na espera, foco no grupo e anúncio da região viva', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page, f.aluno.email);
  const paginas: number[] = [];
  page.on('request', (r) => { if (r.url().endsWith('/assistente/pesquisa') && r.method() === 'POST') paginas.push(JSON.parse(r.postData() ?? '{}').pagina); });
  await page.route(ROTA_API, async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); }); // espera visível; a resposta é a real
  const status = page.getByRole('status');
  const artigos = page.locator('article h3');
  const grupo = page.getByRole('heading', { level: 2, name: 'Materiais validados do Omnia' });
  const comoEntendi = page.getByRole('heading', { level: 2, name: 'Como entendi sua busca' });
  const nav = page.getByRole('navigation', { name: 'Páginas de resultados' });
  const proxima = nav.getByRole('button', { name: 'Próxima página' });
  const anterior = nav.getByRole('button', { name: 'Página anterior' });

  await pesquisar(page, 'poliedro de cristal');
  await expect(status).toHaveText('Pesquisando…');
  await expect(status).toHaveText('20 materiais validados nesta página.');
  await expect(artigos).toHaveCount(20);
  const pagina1 = await artigos.allTextContents();
  expect(new Set(pagina1).size).toBe(20);
  await expect(anterior).toBeDisabled();
  await expect(proxima).toBeEnabled();

  // Próxima página, por teclado: durante a espera os resultados e a faixa "Como entendi" continuam na tela, os botões ficam inativos e a região viva diz "Pesquisando…".
  await proxima.focus();
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Pesquisando…');
  await expect(artigos).toHaveCount(20);
  await expect(comoEntendi).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(1);
  await expect(proxima).toHaveAttribute('aria-disabled', 'true');
  await expect(anterior).toHaveAttribute('aria-disabled', 'true');
  await expect(status).toHaveText('1 material validado nesta página.');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(grupo).toBeFocused(); // o foco vai ao início do grupo de resultados da nova página
  await expect(artigos).toHaveCount(1);
  const pagina2 = await artigos.allTextContents();
  expect(pagina1).not.toContain(pagina2[0]);
  expect(new Set([...pagina1, ...pagina2]).size).toBe(21); // as duas páginas juntas têm as 21 publicações, sem repetição
  await expect(proxima).toBeDisabled();
  await expect(anterior).toBeEnabled();
  const violacoes = await emTresTemas(page, 'paginacao-pagina-2');

  // Página anterior, com o mouse.
  await anterior.click();
  await expect(status).toHaveText('Pesquisando…');
  await expect(status).toHaveText('20 materiais validados nesta página.');
  await expect(grupo).toBeFocused();
  expect((await artigos.allTextContents()).sort()).toEqual([...pagina1].sort());
  await expect(anterior).toBeDisabled();
  await expect(proxima).toBeEnabled();
  expect(paginas).toEqual([1, 2, 1]);
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('paginação de referências externas (API SIMULADA: o catálogo real tem 3 entradas): páginas, foco no grupo e anúncio', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await page.route(ROTA_API, (r) => {
    const { pagina } = JSON.parse(r.request().postData() ?? '{}') as { pagina: number };
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(respostaExterna(pagina)) });
  });
  const status = page.getByRole('status');
  const grupo = page.getByRole('heading', { level: 2, name: 'Referências externas do catálogo local' });
  const nav = page.getByRole('navigation', { name: 'Páginas de resultados' });
  await pesquisar(page, 'tema sintético');
  await expect(status).toHaveText('20 referências externas nesta página.');
  await expect(page.locator('article h3')).toHaveCount(20);
  await expect(nav.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
  await nav.getByRole('button', { name: 'Próxima página' }).click();
  await expect(status).toHaveText('1 referência externa nesta página.');
  await expect(grupo).toBeFocused();
  await expect(page.locator('article h3')).toHaveText(['Referência externa sintética 21']);
  await expect(nav.getByRole('button', { name: 'Próxima página' })).toBeDisabled();
  await nav.getByRole('button', { name: 'Página anterior' }).click();
  await expect(status).toHaveText('20 referências externas nesta página.');
  await expect(grupo).toBeFocused();
  const violacoes = await emTresTemas(page, 'paginacao-externa');
  expect(violacoes).toEqual([]);
  expect(erros).toEqual([]);
});

test('nova busca mantém "Como entendi" e os resultados anteriores até a resposta chegar (região viva: "Pesquisando…")', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await pesquisar(page, 'frações equivalentes do 6º ano de matemática');
  const status = page.getByRole('status');
  await expect(status).toHaveText('3 materiais validados.');
  const chipNivel = page.getByRole('button', { name: 'Remover filtro de nível: 6º ano' });
  await page.route(ROTA_API, async (r) => { await new Promise((ok) => setTimeout(ok, 1200)); await r.continue(); });
  // Remover um chip: o chip e os resultados anteriores continuam na tela (chip inativo, com o foco nele) até a resposta; depois o foco vai à faixa.
  await chipNivel.focus();
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Pesquisando…');
  await expect(chipNivel).toBeVisible();
  await expect(chipNivel).toHaveAttribute('aria-disabled', 'true');
  await expect(chipNivel).toBeFocused();
  await expect(page.locator('article h3')).toHaveCount(3);
  await expect(page.getByRole('heading', { level: 2, name: 'Como entendi sua busca' })).toBeVisible();
  await expect(status).toHaveText('3 materiais validados.');
  await expect(chipNivel).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Como entendi sua busca' })).toBeFocused();
  // Nova consulta: o texto e os resultados da anterior ficam até a resposta da nova, que então os substitui.
  await pesquisar(page, 'poemas rimados');
  await expect(status).toHaveText('Pesquisando…');
  await expect(page.getByText('Texto usado na busca:')).toContainText('frações equivalentes');
  await expect(page.getByRole('heading', { level: 3, name: 'Frações equivalentes na reta' })).toBeVisible();
  await expect(status).toHaveText('1 material validado.');
  await expect(page.getByRole('heading', { level: 3, name: 'Leitura de poemas rimados' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Frações equivalentes na reta' })).toHaveCount(0);
  await expect(page.getByText('Texto usado na busca:')).toContainText('poemas rimados');
  // Erro na nova busca: os resultados antigos saem (como antes) e a mensagem de erro assume.
  await page.unroute(ROTA_API);
  await page.route(ROTA_API, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' }) }));
  await pesquisar(page, 'frações equivalentes');
  await expect(page.getByRole('alert')).toContainText('Não foi possível pesquisar agora.');
  await expect(page.locator('article')).toHaveCount(0);
  expect(erros.filter((e) => !RECURSO_COM_ERRO_HTTP.test(e))).toEqual([]);
});

test('nada da consulta fica no navegador: nem na URL, nem em localStorage ou sessionStorage, nem no cookie', async ({ page }) => {
  const erros = monitorarConsole(page);
  await irParaAssistente(page);
  await pesquisar(page, 'consulta sintética quadrilátero');
  await expect(page.getByRole('status')).toContainText(/Nenhum material|materiais? validados?|referência/);
  const dump = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]));
  expect(dump).not.toMatch(/quadril|sint[ée]tica/i);
  expect(page.url()).toMatch(/\/biblioteca\/assistente$/);
  expect(erros).toEqual([]);
});
