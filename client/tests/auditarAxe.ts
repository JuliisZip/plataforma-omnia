import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { appendFile } from 'node:fs/promises';

export async function auditarAxe(page: Page, estado: string) {
  const destino = process.env.OMNIA_AXE_JSONL;
  if (!destino) return;
  const resultado = await new AxeBuilder({page}).analyze();
  const pagina = new URL(page.url()).pathname.replace(/[a-f0-9-]{36}/gi, ':id');
  await appendFile(destino, JSON.stringify({
    pagina, estado, tema: await page.locator('html').getAttribute('data-omnia-theme'),
    incompletas: resultado.incomplete.map(v=>v.id),
    violacoes: resultado.violations.map(v=>({ regra:v.id, impacto:v.impact, tags:v.tags,
      elementos:v.nodes.map(n=>({ alvo:n.target, evidencia:n.failureSummary })) }))
  })+'\n');
}
