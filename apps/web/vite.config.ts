import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { releaseOrigin } from '../../scripts/release-env.mjs';

// In local dev, /api is proxied to the NestJS server on port 3000.
// In production, set VITE_API_URL to the deployed API URL.
export default defineConfig(({ mode }) => {
  const target = process.env.VITE_DEPLOY_ENV;
  if (target && target !== 'development') {
    if (target !== 'staging' && target !== 'production') throw new Error('Unknown VITE_DEPLOY_ENV');
    releaseOrigin(process.env.VITE_API_URL);
  }
  return {
    envDir: target === 'staging' || target === 'production' ? false : undefined,
    // Keep the Playwright server's lock and dependency cache separate from a live demo.
    cacheDir: mode === 'e2e' ? 'node_modules/.vite-e2e' : undefined,
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': { target: 'http://127.0.0.1:3000', rewrite: (p) => p.replace(/^\/api/, '') },
      },
    },
  };
});
