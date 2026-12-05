import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests', testIgnore: ['anexos/**', 'integracao/**'], workers: 1, retries: 0,
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', headless: true, trace: 'off', screenshot: 'off', video: 'off' },
});
