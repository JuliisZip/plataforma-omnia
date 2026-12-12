import { test, expect } from '@playwright/test';

for (const perfil of ['aluno', 'professor', 'psicologo', 'admin'] as const) {
  test(`atualiza notificações sem recarregar a página: ${perfil}`, async ({ page }) => {
    const usuario = { id: `teste-${perfil}`, nome: 'Pessoa de Teste', email: 'teste@omnia.example', perfil };
    const eventos = {
      aluno: { tipo: 'atividade_disponibilizada', titulo: 'Nova atividade disponível', aplicacaoId: 'aplicacao-teste', acao: 'Ver Atividade' },
      professor: { tipo: 'atividade_aprovada', titulo: 'Atividade aprovada', atividadeId: 'atividade-teste', acao: 'Ver Atividade' },
      psicologo: { tipo: 'curadoria_designada', titulo: 'Atividade designada para revisão', atividadeId: 'atividade-teste', acao: 'Ver fila de curadoria' },
      admin: { tipo: 'curadoria_pendente', titulo: 'Nova atividade para curadoria', atividadeId: 'atividade-teste', acao: 'Ver designações de curadoria' },
    };
    const { acao, ...evento } = eventos[perfil];
    const registros = [{ id: 'notificacao-1', perfilDestino: perfil, ...evento, mensagem: 'Consulte o painel.', lida: false, criadaEm: '2026-12-01T10:00:00Z' }];
    let publicada = false;
    let falha = false;
    await page.clock.install();
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/auth/browser/refresh')) return route.fulfill({ json: { data: { token: 'token-teste' } } });
      if (path.endsWith('/auth/me')) return route.fulfill({ json: { data: usuario } });
      if (path.endsWith('/auth/instituicoes')) return route.fulfill({ json: { data: [{ id: 'escola-teste', nome: 'Escola de Teste' }] } });
      if (path.endsWith('/notificacoes/nao-lidas/quantidade')) return route.fulfill(falha ? { status: 503, json: {} } : { json: { data: { quantidade: publicada ? registros.filter(n => !n.lida).length : 0 } } });
      if (path.endsWith('/notificacoes')) return route.fulfill(falha ? { status: 503, json: {} } : { json: { data: publicada ? registros : [] } });
      if (path.endsWith('/notificacoes/notificacao-1/lida')) {
        registros[0].lida = true;
        return route.fulfill({ json: { data: registros[0] } });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto('/notificacoes');
    await expect(page.getByText('Nenhuma notificação', { exact: true })).toBeVisible();
    await expect(page.locator('header a[href="/notificacoes"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('header nav a[aria-current]')).toHaveCount(0);
    publicada = true;
    await page.clock.fastForward(31_000);
    await expect(page.getByRole('heading', { name: evento.titulo, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Notificações: 1 não lida', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: acao, exact: true })).toBeVisible();
    falha = true;
    await page.clock.fastForward(31_000);
    await expect(page.getByRole('alert')).toContainText('último resultado disponível');
    await expect(page.getByRole('heading', { name: evento.titulo, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Notificações: 1 não lida/ })).toBeVisible();
    falha = false;
    await page.getByRole('button', { name: 'Marcar como lida', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar como lida', exact: true })).toHaveCount(0);
  });
}
