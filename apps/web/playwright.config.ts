import { defineConfig } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const baseURL = 'http://127.0.0.1:5174';
const apiURL = 'http://127.0.0.1:3033';
// Pass disposable credentials to the API fixture and Playwright workers only.
process.env.EV360_E2E_ADMIN ??= randomUUID();
process.env.EV360_E2E_DEALER ??= randomUUID();
process.env.EV360_E2E_DRIVER ??= randomUUID();

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  workers: 1,
  use: {
    baseURL,
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    timezoneId: 'Asia/Phnom_Penh',
    reducedMotion: 'reduce',
  },
  webServer: [
    {
      command: 'pnpm --filter ev360-api dev',
      url: apiURL + '/v1/health',
      env: {
        EV360_DEMO: 'true',
        EV360_LOCAL_DB: 'memory://',
        PORT: '3033',
        SUPABASE_URL: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
        NODE_ENV: 'development',
        ADMIN_PASSWORD: process.env.EV360_E2E_ADMIN,
        DEALER_PASSWORD: process.env.EV360_E2E_DEALER,
        DRIVER_PASSWORD: process.env.EV360_E2E_DRIVER,
        WEB_ORIGIN: baseURL,
      },
      timeout: 120_000,
    },
    {
      command: 'pnpm exec vite --mode e2e --host 127.0.0.1 --port 5174 --strictPort',
      url: baseURL,
      env: { VITE_API_URL: apiURL },
    },
    {
      command: 'pnpm exec vite preview --host 127.0.0.1 --port 5175 --strictPort',
      url: 'http://127.0.0.1:5175',
    },
  ],
});
