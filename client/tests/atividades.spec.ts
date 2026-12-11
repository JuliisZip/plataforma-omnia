import { concluirOnboarding } from './concluirOnboarding';
import { auditarAxe } from './auditarAxe';
import { test, expect } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import {
  limparAtividadeTeste,
  conferirPersistencia, prepararRevisorAdicional, limparRevisorAdicional,
  limparSessoesTeste,
} from '../../server/scripts/atividades-e2e.mjs';

test('atividade: aprovar, distribuir, responder, enviar feedback e conferir persistência', async ({
  page,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(10000);
  const senha = process.env.SEED_PASSWORD;
  if (!senha) throw new Error('Configure SEED_PASSWORD.');
  const titulo = `E2E Atividade ${randomUUID()}`;
  let id: string | undefined;
  const hashes = new Set<string>();
  const capturas: Promise<void>[] = [];
  page.on('response', (response) => {
    if (response.ok() && /\/api\/auth\/browser\/(login|refresh)$/.test(response.url())) {
      capturas.push(
        response.headerValue('set-cookie').then((header) => {
          const cookie = header?.match(/omnia_refresh=([a-f0-9]{96})/);
          if (cookie) hashes.add(createHash('sha256').update(cookie[1]).digest('hex'));
        }),
      );
    }
  });
  const auxiliar = await prepararRevisorAdicional();
  const resposta = 'As duas imagens têm formas semelhantes.';
  const comentario = 'Separar as etapas ajudou na comparação.';
  async function entrar(perfil: string) {
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill(`${perfil}@omnia.example`);
    await page.getByLabel('Senha', { exact: true }).fill(senha!);
    await page.getByRole('button', { name: 'Entrar na plataforma', exact: true }).click();
    await concluirOnboarding(page);
    await expect(page).toHaveURL(perfil==='admin' ? /\/administracao$/ : new RegExp(`/${perfil}/`));
  }
  async function sair() {
    await page.getByRole('button',{name:'Sair',exact:true}).click();
    await expect(page).toHaveURL(/login$/);
  }
  try {
    await entrar('professor');
    await page.goto('/professor/atividades');
    await page.getByRole('button', { name: /Nova atividade/i }).click();
    await auditarAxe(page, 'criar atividade');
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
    await page.getByPlaceholder('Digite uma instrução').fill('Descreva uma semelhança');
    await page.getByPlaceholder('Digite uma instrução').press('Enter');
    const created = page.waitForResponse(
      (r) => r.url().endsWith('/api/atividades') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Salvar Rascunho', exact: true }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    id = (await response.json()).data.id;
    await page.goto(`/professor/atividades/${id}`);
    await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /Enviar para.*Curadoria/i }).click();
    await expect(
      page.locator('[role="status"]').filter({ hasText: 'enviada para a Curadoria' }),
    ).toBeVisible();
    await sair();
    const apiBase = 'http://localhost:3000/api';
    await entrar('admin');
    const ficha=page.getByRole('article').filter({hasText:titulo});
    await ficha.getByRole('button',{name:'Designar revisor'}).click();
    const seletor=ficha.getByLabel('Psicólogo elegível');
    await expect(seletor).toBeFocused();
    await ficha.getByRole('button',{name:'Cancelar'}).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading',{name:'Painel administrativo'})).toBeFocused();
    await ficha.getByRole('button',{name:'Designar revisor'}).focus();
    await page.keyboard.press('Enter');
    await expect(seletor).toBeFocused();
    await seletor.selectOption({label:'Demo psicologo'});
    await ficha.getByLabel('Motivo da designação').fill('Revisão do ensaio');
    const tamanho=page.viewportSize()!;
    await page.setViewportSize({width:320,height:800});
    for(const tema of [/^Escuro/,/^Modo daltônico/,/^Claro/]){
      await page.getByRole('button',{name:'Abrir configurações de acessibilidade'}).click();
      const dialog=page.getByRole('dialog');
      await dialog.getByRole('button',{name:tema}).click();
      await dialog.getByRole('button',{name:'Muito grande',exact:true}).click();
      await page.keyboard.press('Escape');
      const estilo=await page.addStyleTag({content:'*{letter-spacing:.12em!important;word-spacing:.16em!important;line-height:1.5!important}p{margin-bottom:2em!important}'});
      await auditarAxe(page,'admin: confirmação '+tema.source);
      const medidas = await page.evaluate(() => ({ largura: document.documentElement.scrollWidth, excedentes: [...document.querySelectorAll("body *")].filter(el => el.getBoundingClientRect().right > 320).slice(-20).map(el => [el.tagName, el.className, el.getBoundingClientRect().width]) }));
      expect(medidas.largura, JSON.stringify(medidas.excedentes)).toBeLessThanOrEqual(320);
      await estilo.evaluate(el=>el.remove());
    }
    await page.setViewportSize(tamanho);
    const outraAba=await page.context().newPage();
    await outraAba.goto('/administracao');
    const outraFicha=outraAba.getByRole('article').filter({hasText:titulo});
    await outraFicha.getByRole('button',{name:'Designar revisor'}).click();
    await outraFicha.getByLabel('Psicólogo elegível').selectOption({label:'Revisor auxiliar fictício'});
    await outraFicha.getByLabel('Motivo da designação').fill('Confirmado em outra aba');
    await outraFicha.getByRole('button',{name:'Confirmar designação'}).click();
    await expect(outraFicha.getByText(/Revisor atual/)).toBeVisible();
    await outraAba.close();
    await ficha.getByRole('button',{name:'Confirmar designação'}).click();
    await expect(page.getByRole('alert')).toContainText('designação mudou');
    await expect(ficha.getByText(/Revisor atual/)).toBeVisible();
    await auditarAxe(page,'admin: conflito e fila atualizada');
    await ficha.getByRole('button',{name:'Substituir revisor'}).click();
    await seletor.selectOption({label:'Demo psicologo'});
    await ficha.getByLabel('Motivo da designação').fill('Substituição confirmada após releitura');
    await ficha.getByRole('button',{name:'Confirmar designação'}).click();
    // Status da fila de designações (o painel também tem o status das solicitações de acesso, vindo da área pública).
    await expect(page.getByRole('heading', { level: 2, name: 'Designações de curadoria' }).locator('xpath=following-sibling::p[@role="status"][1]')).toContainText('Designação confirmada');
    await expect(ficha.getByText('Revisor atual: Demo psicologo')).toBeVisible();
    let liberar!: () => void;
    const pausa = new Promise<void>(resolve => { liberar = resolve; });
    await page.route('**/gestao/versoes-pendentes', async route => {
      const resposta = await route.fetch();
      await pausa;
      await route.fulfill({response:resposta}).catch(() => undefined);
    }, {times:1});
    const pendente = page.waitForRequest(req=>req.url().endsWith('/gestao/versoes-pendentes'));
    await page.getByRole('button',{name:'Atualizar fila'}).click();
    await pendente;
    try { await sair(); } finally { liberar(); }
    await expect(ficha).toHaveCount(0);
    await entrar('psicologo');
    await page.goto('/psicologo/curadoria');
    await page.getByRole('article').filter({hasText:titulo}).getByRole('link',{name:'Revisar Atividade'}).click();
    await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
    await auditarAxe(page, 'revisão');
    for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check();
    for (const criterio of ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes']) {
      await page.locator(`#parecer-${criterio}`).fill('Proposta atende ao critério.');
    }
    const approved = page.waitForResponse((r) => r.url().endsWith(`/curadoria/${id}/aprovar`));
    await page.getByRole('button', { name: 'Aprovar Atividade', exact: true }).click();
    expect((await approved).status()).toBe(200);
    await sair();
    await entrar('professor');
    await page.goto(`/professor/atividades/${id}`);
    await expect(page.getByText('Validada', { exact: true })).toBeVisible();
    const resumo = page.getByText('Compartilhamento na biblioteca global',{exact:true});
    await resumo.focus(); await page.keyboard.press('Enter');
    await expect(page.getByRole('button',{name:'Publicar versão'})).toBeDisabled();
    await auditarAxe(page,'biblioteca: prévia de publicação');
    await resumo.focus();await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Aplicar Atividade', exact: true }).click();
    const turma = page.getByRole('option', { name: /^Turma demonstração — 1 alunos$/ });
    await expect(turma).toHaveCount(1);
    await page.getByRole('combobox').selectOption((await turma.getAttribute('value')) as string);
    await page.getByRole('radio', { name: /Alunos Específicos/ }).check();
    await expect(page.getByRole('checkbox', { name: 'Demo aluno', exact: true })).toBeVisible();
    await auditarAxe(page, 'distribuição');
    await page.getByRole('radio', { name: /Turma Completa/ }).check();
    const dia = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
    await page.locator('#data-inicio').fill(dia(-1) + 'T08:00');
    await page.locator('#data-encerramento').fill(dia(1) + 'T18:00');
    const publicacao = page.waitForResponse(
      (r) => r.url().endsWith('/api/aplicacoes') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Aplicar Atividade', exact: true }).click();
    const publicada = await publicacao;
    expect(publicada.status()).toBe(201);
    const aplicacao = (await publicada.json()).data;
    expect(aplicacao.alunosIds).toHaveLength(1);
    await expect(page).toHaveURL(/aplicar\/sucesso/);
    await page.goto(`/professor/atividades/${id}`);
    await page.getByRole('button', { name: 'Editar atividade', exact: true }).click();
    await page.getByLabel('Título', { exact: true }).fill(`${titulo} revisada`);
    await page.getByRole('button', { name: 'Salvar nova versão' }).click();
    await expect(page.getByRole('heading', { name: `${titulo} revisada`, exact: true })).toBeVisible();
    await expect(page.getByText('Rascunho', { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Consultar versões' }).click();
    await expect(
      page.locator('summary').filter({ hasText: `Versão 1 — validada — ${titulo}` }),
    ).toBeVisible();
    await expect(page.locator('summary').filter({ hasText: 'Versão 2 — rascunho' })).toBeVisible();
    await sair();
    await entrar('aluno');
    const painel = page.url();
    const cartao = page
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });
    await cartao.getByRole('button', { name: 'Começar Atividade' }).click();
    await expect(page.getByText('Compare as duas imagens', { exact: true }).first()).toBeVisible();
    const campo = page.getByRole('textbox', {name:'Sua resposta'});
    await page.route('**/resposta', route => route.fulfill({status:503,json:{}}), {times:1});
    await campo.fill(resposta);
    await expect(page.getByText('Alterações ainda não salvas.')).toBeVisible();
    const repetir = page.getByRole('button',{name:'Tentar salvar novamente'});
    await expect(repetir).toBeVisible();
    await expect(campo).toHaveValue(resposta);
    const viewport = page.viewportSize();
    await page.setViewportSize({width:320,height:800});
    await page.getByRole('button',{name:'Abrir configurações de acessibilidade'}).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.getByRole('button',{name:'Muito grande',exact:true}).click();
    await page.keyboard.press('Escape');
    const estilo = await page.addStyleTag({content:'*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}'});
    await expect(repetir).toBeVisible();
    const medidas = await page.evaluate(() => ({ largura: document.documentElement.scrollWidth, excedentes: [...document.querySelectorAll("body *")].filter(el => el.getBoundingClientRect().right > 320).slice(-20).map(el => [el.tagName, el.className, el.getBoundingClientRect().width]) }));
      expect(medidas.largura, JSON.stringify(medidas.excedentes)).toBeLessThanOrEqual(320);
    await auditarAxe(page,'núcleo: falha de salvamento');
    await estilo.evaluate(node=>node.remove());
    await page.getByRole('button',{name:'Abrir configurações de acessibilidade'}).click();
    await dialogo.getByRole('button',{name:'Padrão',exact:true}).first().click();
    await page.keyboard.press('Escape');
    if(viewport) await page.setViewportSize(viewport);
    const salvou = page.waitForResponse(
      (r) =>
        r.url().endsWith('/resposta') &&
        r.request().method() === 'PUT' &&
        r.request().postDataJSON().texto === resposta,
    );
    let continuar!: () => void;
    const espera = new Promise<void>(resolve => { continuar = resolve; });
    await page.route('**/resposta', async route => {
      await espera;
      await route.continue();
    }, {times:1});
    await repetir.focus();
    await page.keyboard.press('Enter');
    try {
      await expect(page.getByText('Salvando resposta…')).toBeVisible();
      await expect(page.getByText('Resposta salva.', {exact:true})).toHaveCount(0);
      await auditarAxe(page, 'núcleo: salvamento em andamento');
    } finally {
      continuar();
    }
    expect((await salvou).status()).toBe(200);
    await expect(page.getByText('Resposta salva.',{exact:true})).toBeVisible();
    await auditarAxe(page,'núcleo: resposta confirmada');
    await page.getByRole('button', { name: /Próxima Etapa/ }).click();
    await expect(page.getByRole('heading',{name:'Instrução da atividade',exact:true})).toBeFocused();
    await expect(page.getByRole('button', { name: /Finalizar Atividade/ })).toBeVisible();
    await auditarAxe(page, 'execução');
    await page.reload();
    await expect(campo).toHaveValue(resposta);
    await expect(page.getByText(/Etapa registrada: 2 de 2/)).toBeVisible();
    await expect(page.getByText('50%',{exact:true})).toBeVisible();
    const finalizar = page.getByRole('button', { name: /Finalizar Atividade/ });
    for (const nome of [/^Escuro/, /^Modo daltônico/, /^Claro/]) {
      await page.getByRole('button',{name:'Abrir configurações de acessibilidade'}).click();
      await page.getByRole('dialog').getByRole('button',{name:nome}).click();
      await page.keyboard.press('Escape');
      await expect(finalizar).toHaveCSS('color','rgb(255, 255, 255)');
      await finalizar.focus();
      await auditarAxe(page,'finalização por tema');
      if (await page.locator('html').getAttribute('data-omnia-theme') === 'escuro') {
        const lenta = page.getByRole('button',{name:'Lenta', exact:true});
        await lenta.focus();
        // Texto: a regra do tema escuro da área pública (index.css:65, text-violet-* com !important) aplica #c7d2fe; o contorno segue #ddd6fe.
        await expect(lenta).toHaveCSS('color','rgb(199, 210, 254)');
        await expect(lenta).toHaveCSS('outline-color','rgb(221, 214, 254)');
        await lenta.hover();
        await auditarAxe(page,'extra: velocidade em foco e hover');
        await lenta.click();
        await expect(lenta).toHaveAttribute('aria-pressed','true');
        await auditarAxe(page,'extra: velocidade selecionada');
        console.log('Cores escuras', await page.locator('.exec-controle,.exec-etapa > .uppercase').evaluateAll(nodes=>nodes.map(n=>{
          const css=getComputedStyle(n); return [n.textContent?.trim(),css.color,css.backgroundColor,css.borderColor];
        })));
        await page.getByRole('button',{name:'Normal',exact:true}).click();
        await finalizar.focus();
      }
      await expect(finalizar).toHaveCSS('background-color','rgb(6, 95, 70)');
      await finalizar.hover();
      await expect(finalizar).toHaveCSS('background-color','rgb(6, 78, 59)');
      await page.mouse.move(0,0);
    }
    await finalizar.click();
    await expect(page.getByText('Atividade concluída. O feedback é opcional.')).toBeVisible();
    const sentimento = page.getByRole('button', { name: /Muito bem/i });
    await sentimento.focus(); await page.keyboard.press('Space');
    await expect(sentimento).toHaveAttribute('aria-pressed','true');
    const ajuda = page.getByRole('button', { name: 'Um pouco', exact: true });
    await ajuda.focus(); await page.keyboard.press('Enter');
    await expect(ajuda).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button', { name: 'Etapas separadas' }).click();
    await page.getByRole('textbox', {name:/Quer contar/}).fill(comentario);
    await page.route('**/feedback', r=>r.fulfill({status:503,json:{message:'Falha de ensaio'}}),{times:1});
    await page.getByRole('button',{name:'Enviar Feedback'}).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await auditarAxe(page,'erro feedback');
    const enviou = page.waitForResponse(
      (r) => r.url().endsWith('/feedback') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Enviar Feedback' }).click();
    expect((await enviou).status()).toBe(201);
    await page.reload();
    await expect(page.getByText(comentario, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ver Atividade' }).click();
    await expect(campo).toHaveValue(resposta);
    await expect(campo).toHaveAttribute('readonly', '');
    await page.goto('/aluno/atividades/' + id + '/executar');
    await expect(page).toHaveURL('/aluno/aplicacoes/' + aplicacao.id + '/executar');
    await expect(campo).toHaveValue(resposta);
    await page.goto('/notificacoes');
    const aviso = page
      .getByRole('article')
      .filter({ hasText: 'Consulte as atividades disponíveis no seu painel.' });
    await expect(aviso.getByRole('heading', { name: 'Nova atividade disponível' })).toBeVisible();
    await auditarAxe(page, 'notificação');
    await aviso.getByRole('button', { name: 'Marcar como lida' }).click();
    await expect(aviso.getByText('Nova', { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(aviso).toBeVisible();
    await expect(aviso.getByRole('button', { name: 'Marcar como lida' })).toHaveCount(0);
    await page.goto(painel);
    await expect(cartao.getByRole('button', { name: 'Ver Feedback' })).toBeVisible();
    await conferirPersistencia(id, aplicacao.id, titulo, resposta, comentario);
    const professor = await page.request.post(apiBase + '/auth/login', {
      data: { email: 'professor@omnia.example', senha },
    });
    const authProfessor = { Authorization: 'Bearer ' + (await professor.json()).data.token };
    const escolas = await page.request.get(apiBase+'/auth/instituicoes',{headers:authProfessor});
    const credenciais = {...authProfessor,'X-Instituicao-Id':(await escolas.json()).data[0].id};
    try {
      const segunda = await page.request.post(apiBase + '/aplicacoes', {
        headers: credenciais,
        data: {
          atividadeId: id,
          versaoId: aplicacao.versaoId,
          turmaId: aplicacao.turmaId,
          tipoDestinatario: 'turma_completa',
          alunosIds: [],
          dataInicio: aplicacao.dataInicio,
          dataEncerramento: aplicacao.dataEncerramento,
          enviarNotificacao: false,
        },
      });
      expect(segunda.status()).toBe(201);
      const destino = (await segunda.json()).data.id;
      await page.goto('/aluno/atividades/' + id + '/executar');
      await expect(page.getByRole('heading', { name: 'Escolha a distribuição' })).toBeVisible();
      await auditarAxe(page, 'escolher distribuição');
      await page.locator('a[href="/aluno/aplicacoes/' + destino + '/executar"]').click();
      await expect(campo).toHaveValue('');
      // O banco isolado cobre a revogação real. Aqui exercitamos sua comunicação durante a edição.
      await page.route('**/resposta', route => route.fulfill({status:404,json:{}}), {times:1});
      await campo.fill('Texto fictício desta distribuição');
      await expect(page.getByRole('alert')).toHaveText('Esta atividade não está disponível para você.');
      await expect(campo).toHaveCount(0);
      await auditarAxe(page, 'núcleo: autorização encerrada');
      await page.goto('/aluno/atividades/' + randomUUID() + '/executar');
      await expect(page.getByText('Atividade indisponível.', { exact: true })).toBeVisible();
    } finally {
      await page.request.post(apiBase + '/auth/logout', { headers: credenciais });
    }
    console.log('Fluxo persistido no PostgreSQL. Atividade %s, aplicação %s', id, aplicacao.id);
  } finally {
    await sair();
    await Promise.all(capturas);
    try {
      if (id) await limparAtividadeTeste(id, titulo);
    } finally {
      await limparSessoesTeste([...hashes]);
      await limparRevisorAdicional(auxiliar);
    }
  }
});
