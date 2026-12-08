# 0013. Run end-to-end tests on production builds against a deterministic stub upstream

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Unit and component tests cover each layer separately, but not the deployed shape: the built
  web app behind a proxy, the bundled BFF, real HTTP between them, and a real browser doing
  layout at the 600px breakpoint. Colour contrast also can't be measured in jsdom.
- The live Bupa API fails about 35% of the time ([0007](0007-upstream-resilience-policy.md)),
  so tests against it would be flaky.
- The interesting behaviour is in the failure paths (retry, strict validation, error copy,
  Try again), and these should be tested **through the BFF**, not by mocking it away.

## Options considered

1. **Mock `/api` in the browser (`page.route`).** Deterministic, but it bypasses the BFF, so
   retries, validation and Problem Details are never exercised end to end.
2. **Run against the live upstream.** Realistic, but flaky, and it can't force specific
   failures.
3. **Run production builds against a stub upstream** whose behaviour each test chooses.

## Decision

- Playwright starts three processes on dedicated ports:
  - `stub-upstream.ts` (:4010), run directly by Node 26's type stripping
  - the **built** BFF `dist/server.mjs` (:3100), with `UPSTREAM_BASE_URL` set to the stub
  - `vite preview` of the **built** web app (:4180), with its `/api` proxy pointing at the BFF
- Each test chooses an upstream failure mode by having the browser send an `x-request-id`
  such as `e2e-upstream-partial-<uuid>`. The BFF validates it, forwards it upstream, and
  returns it as the error reference. The stub supports `500`, `empty`, `partial` (the
  malformed payload seen live) and `flaky` (fails once, then succeeds). That's the real
  production mechanism, and nothing test-only lives in the BFF.
- The BFF runs with `CACHE_TTL_MS=0`, so every request reaches the stub and tests stay
  independent.
- There are two projects: `desktop` (Chrome at 1280×800) and `mobile` (Pixel 7, 412px).
  Layout assertions live in `*.desktop.spec.ts` and `*.mobile.spec.ts`, which each project
  ignores for the other, so tests need no conditionals or skips.
- `@axe-core/playwright` checks WCAG 2.2 AA **including colour contrast** in each state.
- A `@live` smoke test, excluded by default, runs against the real upstream with
  `npm run e2e:live`.

## Consequences

- The failure modes observed on the live API are reproduced deterministically, through every
  layer.
- `npm run build` must run before the e2e tests, because they deliberately test the build
  artifacts. CI does this (Step 14).
- Only Chromium is covered. Adding Firefox and WebKit projects is a one-line change each, but
  WebKit needs extra system libraries. Revisit for wider browser support.
- A mutation check proved the layout tests catch real regressions: moving the breakpoint to
  640px made the 600px test fail.

## Notes

- 2026-12-08: the suite runs with **one worker**. With several workers sharing one BFF, the
  BFF's request coalescing ([0008](0008-in-memory-cache-with-stale-if-error.md)) could give
  a test the upstream failure mode that a concurrent test had chosen. That's correct
  production behaviour, because all requests are for the same resource, but it breaks the
  per-request stub modes. A serial run takes about 38s. Three repeated CI-mode runs
  (78 tests) passed with no flaky results.
- 2026-12-08 (final review): `vite preview` now sends the **production CSP**, read from
  `apps/web/nginx/security-headers.conf` so there's one source of truth. The e2e suite
  therefore runs under the real policy, and `csp.spec.ts` fails on any violation. It caught
  zod's eval probe when that fix was removed.
