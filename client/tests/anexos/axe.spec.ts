import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { appendFile } from 'node:fs/promises';
import { BackendFalso, type Perfil } from './fake/backendFalso';
import { ESPACAMENTO_AMPLIADO, abrir, arquivo, linha, ROTA, semRolagemHorizontal, type Tema } from './auxiliar';

// Axe nos três temas (claro, escuro, daltônico), a 320 px, com fonte "Muito grande" e espaçamento ampliado.
// "Nenhuma violação nova": (1) zero violações dentro dos componentes de anexos ([data-anexos]); (2) fora deles, só valem as
// violações que NÃO existem na mesma tela com a interface DESLIGADA (servidor 5184, linha de base). Violações que já existiam
// são listadas no relatório (OMNIA_AXE_JSONL), não ocultadas.
const LIGADA = `http://localhost:${process.env.OMNIA_ANEXOS_PORTA ?? 5183}`;
const DESLIGADA = `http://localhost:${process.env.OMNIA_ANEXOS_PORTA_DESLIGADA ?? 5184}`;
const TEMAS: Tema[] = ['claro', 'escuro', 'daltonico', 'alto_contraste'];

type Preparar = (b: BackendFalso) => void;
const TELAS: { nome: string; perfil: Perfil; rota: (b: BackendFalso) => string; preparar: Preparar; depois?: (p: Page, b: BackendFalso) => Promise<void> }[] = [
  {
    nome: 'editor do professor (estados variados)', perfil: 'professor', rota: ROTA.professor,
    preparar: (b) => {
      b.semear('liberado.txt', 'text/plain', 'liberado');
      b.semear('verificando.pdf', 'application/pdf', 'em_verificacao');
      b.semear('bloqueado.txt', 'text/plain', 'bloqueado');
      b.semear('foto-sem-texto.png', 'image/png', 'liberado');
      b.listagensParaLiberar = 999;
    },
    depois: async (p, b) => {
      // uma linha com erro associado e uma imagem tocada sem texto alternativo
      b.programarFalhaDeEnvio({ status: 503, code: 'CONFLITO_TEMPORARIO' });
      await p.getByLabel('Selecionar arquivos').setInputFiles(arquivo('falhou.txt', 'text/plain'));
      await expect(linha(p, 'falhou.txt').getByRole('alert')).toBeVisible();
      const campo = p.getByLabel(/Texto alternativo de foto-sem-texto\.png/);
      await campo.focus();
      await p.keyboard.press('Tab');
      await expect(campo).toHaveAttribute('aria-invalid', 'true');
    },
  },
  {
    nome: 'editor com envio em andamento e "Salvar" desabilitado', perfil: 'professor', rota: ROTA.professor, preparar: () => undefined,
    depois: async (p, b) => {
      const soltar = b.segurarEnvios();
      await p.getByLabel('Selecionar arquivos').setInputFiles([arquivo('a.txt', 'text/plain'), arquivo('b.txt', 'text/plain'), arquivo('c.txt', 'text/plain')]);
      await expect(p.getByRole('progressbar', { name: 'Envio de a.txt' })).toBeVisible();
      await expect(p.getByRole('button', { name: /Salvar nova versão/ })).toBeDisabled();
      (b as unknown as { soltar: () => void }).soltar = soltar;
    },
  },
  {
    nome: 'diálogo de remoção', perfil: 'professor', rota: ROTA.professor,
    preparar: (b) => void b.semear('remover-este.txt', 'text/plain'),
    depois: async (p) => {
      await p.getByRole('button', { name: 'Remover remover-este.txt' }).click();
      await expect(p.getByRole('dialog')).toBeVisible();
    },
  },
  {
    nome: 'detalhes do professor', perfil: 'professor', rota: ROTA.detalhes,
    preparar: (b) => {
      b.semear('a.txt', 'text/plain', 'liberado');
      b.semear('b.pdf', 'application/pdf', 'em_verificacao');
      b.semear('c.png', 'image/png', 'bloqueado');
    },
  },
  {
    nome: 'leitura do aluno', perfil: 'aluno', rota: ROTA.aluno,
    preparar: (b) => {
      b.semear('guia.txt', 'text/plain', 'liberado');
      b.semear('mapa.png', 'image/png', 'liberado', 'Mapa do bairro com a escola ao centro.');
      b.semear('regras.pdf', 'application/pdf', 'liberado');
      b.semear('suspeito.txt', 'text/plain', 'bloqueado');
    },
    depois: async (p) => {
      await linha(p, 'guia.txt').getByRole('button', { name: 'Ler texto guia.txt' }).click();
      await linha(p, 'mapa.png').getByRole('button', { name: 'Ver imagem mapa.png' }).click();
      await expect(p.getByRole('img', { name: /Mapa do bairro/ })).toBeVisible();
    },
  },
  {
    nome: 'leitura do psicólogo', perfil: 'psicologo', rota: ROTA.psicologo,
    preparar: (b) => {
      b.semear('plano.txt', 'text/plain', 'liberado');
      b.semear('bloqueado.pdf', 'application/pdf', 'bloqueado');
    },
  },
];

async function violacoes(page: Page) {
  const r = await new AxeBuilder({ page }).analyze();
  const dentro = await page.evaluate(() => Array.from(document.querySelectorAll('[data-anexos]')).map((_, i) => i));
  const lista: { regra: string; impacto: string | null | undefined; alvo: string; dentro: boolean }[] = [];
  for (const v of r.violations)
    for (const n of v.nodes) {
      const alvo = n.target.join(' ');
      const emAnexos = await page.evaluate((sel) => !!document.querySelector(sel)?.closest('[data-anexos]'), alvo).catch(() => false);
      lista.push({ regra: v.id, impacto: v.impact, alvo, dentro: emAnexos });
    }
  return { lista, secoes: dentro.length, incompletas: r.incomplete.map((i) => i.id) };
}

for (const tela of TELAS) {
  for (const tema of TEMAS) {
    test(`axe: ${tela.nome}: tema ${tema}, 320 px, fonte Muito grande e espaçamento ampliado`, async ({ page, browser }) => {
      const config = { tema, fonte: 'muito_grande' as const, largura: 320 };
      const b = new BackendFalso(tela.perfil);
      tela.preparar(b);
      await abrir(page, LIGADA + tela.rota(b), tela.perfil, { ...config, backend: b });
      await expect(page.locator('main, [role="main"]').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      if (tela.depois) await tela.depois(page, b);
      await page.addStyleTag({ content: ESPACAMENTO_AMPLIADO });
      await expect(page.locator('html')).toHaveAttribute('data-omnia-theme', tema);
      await expect(page.locator('html')).toHaveAttribute('data-omnia-font-size', 'muito_grande');
      await semRolagemHorizontal(page, 320);
      const com = await violacoes(page);
      expect(com.secoes, 'a tela deve ter ao menos uma seção de anexos').toBeGreaterThan(0);

      // Linha de base: a mesma tela, com a interface desligada.
      const contexto = await browser.newContext({ viewport: { width: 320, height: 900 } });
      const paginaBase = await contexto.newPage();
      const baseBackend = new BackendFalso(tela.perfil);
      tela.preparar(baseBackend);
      await abrir(paginaBase, DESLIGADA + tela.rota(baseBackend), tela.perfil, { ...config, backend: baseBackend });
      await paginaBase.waitForLoadState('networkidle');
      await paginaBase.addStyleTag({ content: ESPACAMENTO_AMPLIADO });
      const base = await violacoes(paginaBase);
      await contexto.close();

      const chave = (v: { regra: string; alvo: string }) => v.regra;
      const regrasDaBase = new Set(base.lista.map(chave));
      const dentroDeAnexos = com.lista.filter((v) => v.dentro);
      const foraNovas = com.lista.filter((v) => !v.dentro && !regrasDaBase.has(v.regra));
      if (process.env.OMNIA_AXE_JSONL)
        await appendFile(process.env.OMNIA_AXE_JSONL, JSON.stringify({ tela: tela.nome, tema, largura: 320, fonte: 'muito_grande', espacamento: true,
          violacoesEmAnexos: dentroDeAnexos, violacoesNovasFora: foraNovas, violacoesDaLinhaDeBase: base.lista, incompletas: com.incompletas }) + '\n');
      test.info().annotations.push({ type: 'linha-de-base', description: `${base.lista.length} violação(ões) já existentes fora dos anexos` });
      expect(dentroDeAnexos, 'violações dentro dos componentes de anexos').toEqual([]);
      expect(foraNovas, 'violações novas fora dos componentes (inexistentes com a interface desligada)').toEqual([]);
      await (b as unknown as { soltar?: () => void }).soltar?.();
    });
  }
}

test('axe: o mesmo editor a 1280 px, fonte padrão, tema claro (sem violações em anexos)', async ({ page }) => {
  const b = new BackendFalso('professor');
  TELAS[0]!.preparar(b);
  await abrir(page, LIGADA + ROTA.professor(b), 'professor', { backend: b });
  await expect(page.getByRole('heading', { name: 'Materiais e anexos' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const r = await violacoes(page);
  expect(r.lista.filter((v) => v.dentro)).toEqual([]);
});
