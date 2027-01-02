import { defineConfig } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// Generated for this isolated test run. Never forwarded to Metro or app bundles.
process.env.EV360_E2E_DEALER ??= randomUUID();

const baseURL = 'http://127.0.0.1:8093';
const api = 'http://127.0.0.1:3043';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 125_000,
  expect: { timeout: 45_000 },
  workers: 1,
  use: {
    actionTimeout: 15_000,
    baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 375, height: 812 }, timezoneId: 'Asia/Phnom_Penh',
    reducedMotion: 'reduce',
  },
  webServer: [
    {
      command: 'node ../api/dist/main.js',
      url: api + '/v1/health',
      timeout: 60_000,
      env: {
        NODE_ENV: 'development', EV360_DEMO: 'true', EV360_LOCAL_DB: 'memory://',
        ADMIN_PASSWORD: randomUUID(), DEALER_PASSWORD: process.env.EV360_E2E_DEALER,
        PORT: '3043', WEB_ORIGIN: baseURL, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '',
      },
    },
    {
      command: 'pnpm exec expo start --localhost --port 8093',
      url: baseURL,
      timeout: 90_000,
      env: {
        EV360_E2E_DEALER: '', EV360_MOBILE_VARIANT: 'development', EXPO_PUBLIC_API_URL: api, EXPO_PUBLIC_AUTH_MODE: '', EXPO_NO_TELEMETRY: '1',
        CI: '1', NODE_ENV: 'development', EXPO_OFFLINE: '1',
      },
    },
  ],
});
