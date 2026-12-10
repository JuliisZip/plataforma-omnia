import { concluirOnboarding } from './concluirOnboarding';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { prepararAssistente } from '../../server/scripts/assistente-e2e.mjs';
import { auditarAxe } from './auditarAxe';
import { monitorarConsole } from './consoleDoAssistente';

// Fatia 2: busca em fontes científicas (OpenAlex) na tela /biblioteca/assistente. A API é REAL (banco descartável) para a busca interna, que
// devolve a prévia dos termos; a rota da busca EXTERNA é SEMPRE SIMULADA no navegador (page.route): nenhum teste deste arquivo chega à OpenAlex.
// Exige VITE_ASSISTENTE_UI=true no cliente e, na API, ASSISTENTE_ATIVO=true e ASSISTENTE_EXTERNO_ATIVO=true. Dados sintéticos.
const ROTA_EXTERNA = '**/api/biblioteca/assistente/externa';
const TEMAS = [['Claro', 'claro'], ['Escuro', 'escuro']] as const;
test.describe.configure({ timeout: 90_000 });

let f: Awaited<ReturnType<typeof prepararAssistente>>;
test.beforeAll(async () => {
  f = await prepararAssistente();
});

const obra = (extra: Record<string, unknown> = {}) => ({
  titulo: 'Ensino de frações no 6º ano: uma revisão', autores: ['Ana Souza', 'Bia Lima'], maisAutores: 3, instituicoes: ['Universidade Exemplo'],
  periodico: 'Revista de Ensino', ano: 2024, doi: '10.1234/exemplo.1', link: 'https://periodico.exemplo/artigo/1', tipo: 'article', preprint: false,
  acessoAberto: true, statusAcessoAberto: 'gold', linkAcessoAberto: 'https://periodico.exemplo/artigo/1.pdf', idioma: 'pt', ...extra,
});
const limite = { limite: 20, restante: 19, reiniciaEmSegundos: 30 };
const corpo = (extra: Record<string, unknown> = {}) => ({
  estado: 'ok', fonte: 'OpenAlex', termosEnviados: ['fração', 'porcentagem'], naoEnviados: 0, bloqueio: null, orientacao: null,
  referencias: [obra(), obra({ titulo: 'Frações e porcentagens (preprint)', tipo: 'preprint', preprint: true, link: 'https://preprints.exemplo/p/9', doi: null, acessoAberto: null, linkAcessoAberto: null, ano: 2025 })],
  limite: { minuto: limite, dia: limite }, ...extra,
});
const json = (r: Route, status: number, dados: unknown, cabecalhos: Record<string, string> = {}) =>
  r.fulfill({ status, contentType: 'application/json', headers: cabecalhos, body: JSON.stringify(dados) });

// Cada teste registra o que a rota externa recebeu. Se um teste não definir a resposta, qualquer chamada é uma FALHA (500) e fica registrada.
function simularExterna(page: Page, resposta?: (r: Route) => Promise<void> | void) {
  const recebidas: { corpo: unknown }[] = [];
  void page.route(ROTA_EXTERNA, async (r) => {
    recebidas.push({ corpo: r.request().postDataJSON() });
    if (resposta) await resposta(r);
    else await json(r, 500, { success: false, code: 'INESPERADO', message: 'chamada externa não prevista' });
  });
  return recebidas;
}

async function entrar(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(f.senha);
  await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
  await concluirOnboarding(page);
  await expect(page).not.toHaveURL(/login$/);
}
async function irParaAssistente(page: Page, email: string) {
  await entrar(page, email);
  await page.goto('/biblioteca/assistente');
  await expect(page.getByRole('heading', { level: 1, name: 'Assistente de pesquisa' })).toBeVisible();
}
async function pesquisar(page: Page, texto: string) {
  await page.getByLabel('Descreva o tema da atividade').fill(texto);
  await page.getByRole('button', { name: 'Pesquisar', exact: true }).click();
}
async function definirTema(page: Page, nome: (typeof TEMAS)[number][0]) {
  await page.getByRole('button', { name: 'Abrir configurações de acessibilidade' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: new RegExp('^' + nome) }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}
const painel = (page: Page) => page.getByRole('region', { name: 'Fontes científicas (OpenAlex)' });
const botaoBuscar = (page: Page) => page.getByRole('button', { name: 'Buscar em fontes científicas' });

// Axe completo (todas as regras): zero violações; e nenhuma verificação de contraste "incompleta" com razão abaixo da mínima (o axe não decide
// quando o fundo é uma imagem ou a razão é exatamente a mínima; só as abaixo da mínima contam como falha).
async function axeLimpo(page: Page, estado: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await auditarAxe(page, estado);
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), `${estado}: violações do axe`).toEqual([]);
  const abaixo = r.incomplete
    .filter((v) => v.id === 'color-contrast')
    .flatMap((v) => v.nodes)
    .filter((n) => n.any.some((c) => typeof c.data?.contrastRatio === 'number' && typeof c.data?.expectedContrastRatio === 'number' && c.data.contrastRatio < c.data.expectedContrastRatio));
  expect(abaixo.map((n) => n.target.join(' ')), `${estado}: contraste incompleto abaixo do mínimo`).toEqual([]);
}
const semRolagemHorizontal = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('professor: a prévia mostra só os termos filtrados; NADA é enviado sem o clique; o clique envia só a busca e mostra as referências rotuladas', async ({ page }) => {
  const erros = monitorarConsole(page);
  const recebidas = simularExterna(page, (r) => json(r, 200, corpo()));
  await irParaAssistente(page, f.professor.email);
  await pesquisar(page, 'frações e porcentagens zzzsegredozzz');
  await expect(painel(page)).toBeVisible();
  await expect(painel(page).getByText('somente estas palavras do tema: fração, porcentagem.')).toBeVisible();
  await expect(painel(page).getByText('1 palavra da sua busca não será enviada.')).toBeVisible();
  await expect(painel(page)).not.toContainText('zzzsegredozzz');
  // nenhuma chamada externa até o clique (nunca automático)
  await page.waitForTimeout(500);
  expect(recebidas).toHaveLength(0);

  await botaoBuscar(page).click();
  await expect(painel(page).getByRole('heading', { level: 4, name: 'Ensino de frações no 6º ano: uma revisão' })).toBeVisible();
  expect(recebidas).toHaveLength(1);
  // o corpo leva SÓ o texto da busca (os termos são recalculados no servidor; o cliente não manda termos)
  expect(Object.keys(recebidas[0]!.corpo as object)).toEqual(['busca']);
  await expect(painel(page).getByTestId('anuncio-cientifico')).toHaveText('2 referências científicas encontradas.');
  const artigos = painel(page).getByRole('article');
  await expect(artigos).toHaveCount(2);
  await expect(artigos.first().getByText('Referência externa (OpenAlex), sem validação pela curadoria do Omnia.')).toBeVisible();
  await expect(artigos.first().getByText('Artigo · 2024 · Revista de Ensino · Acesso aberto')).toBeVisible();
  await expect(artigos.first().getByText('Ana Souza e Bia Lima e mais 3')).toBeVisible();
  await expect(artigos.first().getByText('DOI: 10.1234/exemplo.1')).toBeVisible();
  await expect(artigos.nth(1).getByText('Preprint: ainda sem revisão por pares.')).toBeVisible();
  await expect(painel(page).getByText('Ter DOI ou estar indexado não prova qualidade científica.')).toBeVisible();
  const link = artigos.first().getByRole('link', { name: /Abrir a página original/ });
  await expect(link).toHaveAttribute('href', 'https://periodico.exemplo/artigo/1');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toHaveAttribute('referrerpolicy', 'no-referrer');
  await expect(page.getByRole('heading', { level: 2, name: 'Materiais validados do Omnia' }).or(page.getByRole('heading', { level: 2, name: 'Referências externas do catálogo local' }))).toBeVisible();
  expect(erros).toEqual([]);
});

test('ALUNO: nenhum painel, nenhum botão e nenhuma chamada externa', async ({ page }) => {
  const erros = monitorarConsole(page);
  const recebidas = simularExterna(page);
  await irParaAssistente(page, f.aluno.email);
  await pesquisar(page, 'frações e porcentagens');
  await expect(page.getByRole('status').filter({ hasText: /materiais?|Nenhum/ })).toBeVisible();
  await expect(painel(page)).toHaveCount(0);
  await expect(botaoBuscar(page)).toHaveCount(0);
  await expect(page.getByText('Fontes científicas')).toHaveCount(0);
  await expect(page.getByText('OpenAlex')).toHaveCount(0);
  expect(recebidas).toHaveLength(0);
  expect(erros).toEqual([]);
});

test('busca com contexto pessoal ou nome: o painel explica que nada será enviado e não oferece o botão', async ({ page }) => {
  const recebidas = simularExterna(page);
  await irParaAssistente(page, f.professor.email);
  await pesquisar(page, 'atividade de frações para a minha turma');
  await expect(painel(page).getByText('Sua busca parece falar de uma pessoa, turma ou escola. Por isso nada será enviado à fonte externa.')).toBeVisible();
  await expect(botaoBuscar(page)).toHaveCount(0);
  await pesquisar(page, 'atividades de frações para o João');
  await expect(painel(page).getByText('Sua busca pode conter um nome. Por isso nada será enviado à fonte externa.')).toBeVisible();
  await expect(botaoBuscar(page)).toHaveCount(0);
  expect(recebidas).toHaveLength(0);
});

test('dado pessoal (e-mail, saúde de uma pessoa): a busca interna é recusada, sem painel e sem chamada externa', async ({ page }) => {
  const recebidas = simularExterna(page);
  await irParaAssistente(page, f.professor.email);
  await pesquisar(page, 'frações ana@escola.exemplo');
  await expect(page.getByRole('alert')).toContainText('Sua busca parece conter um e-mail');
  await expect(painel(page)).toHaveCount(0);
  await pesquisar(page, 'meu aluno com TDAH precisa de atividade');
  await expect(page.getByRole('alert')).toContainText('informação de saúde de uma pessoa');
  await expect(page.getByRole('alert')).not.toContainText('TDAH');
  await expect(painel(page)).toHaveCount(0);
  expect(recebidas).toHaveLength(0);
});

test('tema de inclusão (TDAH, dislexia, autismo) como assunto de estudo NÃO é recusado e mostra os termos', async ({ page }) => {
  simularExterna(page);
  await irParaAssistente(page, f.professor.email);
  await pesquisar(page, 'estratégias inclusivas para TDAH em sala de aula');
  await expect(painel(page).getByText('somente estas palavras do tema: estratégia, inclusiva, tdah, sala, aula.')).toBeVisible();
  await expect(botaoBuscar(page)).toBeVisible();
});

test('estados: sem resultado, fonte indisponível, limite atingido, limite do usuário (429), erro e 404 — a página continua funcionando', async ({ page }) => {
  const erros = monitorarConsole(page);
  let proxima: (r: Route) => Promise<void> | void = (r) => json(r, 200, corpo({ estado: 'sem_resultado', referencias: [] }));
  const recebidas = simularExterna(page, (r) => proxima(r));
  await irParaAssistente(page, f.professor.email);
  await pesquisar(page, 'frações e porcentagens');
  const clicar = async () => { await botaoBuscar(page).click(); };

  await clicar();
  await expect(painel(page).getByRole('alert')).toHaveText('Nenhuma referência científica encontrada para essas palavras.');

  proxima = (r) => json(r, 200, corpo({ estado: 'indisponivel', referencias: [] }));
  await clicar();
  await expect(painel(page).getByRole('alert')).toContainText('A fonte externa está indisponível agora. Os materiais do Omnia continuam disponíveis.');
  await expect(painel(page).getByRole('button', { name: 'Tentar novamente' })).toBeVisible();

  proxima = (r) => json(r, 200, corpo({ estado: 'limite_externo', referencias: [] }));
  await clicar();
  await expect(painel(page).getByRole('alert')).toContainText('O limite de buscas em fontes externas de hoje foi atingido.');

  proxima = (r) => json(r, 429, { success: false, code: 'RATE_LIMITED', message: 'limite', janela: 'minuto', retryAfter: 42 }, { 'retry-after': '42' });
  await clicar();
  await expect(painel(page).getByRole('alert')).toContainText('Você chegou ao limite de buscas por minuto. Tente de novo em 42 segundos.');

  proxima = (r) => json(r, 500, { success: false, code: 'INTERNAL_ERROR', message: 'Erro interno.' });
  await clicar();
  await expect(painel(page).getByRole('alert')).toContainText('Não foi possível consultar a fonte externa agora.');
  await expect(painel(page).getByRole('button', { name: 'Tentar novamente' })).toBeVisible();

  proxima = (r) => json(r, 404, { success: false, code: 'NOT_FOUND', message: 'Rota não encontrada.' });
  await clicar();
  await expect(painel(page).getByRole('alert')).toContainText('A fonte externa está indisponível agora.');

  // a página inteira continua utilizável: nova busca interna funciona e o painel recomeça
  await pesquisar(page, 'leitura de poemas');
  await expect(page.getByRole('status').filter({ hasText: /materiais?|Nenhum/ })).toBeVisible();
  await expect(painel(page)).toBeVisible();
  expect(recebidas.length).toBe(6);
  // só as respostas HTTP de erro SIMULADAS (404, 429 e 500 da rota externa) são aceitas no console
  expect(erros.filter((e) => !/^Failed to load resource: the server responded with a status of (404|429|500).* @ .*\/assistente\/externa$/.test(e))).toEqual([]);
});

test('"Tentar novamente" repete a busca externa; o clique só é aceito uma vez enquanto carrega', async ({ page }) => {
  let n = 0;
  const recebidas = simularExterna(page, async (r) => {
    n++;
    await new Promise((ok) => setTimeout(ok, 700));
    await (n === 1 ? json(r, 200, corpo({ estado: 'indisponivel', referencias: [] })) : json(r, 200, corpo()));
  });
  await irParaAssistente(page, f.professor.email);
  await pesquisar(page, 'frações e porcentagens');
  await botaoBuscar(page).click();
  await expect(painel(page).getByRole('button', { name: 'Buscando…' })).toHaveAttribute('aria-disabled', 'true');
  await painel(page).getByRole('button', { name: 'Buscando…' }).click({ force: true }); // clique durante a espera (aria-disabled) não gera nova chamada
  await expect(painel(page).getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  await painel(page).getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(painel(page).getByRole('article')).toHaveCount(2);
  expect(recebidas).toHaveLength(2);
});

test('nada da busca externa fica no navegador (URL, localStorage, sessionStorage, cookie)', async ({ page }) => {
  simularExterna(page, (r) => json(r, 200, corpo()));
  await irParaAssistente(page, f.professor.email);
  await pesquisar(page, 'frações e porcentagens zzzsegredozzz');
  await botaoBuscar(page).click();
  await expect(painel(page).getByRole('article')).toHaveCount(2);
  const guardado = await page.evaluate(() => JSON.stringify({ u: location.href, l: { ...localStorage }, s: { ...sessionStorage }, c: document.cookie }));
  expect(guardado).not.toMatch(/zzzsegredozzz|periodico\.exemplo|Ensino de frações/);
});

for (const [papel, email] of [['professor', () => f.professor.email], ['aluno', () => f.aluno.email]] as const) {
  for (const [nomeTema, tema] of TEMAS) {
    for (const [largura, altura] of [[1280, 800], [390, 844]] as const) {
      test(`axe e leiaute: ${papel}, tema ${tema}, ${largura}x${altura}`, async ({ page }) => {
        simularExterna(page, (r) => json(r, 200, corpo()));
        await page.setViewportSize({ width: largura, height: altura });
        await irParaAssistente(page, email());
        if (nomeTema !== 'Claro') await definirTema(page, nomeTema);
        await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', tema);
        await axeLimpo(page, `${papel} ${tema} ${largura}x${altura} inicial`);
        await pesquisar(page, 'frações e porcentagens');
        await expect(page.getByRole('status').filter({ hasText: /materiais?|referência|Nenhum/ })).toBeVisible();
        if (papel === 'professor') {
          await expect(painel(page)).toBeVisible();
          await axeLimpo(page, `${papel} ${tema} ${largura}x${altura} prévia`);
          await botaoBuscar(page).click();
          await expect(painel(page).getByRole('article')).toHaveCount(2);
          await axeLimpo(page, `${papel} ${tema} ${largura}x${altura} referências`);
        } else {
          await expect(painel(page)).toHaveCount(0);
          await axeLimpo(page, `${papel} ${tema} ${largura}x${altura} resultados`);
        }
        expect(await semRolagemHorizontal(page), 'sem rolagem horizontal').toBe(true);
      });
    }
  }
}
