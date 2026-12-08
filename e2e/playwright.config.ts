import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run the production builds (`npm run build` first) in a real browser:
 *
 *   browser → vite preview (built web app, :4180) → /api proxy → BFF (dist, :3100) → upstream
 *
 * By default the upstream is the deterministic stub on :4010, so tests never depend on the
 * live Bupa API's intermittent failures. `npm run e2e:live` runs only `@live` tests against the
 * real upstream instead.
 *
 * Dedicated ports avoid clashing with the dev servers (3000/5173).
 */
const live = process.env.E2E_UPSTREAM === 'live';
const STUB_PORT = 4010;
const BFF_PORT = 3100;
const WEB_PORT = 4180;

const stubServer = {
  stdout: 'pipe' as const,
  command: 'node stub-upstream.ts',
  url: `http://127.0.0.1:${STUB_PORT}/health`,
  env: { STUB_PORT: String(STUB_PORT) },
  reuseExistingServer: false,
};

const bffServer = {
  // stdout (JSON logs) stays quiet: failure-mode tests log expected errors. Start-up
  // failures go to stderr, which Playwright always shows.
  command: 'node --enable-source-maps ../apps/server/dist/server.mjs',
  url: `http://127.0.0.1:${BFF_PORT}/health/live`,
  reuseExistingServer: false,
  env: {
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(BFF_PORT),
    LOG_LEVEL: 'warn',
    UPSTREAM_BASE_URL: live
      ? 'https://digitalcodingtest.bupa.com.au'
      : `http://127.0.0.1:${STUB_PORT}`,
    // Against the stub: no caching, so every request reaches the upstream and each test
    // controls exactly what it gets back, plus one quick retry.
    ...(!live && { CACHE_TTL_MS: '0', CACHE_MAX_STALE_MS: '0', UPSTREAM_RETRIES: '1' }),
    RATE_LIMIT_MAX: '10000',
  },
};

const webServer = {
  stdout: 'pipe' as const,
  // Bind explicitly: Vite's default `localhost` resolves to ::1 first on hosts that map
  // localhost to IPv6 too (e.g. GitHub's Ubuntu runners), which the IPv4 URL below never reaches.
  command: `npm run preview -w @bupa/web -- --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
  cwd: '..',
  url: `http://127.0.0.1:${WEB_PORT}`,
  env: { API_PROXY_TARGET: `http://127.0.0.1:${BFF_PORT}` },
  reuseExistingServer: false,
};

export default defineConfig({
  testDir: './tests',
  // One worker: all tests share one BFF, which coalesces concurrent upstream refreshes into a
  // single call made with the first caller's request ID (ADR 0008). In parallel, a test could
  // receive the upstream failure mode another test chose. Serial runs keep each test's
  // upstream behaviour its own.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  ...(live ? {} : { grepInvert: /@live/ }),
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
      testIgnore: '**/*.mobile.spec.ts',
    },
    {
      // Pixel 7 (412px wide) runs in Chromium; the iPhone profiles default to WebKit.
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testIgnore: '**/*.desktop.spec.ts',
    },
  ],
  webServer: live ? [bffServer, webServer] : [stubServer, bffServer, webServer],
});
