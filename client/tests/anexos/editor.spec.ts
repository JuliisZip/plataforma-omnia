import { expect, test } from '@playwright/test';
import { abrir, arquivo, linha, PNG_1X1, ROTA } from './auxiliar';

// Editor de anexos do professor, contra o backend FALSO (page.route). Interface ligada (servidor 5183).
const seletor = (page: import('@playwright/test').Page) => page.getByLabel('Selecionar arquivos');
const salvar = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /Salvar nova versão|Salvando/ });

test('zero anexos segue o fluxo atual: mensagem, salvar sem anexos e nenhuma chamada de envio', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  await expect(page.getByRole('heading', { name: 'Materiais e anexos' })).toBeVisible();
  await expect(page.getByText('Nenhum arquivo anexado. Você pode salvar a atividade sem anexos.')).toBeVisible();
  await expect(salvar(page)).toBeEnabled();
  await salvar(page).click();
  await expect(page).toHaveURL(/\/professor\/atividades\/22222222-2222-4222-8222-222222222222$/);
  expect(b.requisicoes.some((r) => r.metodo === 'PATCH' && r.caminho === `/atividades/${b.atividadeId}`)).toBe(true);
  expect(b.requisicoes.some((r) => r.metodo === 'POST')).toBe(false);
});

test('seleção por teclado com input rotulado; vários arquivos viram envios individuais com chaves diferentes e no máximo 2 ao mesmo tempo', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  const soltar = b.segurarEnvios();
  // O input é alcançável pelo rótulo e pelo teclado.
  await seletor(page).focus();
  await expect(seletor(page)).toBeFocused();
  await seletor(page).setInputFiles([arquivo('um.txt', 'text/plain'), arquivo('dois.pdf', 'application/pdf', '%PDF-1.4\n%%EOF\n'), arquivo('tres.png', 'image/png', PNG_1X1)]);
  await expect(linha(page, 'um.txt')).toBeVisible();
  await expect(linha(page, 'dois.pdf')).toBeVisible();
  await expect(linha(page, 'tres.png')).toBeVisible();
  // por linha: nome, formato e tamanho
  await expect(linha(page, 'um.txt')).toContainText('TXT');
  await expect(linha(page, 'um.txt')).toContainText(/\d+ bytes/);
  await expect(linha(page, 'dois.pdf')).toContainText('PDF');
  await expect(linha(page, 'tres.png')).toContainText('PNG');
  // a terceira espera na fila (limite de 2 transferências ao mesmo tempo)
  await expect(page.getByText('Na fila para envio')).toHaveCount(1);
  await expect.poll(() => b.enviosAtivos).toBe(2);
  // progresso com nome e valor acessíveis
  const progresso = page.getByRole('progressbar', { name: 'Envio de um.txt' });
  await expect(progresso).toBeVisible();
  await expect(progresso).toHaveAttribute('aria-valuetext', /de .*bytes|de .*KB/);
  // "Salvar" desabilitado, com o motivo visível, associado e anunciado
  await expect(salvar(page)).toBeDisabled();
  await expect(salvar(page)).toHaveAccessibleDescription(/Salvar fica indisponível enquanto os arquivos são enviados/);
  await expect(page.getByRole('status').filter({ hasText: 'Salvar indisponível enquanto os arquivos são enviados.' })).toHaveCount(1);
  soltar();
  await expect(page.getByText('Salvar fica indisponível')).toHaveCount(0);
  await expect(salvar(page)).toBeEnabled();
  expect(b.maxEnviosSimultaneos).toBeLessThanOrEqual(2);
  const posts = b.requisicoes.filter((r) => r.metodo === 'POST');
  expect(posts).toHaveLength(3);
  expect(new Set(posts.map((p) => p.operacao)).size).toBe(3);
  for (const p of posts) expect(p.operacao).toMatch(/^[0-9a-f-]{36}$/);
});

test('depois do envio o arquivo fica em verificação e passa a liberado; o anúncio é uma frase curta', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  b.listagensParaLiberar = 2;
  await seletor(page).setInputFiles(arquivo('aula.txt', 'text/plain', 'texto da aula'));
  await expect(linha(page, 'aula.txt')).toContainText('Em verificação');
  await expect(page.getByRole('status').filter({ hasText: 'aula.txt: enviado, em verificação.' })).toHaveCount(1);
  await expect(linha(page, 'aula.txt')).toContainText('Liberado', { timeout: 15_000 });
  await expect(page.getByRole('status').filter({ hasText: 'aula.txt: liberado.' })).toHaveCount(1);
});

test('arquivo bloqueado: estado "Bloqueado", orientação para remover ou substituir', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  b.listagensParaLiberar = 1;
  await seletor(page).setInputFiles(arquivo('suspeito-bloqueado.txt', 'text/plain'));
  const l = linha(page, 'suspeito-bloqueado.txt');
  await expect(l).toContainText('Bloqueado: remova ou substitua o arquivo', { timeout: 15_000 });
  await expect(page.getByRole('status').filter({ hasText: 'Remova ou substitua o arquivo.' })).toHaveCount(1);
});

test('repetir usa a MESMA chave de operação (503 CONFLITO_TEMPORARIO)', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  b.programarFalhaDeEnvio({ status: 503, code: 'CONFLITO_TEMPORARIO', cabecalhos: { 'retry-after': '2' } });
  await seletor(page).setInputFiles(arquivo('repete.txt', 'text/plain'));
  const l = linha(page, 'repete.txt');
  await expect(l.getByRole('alert')).toHaveText('O serviço está ocupado. Tente repetir em instantes.');
  await expect(salvar(page)).toBeEnabled(); // falhou: não há mais transferência
  await l.getByRole('button', { name: 'Repetir envio de repete.txt' }).click();
  await expect(l).toContainText('Em verificação');
  const posts = b.requisicoes.filter((r) => r.metodo === 'POST');
  expect(posts).toHaveLength(2);
  expect(posts[0]!.operacao).toBe(posts[1]!.operacao);
  expect(b.versaoAtual.anexos).toHaveLength(1);
});

test('409 VERSAO_DESATUALIZADA: repete na versão atual com a mesma chave, sem duplicar, e o Salvar passa a usar a versão atual', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  await expect(seletor(page)).toBeVisible(); // a tela carregou a versão atual antes de outra aba salvar
  const antiga = b.versaoAtual.id;
  const nova = b.salvarEmOutraAba().id; // outra aba salvou: a versão da tela ficou desatualizada
  await seletor(page).setInputFiles(arquivo('stale.txt', 'text/plain'));
  await expect(linha(page, 'stale.txt')).toContainText(/Em verificação|Liberado/); // a recarga da lista já pode ter concluído a verificação do falso
  const posts = b.requisicoes.filter((r) => r.metodo === 'POST');
  expect(posts).toHaveLength(2);
  expect(posts[0]!.operacao).toBe(posts[1]!.operacao);
  expect((posts[0]!.corpo as { versao: string }).versao).toBe(antiga);
  expect((posts[1]!.corpo as { versao: string }).versao).toBe(nova);
  expect(b.versoes.get(nova)!.anexos).toHaveLength(1);
  expect(b.versoes.get(antiga)!.anexos).toHaveLength(0);
  await salvar(page).click();
  await expect(page).toHaveURL(/\/professor\/atividades\/22222222-2222-4222-8222-222222222222$/);
  const patch = b.requisicoes.find((r) => r.metodo === 'PATCH' && r.caminho === `/atividades/${b.atividadeId}`)!;
  expect((patch.corpo as { versaoId: string }).versaoId).toBe(nova);
});

test('repetição depois de o item já ter sido herdado pela versão nova devolve o item existente (sem novo objeto)', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  const soltar = b.segurarEnvios();
  await seletor(page).setInputFiles(arquivo('herdado.txt', 'text/plain'));
  await expect.poll(() => b.requisicoes.filter((r) => r.metodo === 'POST').length).toBe(1);
  // o servidor confirma o item na versão antiga, e outra aba salva antes de a resposta chegar
  const chave = b.requisicoes.find((r) => r.metodo === 'POST')!.operacao!;
  const a = b.semear('herdado.txt', 'text/plain', 'em_verificacao');
  a.operacao = chave;
  b.salvarEmOutraAba();
  soltar();
  await expect(linha(page, 'herdado.txt')).toBeVisible();
  expect(b.versaoAtual.anexos.filter((x) => x.operacao === chave)).toHaveLength(1);
});

for (const [nome, falha, esperado, repetivel] of [
  ['413 acima do limite', { status: 413, code: 'ARQUIVO_MUITO_GRANDE' }, /O arquivo passa de 10 MB/, false],
  ['415 formato', { status: 415, code: 'FORMATO_INVALIDO' }, /Formato não aceito/, false],
  ['409 LIMITE_ANEXOS', { status: 409, code: 'LIMITE_ANEXOS' }, /já tem 5 arquivos/, false],
  ['409 COTA_EXCEDIDA', { status: 409, code: 'COTA_EXCEDIDA' }, /espaço de armazenamento da escola/, false],
  ['409 OPERACAO_REUTILIZADA', { status: 409, code: 'OPERACAO_REUTILIZADA' }, /já foi usado para outro arquivo/, false],
  ['409 ANEXO_INDISPONIVEL', { status: 409, code: 'ANEXO_INDISPONIVEL' }, /material está indisponível/, false],
  ['422 nome inválido', { status: 422, code: 'NOME_ARQUIVO_INVALIDO' }, /Renomeie o arquivo/, false],
  ['422 TEXTO_ALTERNATIVO_OBRIGATORIO', { status: 422, code: 'TEXTO_ALTERNATIVO_OBRIGATORIO' }, /Descreva cada imagem/, false],
  ['503 CONFLITO_TEMPORARIO', { status: 503, code: 'CONFLITO_TEMPORARIO' }, /serviço está ocupado/, true],
  ['429 TRANSFERENCIAS_SIMULTANEAS', { status: 429, code: 'TRANSFERENCIAS_SIMULTANEAS' }, /envios demais em andamento/, true],
  ['500 genérico', { status: 500, code: 'INTERNAL_ERROR' }, /Tente repetir/, true],
] as const) {
  test(`erro de domínio associado ao item: ${nome}`, async ({ page }) => {
    const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
    b.programarFalhaDeEnvio(falha);
    await seletor(page).setInputFiles(arquivo('erro.txt', 'text/plain'));
    const l = linha(page, 'erro.txt');
    const alerta = l.getByRole('alert');
    await expect(alerta).toHaveText(esperado);
    // o erro está ligado à linha pela descrição acessível
    await expect(l).toHaveAccessibleDescription(new RegExp(esperado.source));
    await expect(l.getByRole('button', { name: 'Repetir envio de erro.txt' })).toHaveCount(repetivel ? 1 : 0);
    await expect(l.getByRole('button', { name: 'Descartar erro.txt' })).toHaveCount(1);
    await expect(l).toContainText('Falha no envio');
  });
}

test('validação local: formato e tamanho (10 MB decimal, 10.000.001 bytes recusa) e arquivo vazio, sem chamar o servidor', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  await seletor(page).setInputFiles([
    arquivo('programa.exe', 'application/x-msdownload'),
    arquivo('grande.pdf', 'application/pdf', Buffer.alloc(10_000_001, 1)),
    arquivo('vazio.txt', 'text/plain', ''),
  ]);
  await expect(linha(page, 'programa.exe').getByRole('alert')).toHaveText(/Formato não aceito/);
  await expect(linha(page, 'grande.pdf').getByRole('alert')).toHaveText(/passa de 10 MB/);
  await expect(linha(page, 'grande.pdf')).toContainText('PDF · 10 MB');
  await expect(linha(page, 'vazio.txt').getByRole('alert')).toHaveText(/vazio/);
  expect(b.requisicoes.filter((r) => r.metodo === 'POST')).toHaveLength(0);
  // exatamente 10.000.000 bytes é aceito
  await seletor(page).setInputFiles(arquivo('limite.txt', 'text/plain', Buffer.alloc(10_000_000, 97)));
  await expect(linha(page, 'limite.txt')).toContainText('TXT · 10 MB');
  await expect.poll(() => b.requisicoes.filter((r) => r.metodo === 'POST').length).toBe(1);
});

test('no máximo 5 arquivos por versão: o excedente é recusado e o seletor é desabilitado quando cheio', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  for (let i = 1; i <= 4; i++) b.semear(`existente-${i}.txt`, 'text/plain');
  await page.reload();
  await expect(linha(page, 'existente-4.txt')).toBeVisible();
  await seletor(page).setInputFiles([arquivo('quinto.txt', 'text/plain'), arquivo('sexto.txt', 'text/plain')]);
  await expect(linha(page, 'sexto.txt').getByRole('alert')).toHaveText(/já tem 5 arquivos/);
  await expect(seletor(page)).toBeDisabled();
  await expect(page.getByText('Limite de 5 arquivos atingido')).toBeVisible();
});

test('cancelar um envio em andamento remove a linha e anuncia', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  const soltar = b.segurarEnvios();
  await seletor(page).setInputFiles(arquivo('cancela.txt', 'text/plain'));
  await expect(salvar(page)).toBeDisabled();
  await page.getByRole('button', { name: 'Cancelar envio de cancela.txt' }).click();
  await expect(linha(page, 'cancela.txt')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Envio de cancela.txt cancelado.' })).toHaveCount(1);
  await expect(salvar(page)).toBeEnabled();
  soltar();
});

test('remover pede confirmação que cita o nome, cancelar devolve o foco ao botão e confirmar leva o foco à lista', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  b.semear('plano.txt', 'text/plain');
  b.semear('outro.txt', 'text/plain');
  await page.reload();
  const remover = page.getByRole('button', { name: 'Remover plano.txt' });
  await remover.focus();
  await page.keyboard.press('Enter');
  const dialogo = page.getByRole('dialog', { name: 'Remover arquivo?' });
  await expect(dialogo).toContainText('Remover “plano.txt” desta versão?');
  await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  await expect(remover).toBeFocused();
  expect(b.requisicoes.some((r) => r.metodo === 'DELETE')).toBe(false);
  await remover.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remover arquivo' }).click();
  await expect(linha(page, 'plano.txt')).toHaveCount(0);
  await expect(linha(page, 'outro.txt')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Arquivos desta versão' })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'plano.txt removido.' })).toHaveCount(1);
  expect(b.requisicoes.filter((r) => r.metodo === 'DELETE')).toHaveLength(1);
});

test('texto alternativo: obrigatório para imagens, aviso agregado, salvo ao sair do campo', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  b.semear('mapa.png', 'image/png');
  b.semear('regras.pdf', 'application/pdf');
  await page.reload();
  const campo = page.getByLabel('Texto alternativo de mapa.png (obrigatório para imagens)');
  await expect(campo).toBeVisible();
  await expect(page.getByLabel(/Texto alternativo de regras\.pdf/)).toHaveCount(0); // só imagens
  await expect(page.getByText('1 imagem ainda precisa de texto alternativo para ir à curadoria.')).toBeVisible();
  await campo.focus();
  await page.keyboard.press('Tab'); // sai vazio
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await expect(campo).toHaveAccessibleDescription(/Descreva a imagem\. O texto alternativo é obrigatório/);
  await campo.fill('Mapa do bairro com a escola ao centro.');
  await page.keyboard.press('Tab');
  await expect(page.getByText('1 imagem ainda precisa')).toHaveCount(0);
  const patch = b.requisicoes.find((r) => r.metodo === 'PATCH' && r.caminho.includes('/anexos/'))!;
  expect((patch.corpo as { alternativo: string }).alternativo).toBe('Mapa do bairro com a escola ao centro.');
  await expect(page.getByRole('status').filter({ hasText: 'Texto alternativo de mapa.png salvo.' })).toHaveCount(1);
});

test('recarregar a página traz os arquivos e o estado de cada um', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222/editar');
  b.semear('a.txt', 'text/plain', 'liberado');
  b.semear('b.txt', 'text/plain', 'em_verificacao');
  b.listagensParaLiberar = 99;
  await page.reload();
  await expect(linha(page, 'a.txt')).toContainText('Liberado');
  await expect(linha(page, 'b.txt')).toContainText('Em verificação');
});

test('versão que não é rascunho: lista somente leitura e orientação, sem editor de envio', async ({ page }) => {
  const b = new (await import('./fake/backendFalso')).BackendFalso('professor');
  b.atividadeStatus = 'validada';
  b.semear('final.txt', 'text/plain');
  await abrir(page, ROTA.professor(b), 'professor', { backend: b });
  await expect(page.getByLabel('Selecionar arquivos')).toHaveCount(0);
  await expect(linha(page, 'final.txt')).toBeVisible();
  await expect(page.getByText(/Para adicionar ou remover arquivos, salve a nova versão/)).toBeVisible();
});

test('detalhes da atividade: aviso de pendências e mensagens do envio à curadoria (409 ANEXO_PENDENTE e 422)', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades/22222222-2222-4222-8222-222222222222');
  b.semear('verificando.txt', 'text/plain', 'em_verificacao');
  b.listagensParaLiberar = 99;
  await page.reload();
  await expect(page.getByText(/1 arquivo ainda não está liberado/)).toBeVisible();
  page.on('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Enviar para Curadoria' }).click();
  await expect(page.getByText('Há arquivos ainda em verificação ou bloqueados. Aguarde a liberação, corrija ou remova o item.')).toBeVisible();
  // liberado, mas imagem sem texto alternativo: 422
  b.versaoAtual.anexos[0]!.estado = 'liberado';
  b.semear('foto.png', 'image/png', 'liberado');
  await page.reload();
  await expect(page.getByText(/1 imagem está sem texto alternativo/)).toBeVisible();
  await page.getByRole('button', { name: 'Enviar para Curadoria' }).click();
  await expect(page.getByText('Descreva cada imagem (texto alternativo) antes de enviar à curadoria.')).toBeVisible();
});

test('modal de nova atividade: com a interface ligada o aviso orienta salvar antes de anexar', async ({ page }) => {
  const b = await abrir(page, '/professor/atividades');
  void b;
  await page.getByRole('button', { name: /Nova atividade/ }).first().click();
  await expect(page.getByText('Salve o rascunho para anexar arquivos: depois de salvo, abra Editar atividade e use Materiais e anexos.')).toBeVisible();
  await expect(page.getByText('O envio de arquivos será disponibilizado após a integração com a API.')).toHaveCount(0);
});
