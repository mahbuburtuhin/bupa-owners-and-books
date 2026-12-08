import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * The browser only ever calls the same-origin `/api` path. Locally, Vite proxies it to the
 * BFF; in Docker, nginx does (ADR 0002). So the client never needs CORS or an API URL.
 */
const apiProxy = {
  '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: true },
};

/**
 * The production Content-Security-Policy, read from the nginx config so there is one source
 * of truth. `vite preview` (which the e2e tests use) sends it too, so the tests run under the
 * real policy. The dev server doesn't, because Vite's hot reload relies on inline scripts.
 */
function productionCsp(): string {
  const nginxHeaders = readFileSync(
    new URL('./nginx/security-headers.conf', import.meta.url),
    'utf8',
  );
  const csp = /add_header Content-Security-Policy "([^"]+)"/.exec(nginxHeaders)?.[1];
  if (!csp) throw new Error('Content-Security-Policy not found in nginx/security-headers.conf');
  return csp;
}

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: apiProxy },
  preview: {
    port: 4173,
    strictPort: true,
    proxy: apiProxy,
    headers: { 'Content-Security-Policy': productionCsp() },
  },
  build: { sourcemap: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    css: { modules: { classNameStrategy: 'non-scoped' } },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
