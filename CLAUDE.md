# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The Bupa digital coding test: a React SPA that lists book titles under the age category of
their owners (Adults are 18 and over, Children 17 and under), with a "Hardcover only" filter.
It's served by a Node.js/TypeScript backend-for-frontend (BFF) in front of Bupa's
**unreliable** upstream API. Read `README.md` for the overview, `docs/ASSUMPTIONS.md` for how
the brief is interpreted, and `docs/adr/` for why things are built the way they are.

## Commands

The toolchain is Node 26. `.npmrc` sets `engine-strict=true`, so npm refuses other versions.
If nvm's default isn't 26, prefix commands with `. ~/.nvm/nvm.sh && nvm use --silent &&`.

```bash
npm ci                     # install (npm workspaces)
npm run dev                # BFF :3000 (tsx watch) + web :5173 (Vite, proxies /api)
npm run validate           # format:check, lint, typecheck, test:coverage, build (= CI quality job)
npm test                   # Vitest in every workspace; test:coverage enforces thresholds
npm test -w @bupa/server -- test/domain/books.test.ts -t "Hardcover only"   # one file / one test
npm test -w @bupa/web -- src/App.test.tsx
npm run build && npm run test:e2e                        # Playwright needs the production builds
npx playwright test -c e2e/playwright.config.ts -g "keyboard"   # one e2e test
npm run e2e:live -w @bupa/e2e                            # @live smoke test against the real API
docker compose up --build                                # full stack on http://localhost:8080
```

If Chromium fails to launch with missing shared libraries, run
`npx playwright install --with-deps chromium`. On this WSL machine without sudo, set
`LD_LIBRARY_PATH=~/.cache/ms-playwright/locallibs/root/usr/lib/x86_64-linux-gnu` instead.

## Architecture (big picture)

- **`packages/shared`**: the API contract as zod schemas, exported as TypeScript source
  (no build step).
  - The BFF validates its responses and generates OpenAPI from it, and the client parses
    every response with it.
  - Change the contract here, and both sides fail typecheck or tests until they agree.
  - `FILTER_BOOK_TYPES = ['Hardcover']`: the brief needs nothing more. Don't add filters
    speculatively.
- **`apps/server`** (Fastify 5). A request flows:
  `routes/books.ts` → `CachedBookOwnersSource` (60s TTL, stale-if-error, **coalesces
  concurrent refreshes**) → `BookOwnersClient` (per-attempt timeout, retries with jitter,
  **strict** zod parse: any invalid record rejects the whole payload) →
  `domain/books.ts` (pure rules) → `{ categories, filter }`.
  - `buildApp()` in `app.ts` is the testable factory. `server.ts` is just the process
    entrypoint (config, wiring, listen, graceful shutdown).
  - Every error is RFC 9457 Problem Details (`plugins/errorHandler.ts`), including Fastify
    `frameworkErrors`.
  - The request ID is validated, echoed, logged and forwarded upstream.
  - The bundle is built by **tsdown** (`dist/server.mjs`), with `@bupa/shared` inlined.
- **`apps/web`** (React 19, Vite 8):
  - `useBooks(filter)` uses TanStack Query, with `skipToken` until the first click.
  - `fetchBooks` normalises every failure to `ApiError`.
  - `BooksResults` renders the idle, loading, error, empty and refresh-failed states.
    **Headings come from the response's `filter.type`**, not from UI state.
  - Styling is CSS Modules plus `src/styles/tokens.css`. **That file holds the app's only
    media query** (`width > 600px`), which switches responsive tokens. Never put breakpoints
    in components.
- **`e2e`**: Playwright runs the **built** BFF and `vite preview` against `stub-upstream.ts`.
  - Tests pick the upstream's failure mode by sending `x-request-id: e2e-upstream-{500|empty|partial|flaky}-…`,
    which the BFF forwards.
  - It runs with **one worker** on purpose: the BFF's request coalescing would otherwise give
    a test another test's upstream behaviour.
  - Layout assertions live in `*.desktop.spec.ts` and `*.mobile.spec.ts`, with no
    conditionals or skips.
- **Docker**: the server is a multi-stage Node image (production dependencies, non-root,
  npm removed). The web image is unprivileged nginx serving the SPA and proxying
  `/api` and `/docs`. Compose runs both read-only with all capabilities dropped.

## Conventions (follow these)

- **Commits** follow the convention in `docs/IMPLEMENTATION_PLAN.md` ("Commit message
  convention"): a `type(scope): summary` subject of at most 72 characters, a bulleted body
  wrapped at 72, and a `Co-Authored-By` trailer. Fixes to earlier work get their own `fix(…)`
  commit.
- **Decisions are documented in the same commit** as the change: a new ADR in `docs/adr/`
  (and a row in its README index) for significant choices, and a row in
  `docs/ASSUMPTIONS.md` for every interpretation of the brief, naming the code or test that
  enforces it. Accepted ADRs aren't rewritten; add a dated `## Notes` entry or supersede them.
- **Keep to the brief.** Propose speculative features or fields rather than building them.
- **Add a dependency in the change that first uses it.** After any `npm install`, check the
  workspace's `package.json`: npm repeatedly **dropped** an already-hoisted package from a
  workspace manifest (zod, react, and the e2e devDependencies). Re-run the install if one is
  missing.
- Keep coverage at 100%. Thresholds fail the build. Vitest doesn't type-check, so always run
  `npm run typecheck` too.
- Never add test-only code paths to the BFF. Control behaviour through config or the stub.

## Version-specific pitfalls already hit

- **ESLint 10** uses `@eslint-react` (which includes the hooks rules, so don't add
  `eslint-plugin-react-hooks`) and `eslint-plugin-jsx-a11y-x`. Ref variables must end in
  `Ref`.
- **MSW 3:** `server.listen({ onUnhandledFrame: 'error' })`. The old `onUnhandledRequest`
  is silently ignored. MSW always fills in `statusText`.
- **npm 11** blocks install scripts. `allowScripts` in the root `package.json` denies
  esbuild's (not needed), and Docker uses `--ignore-scripts`.
- **Vite 8** allows only one dev server per project, and `localhost` may resolve to `::1`
  (bind `--host 127.0.0.1` when tooling waits on an IPv4 URL).
- Stop background servers **by PID** (`$!`, or the PID from `ss -ltnp`). `pkill -f` or
  `pgrep -f` patterns match the calling shell and kill it.
