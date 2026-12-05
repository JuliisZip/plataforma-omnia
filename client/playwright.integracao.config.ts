import { defineConfig } from '@playwright/test';

// Testes de ponta a ponta com o backend REAL (API, worker e banco descartavel subidos pelo script de ambiente da etapa C).
// OMNIA_WEB e OMNIA_API indicam o frontend e a API (portas livres, diferentes de 3000 e 5173). Nada de page.route no backend.
export default defineConfig({
  testDir: './tests/integracao',
  workers: 1,
  retries: 0,
  timeout: 300_000,
  use: { baseURL: process.env.OMNIA_WEB ?? 'http://localhost:5190', channel: 'chrome', headless: true, trace: 'off', screenshot: 'off', video: 'off' },
});
