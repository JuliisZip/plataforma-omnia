import { concluirOnboarding } from '../concluirOnboarding';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Response } from '@playwright/test';
import { appendFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { bloquearObjetoPorNome, estadosPorNome, objetosDistintosPorNome } from '../../../server/scripts/integracao-e2e.mjs';

// Ponta a ponta com o backend REAL da fase 4 (API, worker com o scanner de demonstração e banco descartável): sem page.route
// no backend. A única interferência é uma latência injetada num envio (para observar "Salvar" desabilitado), que continua indo
// ao servidor real. Variáveis: SEED_PASSWORD (contas do seed), OMNIA_AXE_JSONL (relatório do axe, opcional).
const SENHA = process.env.SEED_PASSWORD;
const MARCADOR = 'OMNIA-TESTE-INFECTADO';
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => {
  if (!SENHA) throw new Error('Defina SEED_PASSWORD.');
});

async function entrar(page: Page, perfil: 'professor' | 'psicologo' | 'aluno' | 'admin') {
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
async function criarAtividade(page: Page, titulo: string): Promise<string> {
  await page.goto('/professor/atividades');
  await page.getByRole('button', { name: /Nova atividade/i }).click();
  await expect(page.getByText('Salve o rascunho para anexar arquivos')).toBeVisible();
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
  return (await resposta.json()).data.id as string;
}
// Imagem de verdade (decodificável pelo navegador), gerada pelo próprio Chrome.
async function imagem(page: Page, tipo: 'image/png' | 'image/jpeg'): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ([t, cor]) => {
      const c = document.createElement('canvas');
      c.width = 24;
      c.height = 24;
      const x = c.getContext('2d')!;
      x.fillStyle = cor!;
      x.fillRect(0, 0, 24, 24);
      const blob: Blob = await new Promise((ok) => c.toBlob((b) => ok(b!), t!));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (const b of bytes) s += String.fromCharCode(b);
      return btoa(s);
    },
    [tipo, '#' + randomUUID().slice(0, 6)],
  );
  return Buffer.from(base64, 'base64');
}
const linha = (page: Page, nome: string) => page.getByRole('listitem').filter({ has: page.getByText(nome, { exact: true }) });
const enviarCuradoria = (page: Page) => page.getByRole('button', { name: /Enviar para.*Curadoria/i });

// Axe nos três temas, a 320 px, fonte Muito grande e espaçamento ampliado, sobre a tela real.
const ESPACAMENTO = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
// Sem transições durante a varredura: o axe lê as cores calculadas, e um botão com transição de 150 ms logo depois de trocar o tema
// pode ser lido com uma cor intermediária (falha intermitente observada na etapa D; ver o relatório da D2).
const SEM_TRANSICOES = '*,*::before,*::after{transition:none!important;animation:none!important}';
async function aguardarQuadros(page: Page) {
  await page.evaluate(() => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
}
async function auditarTemas(page: Page, rotulo: string) {
  const tamanho = page.viewportSize()!;
  const semTransicoes = await page.addStyleTag({ content: SEM_TRANSICOES });
  await page.setViewportSize({ width: 320, height: 900 });
  for (const tema of ['claro', 'escuro', 'daltonico', 'alto_contraste']) {
    await page.evaluate((t) => {
      document.documentElement.dataset.omniaTheme = t;
      document.documentElement.dataset.omniaFontSize = 'muito_grande';
    }, tema);
    await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', tema);
    await expect(page.locator('html')).toHaveAttribute('data-omnia-font-size', 'muito_grande');
    const estilo = await page.addStyleTag({ content: ESPACAMENTO });
    await aguardarQuadros(page); // estilos aplicados e nenhuma transição em andamento antes de medir
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${rotulo}/${tema}: rolagem horizontal`).toBeLessThanOrEqual(320);
    const r = await new AxeBuilder({ page }).analyze();
    const itens = [];
    for (const v of r.violations)
      for (const n of v.nodes) {
        const alvo = n.target.join(' ');
        const dentro = await page.evaluate((s) => !!document.querySelector(s)?.closest('[data-anexos]'), alvo).catch(() => false);
        itens.push({ regra: v.id, impacto: v.impact, alvo, dentro });
      }
    if (process.env.OMNIA_AXE_JSONL)
      await appendFile(process.env.OMNIA_AXE_JSONL, JSON.stringify({ tela: rotulo, tema, largura: 320, fonte: 'muito_grande', espacamento: true, violacoes: itens, incompletas: r.incomplete.map((i) => i.id) }) + '\n');
    expect(itens.filter((i) => i.dentro), `${rotulo}/${tema}: violações dentro dos anexos`).toEqual([]);
    // Fora dos anexos só se toleram as já conhecidas (contraste no tema escuro, medidas na linha de base da etapa B).
    const fora = itens.filter((i) => !i.dentro && !(tema === 'escuro' && i.regra === 'color-contrast'));
    expect(fora, `${rotulo}/${tema}: violações fora dos anexos`).toEqual([]);
    await estilo.evaluate((el) => el.remove());
  }
  await page.evaluate(() => {
    document.documentElement.dataset.omniaTheme = 'claro';
    document.documentElement.dataset.omniaFontSize = 'padrao';
  });
  await semTransicoes.evaluate((el) => el.remove());
  await page.setViewportSize(tamanho);
}

const sufixo = randomUUID().slice(0, 8);
const nomes = { pdf: `regras-${sufixo}.pdf`, png: `mapa-${sufixo}.png`, jpeg: `foto-${sufixo}.jpg`, txt: `guia-${sufixo}.txt`, ruim: `infectado-${sufixo}.txt` };
const titulo = `E2E Anexos ${randomUUID()}`;
let atividadeId = '';
let aplicacaoId = '';
const conteudoRequisitado: { url: string; status: number }[] = [];

test('professor cria a atividade, anexa, vê verificação e liberação, é bloqueado com item pendente e envia à curadoria', async ({ page }) => {
  page.on('response', (r: Response) => {
    if (r.url().includes('/conteudo')) conteudoRequisitado.push({ url: r.url(), status: r.status() });
  });
  await entrar(page, 'professor');
  atividadeId = await criarAtividade(page, titulo);
  await page.goto(`/professor/atividades/${atividadeId}/editar`);
  await expect(page.getByRole('heading', { name: 'Materiais e anexos' })).toBeVisible();
  await expect(page.getByText('Nenhum arquivo anexado. Você pode salvar a atividade sem anexos.')).toBeVisible();
  const arquivos = page.getByLabel('Selecionar arquivos');

  // O arquivo com o marcador de demonstração é verificado pelo worker e fica BLOQUEADO.
  await arquivos.setInputFiles({ name: nomes.ruim, mimeType: 'text/plain', buffer: Buffer.from(`texto ${randomUUID()} ${MARCADOR} fim`) });
  await expect(linha(page, nomes.ruim)).toContainText('Em verificação');
  await expect(linha(page, nomes.ruim)).toContainText('Bloqueado: remova ou substitua o arquivo', { timeout: 40_000 });
  // Os outros quatro: PDF, PNG, JPEG e TXT
  const png = await imagem(page, 'image/png');
  const jpeg = await imagem(page, 'image/jpeg');
  await arquivos.setInputFiles([
    { name: nomes.pdf, mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Nota ${randomUUID()} >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`) },
    { name: nomes.png, mimeType: 'image/png', buffer: png },
    { name: nomes.jpeg, mimeType: 'image/jpeg', buffer: jpeg },
    { name: nomes.txt, mimeType: 'text/plain', buffer: Buffer.from(`Texto do guia da atividade ${randomUUID()}.`) },
  ]);
  for (const n of [nomes.pdf, nomes.png, nomes.jpeg, nomes.txt]) await expect(linha(page, n)).toContainText('Liberado', { timeout: 60_000 });
  await expect(page.getByText(/2 imagens ainda precisam de texto alternativo/)).toBeVisible();
  await auditarTemas(page, 'editor real (estados: liberado e bloqueado)');

  // Item bloqueado impede o envio à curadoria
  await page.goto(`/professor/atividades/${atividadeId}`);
  page.on('dialog', (d) => void d.accept());
  await enviarCuradoria(page).click();
  await expect(page.getByText('Há arquivos ainda em verificação ou bloqueados. Aguarde a liberação, corrija ou remova o item.')).toBeVisible();
  await expect(page.getByText(/1 arquivo ainda não está liberado/)).toBeVisible();
  await auditarTemas(page, 'detalhes reais do professor');

  // Remove o item bloqueado com confirmação (cita o nome; o foco vai para a lista)
  await page.goto(`/professor/atividades/${atividadeId}/editar`);
  await page.getByRole('button', { name: `Remover ${nomes.ruim}` }).click();
  await expect(page.getByRole('dialog')).toContainText(`Remover “${nomes.ruim}” desta versão?`);
  await page.getByRole('dialog').getByRole('button', { name: 'Remover arquivo' }).click();
  await expect(linha(page, nomes.ruim)).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Arquivos desta versão' })).toBeFocused();

  // Imagens sem texto alternativo: 422 no envio
  await page.goto(`/professor/atividades/${atividadeId}`);
  await enviarCuradoria(page).click();
  await expect(page.getByText('Descreva cada imagem (texto alternativo) antes de enviar à curadoria.')).toBeVisible();
  await page.goto(`/professor/atividades/${atividadeId}/editar`);
  for (const [nome, texto] of [[nomes.png, 'Quadrado azul de teste.'], [nomes.jpeg, 'Quadrado colorido de teste.']] as const) {
    const campo = page.getByLabel(`Texto alternativo de ${nome} (obrigatório para imagens)`);
    await campo.fill(texto);
    await campo.blur();
    await expect(page.getByRole('status').filter({ hasText: `Texto alternativo de ${nome} salvo.` })).toHaveCount(1);
  }
  await page.goto(`/professor/atividades/${atividadeId}`);
  await enviarCuradoria(page).click();
  await expect(page.locator('[role="status"]').filter({ hasText: 'enviada para a Curadoria' })).toBeVisible();
  await sair(page);
});

test('admin designa o revisor, o psicólogo vê os materiais e valida, e o professor distribui', async ({ page }) => {
  await entrar(page, 'admin');
  const ficha = page.getByRole('article').filter({ hasText: titulo });
  await ficha.getByRole('button', { name: 'Designar revisor' }).click();
  await ficha.getByLabel('Psicólogo elegível').selectOption({ label: 'Demo psicologo' });
  await ficha.getByLabel('Motivo da designação').fill('Revisão do ensaio de anexos');
  await ficha.getByRole('button', { name: 'Confirmar designação' }).click();
  await expect(page.getByRole('status')).toContainText('Designação confirmada');
  await sair(page);

  await entrar(page, 'psicologo');
  await page.goto('/psicologo/curadoria');
  await page.getByRole('article').filter({ hasText: titulo }).getByRole('link', { name: 'Revisar Atividade' }).click();
  await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
  const materiais = page.getByRole('region', { name: 'Materiais e anexos' });
  for (const n of [nomes.pdf, nomes.png, nomes.jpeg, nomes.txt]) await expect(materiais.getByRole('listitem').filter({ hasText: n })).toContainText('Disponível');
  await expect(materiais).not.toContainText(nomes.ruim);
  await auditarTemas(page, 'revisão real do psicólogo');
  for (const caixa of await page.getByRole('checkbox').all()) await caixa.check();
  for (const c of ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes']) await page.locator(`#parecer-${c}`).fill('Proposta atende ao critério.');
  const aprovada = page.waitForResponse((r) => r.url().endsWith(`/curadoria/${atividadeId}/aprovar`));
  await page.getByRole('button', { name: 'Aprovar Atividade', exact: true }).click();
  expect((await aprovada).status()).toBe(200);
  await sair(page);

  await entrar(page, 'professor');
  await page.goto(`/professor/atividades/${atividadeId}`);
  await expect(page.getByText('Validada', { exact: true })).toBeVisible();
  aplicacaoId = ((await (await distribuir(page, 201)).json()).data as { id: string }).id;
});

async function distribuir(page: Page, esperado: number) {
  await page.goto(`/professor/atividades/${atividadeId}`);
  await page.getByRole('button', { name: 'Aplicar Atividade', exact: true }).click();
  await page.getByRole('combobox').selectOption({ index: 1 });
  await page.getByRole('radio', { name: /Turma Completa/ }).check();
  const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await page.locator('#data-inicio').fill(dia(-1) + 'T08:00');
  await page.locator('#data-encerramento').fill(dia(1) + 'T18:00');
  const resposta = page.waitForResponse((r) => r.url().endsWith('/api/aplicacoes') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Aplicar Atividade', exact: true }).click();
  const r = await resposta;
  expect(r.status()).toBe(esperado);
  return r;
}

test('aluno vê os materiais da versão recebida: abre PNG, JPEG e TXT e baixa o PDF', async ({ page }) => {
  await entrar(page, 'aluno');
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).getByRole('button', { name: 'Começar Atividade' }).click();
  const painel = page.getByRole('region', { name: 'Materiais desta atividade' });
  await expect(painel).toBeVisible();
  await expect(painel.getByRole('listitem')).toHaveCount(4);
  await expect(painel).not.toContainText(nomes.ruim);
  await painel.getByRole('listitem').filter({ hasText: nomes.png }).getByRole('button', { name: `Ver imagem ${nomes.png}` }).click();
  const imgPng = page.getByRole('img', { name: 'Quadrado azul de teste.' });
  await expect(imgPng).toBeVisible();
  expect(await imgPng.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await painel.getByRole('listitem').filter({ hasText: nomes.jpeg }).getByRole('button', { name: `Ver imagem ${nomes.jpeg}` }).click();
  const imgJpeg = page.getByRole('img', { name: 'Quadrado colorido de teste.' });
  await expect(imgJpeg).toBeVisible();
  expect(await imgJpeg.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await painel.getByRole('listitem').filter({ hasText: nomes.txt }).getByRole('button', { name: `Ler texto ${nomes.txt}` }).click();
  await expect(page.getByRole('region', { name: `Conteúdo de ${nomes.txt}` })).toContainText('Texto do guia da atividade');
  const pdf = painel.getByRole('listitem').filter({ hasText: nomes.pdf });
  await expect(pdf.locator('iframe, embed, object')).toHaveCount(0);
  const [baixado] = await Promise.all([page.waitForEvent('download'), pdf.getByRole('button', { name: `Baixar ${nomes.pdf}` }).click()]);
  expect(baixado.suggestedFilename()).toBe(nomes.pdf);
  const caminho = await baixado.path();
  expect((await (await import('node:fs/promises')).readFile(caminho)).subarray(0, 5).toString()).toBe('%PDF-');
  await auditarTemas(page, 'execução real do aluno (materiais abertos)');
});

test('objeto bloqueado depois da validação: nova distribuição é recusada (409) e o aluno com distribuição existente vê "Indisponível"', async ({ page }) => {
  expect(await bloquearObjetoPorNome(nomes.txt)).toBe(1);
  await entrar(page, 'professor');
  const r = await distribuir(page, 409);
  expect((await r.json()).code).toBe('ANEXO_INDISPONIVEL');
  await sair(page);
  await entrar(page, 'aluno');
  await page.goto(`/aluno/aplicacoes/${aplicacaoId}/executar`);
  const item = page.getByRole('region', { name: 'Materiais desta atividade' }).getByRole('listitem').filter({ hasText: nomes.txt });
  await expect(item).toContainText('Indisponível');
  await expect(item.getByRole('button')).toHaveCount(0);
  await expect(item.getByRole('link')).toHaveCount(0);
  await expect(item).not.toContainText(/verificação|bloqueado|malware/i);
  await expect(page.getByRole('region', { name: 'Materiais desta atividade' }).getByRole('listitem').filter({ hasText: nomes.pdf })).toContainText('Disponível');
});

test('nenhum conteúdo de objeto não liberado chegou ao navegador', async ({ page, playwright }) => {
  // Nenhuma resposta de conteúdo 200 para itens que não estavam liberados: confere pela API real, com a sessão do professor.
  const api = process.env.OMNIA_API ?? 'http://localhost:3410/api';
  const contexto = await playwright.request.newContext();
  const login = await contexto.post(`${api}/auth/login`, { data: { email: 'professor@omnia.example', senha: SENHA } });
  expect(login.ok()).toBe(true);
  const token = (await login.json()).data.token as string;
  const escolas = (await (await contexto.get(`${api}/auth/instituicoes`, { headers: { Authorization: `Bearer ${token}` } })).json()).data as { id: string }[];
  const cab = { Authorization: `Bearer ${token}`, 'X-Instituicao-Id': escolas[0]!.id };
  const detalhes = (await (await contexto.get(`${api}/atividades/${atividadeId}`, { headers: cab })).json()).data as { versaoId: string };
  const itens = (await (await contexto.get(`${api}/versoes/${detalhes.versaoId}/anexos`, { headers: cab })).json()).data as { id: string; nome: string; estado: string }[];
  const bloqueado = itens.find((i) => i.nome === nomes.txt)!;
  expect(bloqueado.estado).toBe('bloqueado');
  const negado = await contexto.get(`${api}/versoes/${detalhes.versaoId}/anexos/${bloqueado.id}/conteudo`, { headers: cab });
  expect(negado.status()).toBe(409);
  expect(await negado.text()).not.toContain('Texto do guia');
  await contexto.dispose();
  // Nas rotas de conteúdo que a página chamou, só itens liberados responderam 200
  expect(conteudoRequisitado.filter((c) => c.status !== 200 && c.status !== 409)).toEqual([]);
  expect(await estadosPorNome(nomes.ruim)).toEqual(['bloqueado']); // o arquivo com o marcador ficou bloqueado e nunca foi liberado
  void page;
});

test('A1 no navegador: "Salvar" desabilitado durante a transferência; nova versão herda os anexos; corrida com outra aba repete na versão atual', async ({ browser }) => {
  const contexto = await browser.newContext();
  const a = await contexto.newPage();
  await entrar(a, 'professor');
  const id = await criarAtividade(a, `${titulo} A1`);
  const editar = `/professor/atividades/${id}/editar`;
  await a.goto(editar);
  await expect(a.getByRole('heading', { name: 'Materiais e anexos' })).toBeVisible();
  const salvar = a.getByRole('button', { name: /Salvar nova versão|Salvando/ });
  // latência injetada num envio real: o POST continua indo ao servidor
  await a.route('**/api/versoes/*/anexos', async (rota) => {
    if (rota.request().method() === 'POST') await new Promise((ok) => setTimeout(ok, 2500));
    await rota.continue();
  });
  const lento = `lento-${sufixo}.txt`;
  await a.getByLabel('Selecionar arquivos').setInputFiles({ name: lento, mimeType: 'text/plain', buffer: Buffer.from(`conteúdo ${randomUUID()}`) });
  await expect(salvar).toBeDisabled();
  await expect(salvar).toHaveAccessibleDescription(/Salvar fica indisponível enquanto os arquivos são enviados/);
  await expect(linha(a, lento)).toContainText('Liberado', { timeout: 60_000 });
  await expect(salvar).toBeEnabled();
  await a.unroute('**/api/versoes/*/anexos');
  // Salvar cria a versão 2, que herda o anexo
  await salvar.click();
  await expect(a).toHaveURL(new RegExp(`/professor/atividades/${id}$`));
  await a.goto(editar);
  await expect(linha(a, lento)).toContainText('Liberado');
  expect(await objetosDistintosPorNome(lento)).toBe(1);

  // Corrida: a aba A fica aberta na versão atual; a aba B salva (nova versão); A envia na versão antiga e o cliente repete
  const b = await contexto.newPage();
  await b.goto(editar);
  await expect(b.getByRole('heading', { name: 'Materiais e anexos' })).toBeVisible();
  await b.getByRole('button', { name: /Salvar nova versão/ }).click();
  await expect(b).toHaveURL(new RegExp(`/professor/atividades/${id}$`));
  const corrida = `corrida-${sufixo}.txt`;
  const post = a.waitForResponse((r) => r.url().includes('/anexos') && r.request().method() === 'POST' && r.status() === 409);
  await a.getByLabel('Selecionar arquivos').setInputFiles({ name: corrida, mimeType: 'text/plain', buffer: Buffer.from(`corrida ${randomUUID()}`) });
  expect((await (await post).json()).code).toBe('VERSAO_DESATUALIZADA');
  await expect(linha(a, corrida)).toContainText(/Em verificação|Liberado/);
  await expect(linha(a, corrida)).toContainText('Liberado', { timeout: 60_000 });
  expect(await objetosDistintosPorNome(corrida)).toBe(1);
  await expect(a.getByRole('button', { name: /Salvar nova versão/ })).toBeEnabled();
  await a.getByRole('button', { name: /Salvar nova versão/ }).click();
  await expect(a).toHaveURL(new RegExp(`/professor/atividades/${id}$`)); // salvou na versão atual, sem "A atividade mudou"
  await a.goto(editar);
  await expect(linha(a, corrida)).toBeVisible();
  await expect(linha(a, lento)).toBeVisible();
  await contexto.close();
});
