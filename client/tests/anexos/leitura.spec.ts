import { expect, test } from '@playwright/test';
import { BackendFalso } from './fake/backendFalso';
import { abrir, linha, ROTA } from './auxiliar';

// Leitura de anexos por aluno e psicólogo (e o painel do professor nos detalhes). Interface ligada (servidor 5183).

test.describe('aluno', () => {
  test('vê somente a versão recebida; item não liberado aparece como "Indisponível", sem botão nem link e sem termo técnico', async ({ page }) => {
    const b = new BackendFalso('aluno');
    b.semear('guia.txt', 'text/plain', 'liberado');
    b.semear('verificando.pdf', 'application/pdf', 'em_verificacao');
    b.semear('suspeito.png', 'image/png', 'bloqueado');
    b.salvarEmOutraAba(); // o professor criou uma versão nova depois da distribuição
    b.semear('so-na-versao-nova.txt', 'text/plain', 'liberado');
    await abrir(page, ROTA.aluno(b), 'aluno', { backend: b });
    const painel = page.getByRole('region', { name: 'Materiais desta atividade' });
    await expect(painel).toBeVisible();
    await expect(painel.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByText('so-na-versao-nova.txt')).toHaveCount(0);
    for (const nome of ['verificando.pdf', 'suspeito.png']) {
      const l = linha(page, nome);
      await expect(l).toContainText('Indisponível');
      await expect(l).toContainText('Este material não está disponível no momento.');
      await expect(l.getByRole('button')).toHaveCount(0);
      await expect(l.getByRole('link')).toHaveCount(0);
      await expect(l).not.toContainText(/verificação|bloqueado|malware/i);
    }
    await expect(linha(page, 'guia.txt')).toContainText('Disponível');
  });

  test('TXT é exibido, PNG é exibido com o texto alternativo e PDF só é oferecido para baixar', async ({ page }) => {
    const b = new BackendFalso('aluno');
    b.semear('guia.txt', 'text/plain');
    b.semear('mapa.png', 'image/png', 'liberado', 'Mapa do bairro com a escola ao centro.');
    b.semear('regras.pdf', 'application/pdf');
    await abrir(page, ROTA.aluno(b), 'aluno', { backend: b });
    await linha(page, 'guia.txt').getByRole('button', { name: 'Ler texto guia.txt' }).click();
    await expect(page.getByRole('region', { name: 'Conteúdo de guia.txt' })).toContainText('conteúdo de teste');
    await linha(page, 'mapa.png').getByRole('button', { name: 'Ver imagem mapa.png' }).click();
    await expect(page.getByRole('img', { name: 'Mapa do bairro com a escola ao centro.' })).toBeVisible();
    const pdf = linha(page, 'regras.pdf');
    await expect(pdf.getByRole('button', { name: 'Ler texto regras.pdf' })).toHaveCount(0);
    await expect(pdf.getByRole('button', { name: 'Ver imagem regras.pdf' })).toHaveCount(0);
    await expect(pdf.locator('iframe, embed, object')).toHaveCount(0); // sem prévia ativa
    const [download] = await Promise.all([page.waitForEvent('download'), pdf.getByRole('button', { name: 'Baixar regras.pdf' }).click()]);
    expect(download.suggestedFilename()).toBe('regras.pdf');
    // o botão de exibir alterna
    await linha(page, 'guia.txt').getByRole('button', { name: 'Ocultar guia.txt' }).click();
    await expect(page.getByRole('region', { name: 'Conteúdo de guia.txt' })).toHaveCount(0);
  });

  test('o conteúdo pede a sessão (Authorization) e, se o item ficar indisponível depois, a linha muda para "Indisponível"', async ({ page }) => {
    const b = new BackendFalso('aluno');
    b.semear('guia.txt', 'text/plain');
    await abrir(page, ROTA.aluno(b), 'aluno', { backend: b });
    const pedido = page.waitForRequest((r) => r.url().includes('/conteudo'));
    b.programarFalhaDeConteudo({ status: 409, code: 'ANEXO_INDISPONIVEL' });
    await linha(page, 'guia.txt').getByRole('button', { name: 'Ler texto guia.txt' }).click();
    expect((await pedido).headers()['authorization']).toBe('Bearer token-falso');
    await expect(linha(page, 'guia.txt')).toContainText('Indisponível');
    await expect(linha(page, 'guia.txt').getByRole('button')).toHaveCount(0);
  });

  test('falha ao abrir o conteúdo mostra erro associado ao item', async ({ page }) => {
    const b = new BackendFalso('aluno');
    b.semear('guia.txt', 'text/plain');
    await abrir(page, ROTA.aluno(b), 'aluno', { backend: b });
    b.programarFalhaDeConteudo({ status: 500, code: 'INTERNAL_ERROR' });
    await linha(page, 'guia.txt').getByRole('button', { name: 'Ler texto guia.txt' }).click();
    await expect(linha(page, 'guia.txt').getByRole('alert')).toContainText('Não foi possível abrir guia.txt');
    await expect(linha(page, 'guia.txt')).toHaveAccessibleDescription(/Não foi possível abrir guia\.txt/);
  });

  test('sem materiais: a página segue como antes, com a nota de que não há material', async ({ page }) => {
    const b = new BackendFalso('aluno');
    await abrir(page, ROTA.aluno(b), 'aluno', { backend: b });
    await expect(page.getByText('Nenhum material anexado.')).toBeVisible();
    await expect(page.getByText('O que vamos aprender')).toBeVisible();
  });
});

test.describe('psicólogo', () => {
  test('vê os materiais da versão em revisão; item não liberado aparece como "Indisponível"', async ({ page }) => {
    const b = new BackendFalso('psicologo');
    b.semear('plano.txt', 'text/plain');
    b.semear('bloqueado.pdf', 'application/pdf', 'bloqueado');
    await abrir(page, ROTA.psicologo(b), 'psicologo', { backend: b });
    await expect(page.getByRole('heading', { name: 'Materiais e anexos' })).toBeVisible();
    await expect(linha(page, 'plano.txt')).toContainText('Disponível');
    const l = linha(page, 'bloqueado.pdf');
    await expect(l).toContainText('Indisponível');
    await expect(l.getByRole('button')).toHaveCount(0);
    await expect(l).not.toContainText(/bloqueado\b(?!\.pdf)/i);
    await linha(page, 'plano.txt').getByRole('button', { name: 'Ler texto plano.txt' }).click();
    await expect(page.getByRole('region', { name: 'Conteúdo de plano.txt' })).toBeVisible();
  });
});

test.describe('professor, nos detalhes', () => {
  test('vê o estado real de cada arquivo (liberado, em verificação, bloqueado)', async ({ page }) => {
    const b = new BackendFalso('professor');
    b.semear('a.txt', 'text/plain', 'liberado');
    b.semear('b.txt', 'text/plain', 'em_verificacao');
    b.semear('c.txt', 'text/plain', 'bloqueado');
    b.listagensParaLiberar = 99;
    await abrir(page, ROTA.detalhes(b), 'professor', { backend: b });
    await expect(linha(page, 'a.txt')).toContainText('Disponível');
    await expect(linha(page, 'b.txt')).toContainText('Em verificação');
    await expect(linha(page, 'c.txt')).toContainText('Bloqueado');
    await expect(page.getByText(/2 arquivos ainda não estão liberados/)).toBeVisible();
  });
});
