import { defineConfig } from '@playwright/test';

// Testes da interface de anexos (fase 4). Dois servidores Vite PRÓPRIOS, só para estes testes:
//   - 5183: interface de anexos LIGADA (VITE_ANEXOS_UI=true);
//   - 5184: interface FORÇADAMENTE desligada (VITE_ANEXOS_UI=false), usada para provar que nada muda sem a configuração e como linha de base
//           do axe (violações já existentes não contam como novas).
// O VITE_API_URL aponta para um domínio .invalid e o backend é falso (page.route): nenhuma chamada chega ao backend real nem a
// qualquer outro processo em execução. As portas 5173 e 3000 pertencem a outros processos e não são usadas.
const ligada = Number(process.env.OMNIA_ANEXOS_PORTA ?? 5183);
const desligada = Number(process.env.OMNIA_ANEXOS_PORTA_DESLIGADA ?? 5184);
const servidor = (porta: number, ligar: boolean) => ({
  command: `npx vite --port ${porta} --strictPort --host localhost`,
  url: `http://localhost:${porta}`,
  reuseExistingServer: false,
  timeout: 120_000,
  env: { VITE_ANEXOS_UI: ligar ? 'true' : 'false', VITE_API_URL: 'http://omnia-fake.invalid/api', NODE_ENV: 'development' },
});
const usar = { channel: 'chrome' as const, headless: true, trace: 'off' as const, screenshot: 'off' as const, video: 'off' as const };
export default defineConfig({
  testDir: './tests/anexos',
  workers: 1,
  retries: 0,
  timeout: 120_000,
  projects: [
    { name: 'ligada', testIgnore: /desligada\.spec\.ts|axe\.spec\.ts/, use: { ...usar, baseURL: `http://localhost:${ligada}` } },
    { name: 'desligada', testMatch: /desligada\.spec\.ts/, use: { ...usar, baseURL: `http://localhost:${desligada}` } },
    { name: 'axe', testMatch: /axe\.spec\.ts/, use: { ...usar, baseURL: `http://localhost:${ligada}` } },
  ],
  webServer: [servidor(ligada, true), servidor(desligada, false)],
});
