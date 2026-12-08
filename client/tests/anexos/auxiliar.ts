import { expect, type Locator, type Page } from '@playwright/test';
import { BackendFalso, type Perfil } from './fake/backendFalso';

export type Tema = 'claro' | 'escuro' | 'daltonico' | 'alto_contraste';
export type Fonte = 'padrao' | 'muito_grande';

export const ROTA = {
  professor: (b: BackendFalso) => `/professor/atividades/${b.atividadeId}/editar`,
  detalhes: (b: BackendFalso) => `/professor/atividades/${b.atividadeId}`,
  psicologo: (b: BackendFalso) => `/psicologo/curadoria/${b.atividadeId}`,
  aluno: (b: BackendFalso) => `/aluno/aplicacoes/${b.aplicacaoId}/executar`,
};

// Abre uma tela já autenticada pelo backend falso, com o tema e a fonte pedidos (como a tela de acessibilidade grava).
export async function abrir(page: Page, rota: string, perfil: Perfil = 'professor', opcoes: { tema?: Tema; fonte?: Fonte; largura?: number; backend?: BackendFalso } = {}): Promise<BackendFalso> {
  const backend = opcoes.backend ?? new BackendFalso(perfil);
  await backend.instalar(page);
  const config = { tema: opcoes.tema ?? 'claro', voz: 'feminina', velocidadeLeitura: 1, tamanhoFonte: opcoes.fonte ?? 'padrao' };
  await page.addInitScript(([chave, valor]) => localStorage.setItem(chave!, valor!), [`omnia:configuracoes-acessibilidade:${backend.usuario.id}`, JSON.stringify(config)]);
  if (opcoes.largura) await page.setViewportSize({ width: opcoes.largura, height: 900 });
  await page.goto(rota);
  return backend;
}

export const ESPACAMENTO_AMPLIADO = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';

export function arquivo(nome: string, mime: string, conteudo: string | Buffer = 'conteúdo de teste') {
  return { name: nome, mimeType: mime, buffer: typeof conteudo === 'string' ? Buffer.from(conteudo) : conteudo };
}
export const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

export const linha = (page: Page, nome: string): Locator => page.getByRole('listitem').filter({ has: page.getByText(nome, { exact: true }) });
export async function semRolagemHorizontal(page: Page, largura: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
}
