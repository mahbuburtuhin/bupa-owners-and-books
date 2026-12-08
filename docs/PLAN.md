# Bupa Digital Coding Test — "Owners and Books" Build Plan

## Context

Take-home test for a Bupa engineering interview (brief: https://digitalcodingtest.bupa.com.au/). The repo `/home/mtuhin/projects/BupaCodingTest` is empty. They're assessing how well we understand the problem and whether the code is "production quality, the way you'd ship an enterprise product at Bupa". Hard constraints from the brief:

- **Server side**: fetches `GET https://digitalcodingtest.bupa.com.au/api/v1/bookowners` and returns the books grouped by owner age category. Upstream sends no CORS headers, so a server (BFF) is needed anyway.
- **Client side**: must be **React**. It fetches from _our_ server and displays the data.
- Books are listed **alphabetically** under the headings **"Books owned by Adults"** (age ≥ 18) and **"Books owned by Children"** (age ≤ 17).
- **Get Books** shows all books, grouped and sorted.
- **Hardcover only** shows only `type === "Hardcover"`, and the headings change to **"Hardcover Books owned by Adults/Children"**.
- Brand blue **#0079c8**. **Mobile breakpoint 600px**. It doesn't need to be pixel perfect.
- **Document all assumptions**. Use industry best practice. Submit via GitHub.

Decisions you made: **Node + TypeScript** backend, all extras in scope (Docker, CI, Playwright, observability/hardening), Hardcover only is a **filter action and Get Books resets it**, submission is a **GitHub repo**.

### Upstream API facts (verified live)

Swagger (`/swagger/v1/swagger.json`) has a single untyped `GET /api/v1/bookowners` that returns 200. Payload:

```json
[
  {
    "name": "Jane",
    "age": 23,
    "books": [
      { "name": "Hamlet", "type": "Hardcover" },
      { "name": "Wuthering Heights", "type": "Paperback" }
    ]
  },
  { "name": "Charlotte", "age": 14, "books": [{ "name": "Hamlet", "type": "Paperback" }] },
  {
    "name": "Max",
    "age": 25,
    "books": [
      { "name": "React: The Ultimate Guide", "type": "Hardcover" },
      { "name": "Gulliver's Travels", "type": "Hardcover" },
      { "name": "Jane Eyre", "type": "Paperback" },
      { "name": "Great Expectations", "type": "Hardcover" }
    ]
  },
  {
    "name": "William",
    "age": 15,
    "books": [{ "name": "Great Expectations", "type": "Hardcover" }]
  },
  {
    "name": "Charles",
    "age": 17,
    "books": [
      { "name": "Little Red Riding Hood", "type": "Hardcover" },
      { "name": "The Hobbit", "type": "Ebook" }
    ]
  }
]
```

**Observed reliability (30 samples):** about 65% valid; about 20% a `200` with an empty body; about 10% a `429` with no `Retry-After`; about 7% a `200` with a partial, malformed payload (2 of 5 owners, upper-case keys). See ADR 0007.

Book types seen: `Hardcover`, `Paperback`, `Ebook`. Only Hardcover is ever used as a filter, because the brief only needs All vs Hardcover. Charles (17) is the boundary case and is a child.

### Expected outputs (golden fixtures, which match the screenshots)

| View      | Adults                                                                                                  | Children                                                       |
| --------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| All       | Great Expectations, Gulliver's Travels, Hamlet, Jane Eyre, React: The Ultimate Guide, Wuthering Heights | Great Expectations, Hamlet, Little Red Riding Hood, The Hobbit |
| Hardcover | Great Expectations, Gulliver's Travels, Hamlet, React: The Ultimate Guide                               | Great Expectations, Little Red Riding Hood                     |

### UI spec (from screenshots)

- Full-width blue header bar reading "Owners and Books" in white bold text, centred.
- Each category has a blue (#0079c8) heading block with large white bold text, and a plain list of titles below it.
- **Desktop (>600px)**: the two category columns sit side by side and are centred. Below them is a horizontal rule, then a right-aligned row with the "Hardcover only" underlined blue link on the left of a rounded blue "Get Books" button.
- **Mobile (≤600px)**: the columns stack vertically, each in a white card with a border, rounded corners and an offset drop shadow. Below them is a rule, a full-width "Get Books" button, and "Hardcover only" centred underneath.

---

## Architecture

npm-workspaces monorepo (Node 26 Active LTS, see ADR 0010):

```
apps/server/      Fastify 5 + TypeScript BFF
apps/web/         React 19 + Vite + TypeScript SPA
packages/shared/  zod schemas + TS types for the BFF response (single source of truth)
e2e/              Playwright tests
docker/, .github/workflows/, docs/
```

### Server (`apps/server`)

Layered so the domain logic stays pure and testable:

- `config/`: environment variables validated with zod (`PORT`, `UPSTREAM_BASE_URL`, `UPSTREAM_TIMEOUT_MS`, `CACHE_TTL_MS`, `CORS_ORIGIN`, `LOG_LEVEL`, `RATE_LIMIT_*`). The app fails fast on bad config. A `.env.example` is committed.
- `upstream/bookOwnersClient.ts`: native `fetch` with a per-attempt `AbortSignal.timeout`, and up to 3 retries with jittered backoff for network errors, 408/429/5xx, empty bodies and invalid payloads. Validation is **strict**: if any record is invalid, the whole response is rejected and retried, so partial data is never served (ADR 0007). `books: null` is treated as an empty list.
- `services/cachedBookOwnersSource.ts`: an in-memory, read-through cache of the **validated** owners (TTL 60s). It's a decorator implementing the same interface as the upstream client, and it coalesces concurrent refreshes. If a refresh fails, data up to 1h stale is served and the failure is logged (ADR 0008).
- `domain/books.ts`: pure functions.
  - `categoriseOwner(age)` returns `adult` if age ≥ 18, otherwise `child`. Age must be a non-negative integer.
  - `groupBooks(owners, { type? })` filters by type (case-insensitive, Hardcover only), groups by category, de-duplicates titles within each group (trimmed, case-insensitive) and sorts with `Intl.Collator('en', { sensitivity: 'base', numeric: true })`.
- `routes/books.ts`: `GET /api/v1/books?type=Hardcover`. The only allowed value is `Hardcover` (case-insensitive, `FILTER_BOOK_TYPES = ['Hardcover']`), so any other value gets a 400.
  - Response: `{ "categories": [{ "key": "adults", "label": "Adults", "books": ["Great Expectations", "Hamlet", …] }, { "key": "children", ... }] }`.
  - Both categories are always present, even when empty, in a stable order. Response headers are `Cache-Control: public, max-age=30` and an ETag.
- `routes/health.ts`: `/health/live` and `/health/ready` (ready means the upstream is reachable or the cache is warm).
- Cross-cutting:
  - pino structured logs with a request ID (`x-request-id` is propagated to the upstream call).
  - `@fastify/helmet`, `@fastify/cors` restricted to the configured origin, and `@fastify/rate-limit`.
  - A central error handler that returns RFC 9457 `application/problem+json` for **every** error, including framework errors and 404s. `about:blank` is used for generic statuses, and `/problems/*` types for validation (400), upstream failures (502) and timeouts (504) (ADR 0009).
  - `@fastify/swagger` + swagger-ui at `/docs`, generated from the zod schemas.
  - Graceful shutdown on SIGTERM.

### Client (`apps/web`)

- **TanStack Query** for fetching (loading, error, retry and caching) through a typed `api/booksApi.ts` that parses the response with the shared zod schema. The base URL is relative `/api` (Vite dev proxy locally, nginx proxy in Docker).
- State: `filter: 'all' | 'hardcover' | null`. It starts as `null`, meaning nothing has been requested yet.
  - **Get Books** sets it to `'all'`.
  - **Hardcover only** sets it to `'hardcover'`.
  - The query key includes the filter.
- Components:
  - `AppHeader`
  - `BookCategory` (heading and list), with the heading built as `${filter==='hardcover' ? 'Hardcover ' : ''}Books owned by ${label}`
  - `BookList`
  - `Actions` (the link-styled button plus the primary button)
  - `StatusMessage` for the initial prompt, a loading skeleton, an error with a Retry button, and a "No books found" message for empty categories
  - `ErrorBoundary`
- Styling: CSS Modules plus a `tokens.css` file (`--color-brand: #0079c8`, spacing, radius, shadow). The layout is mobile-first. A single `@media (width > 600px)` in `tokens.css` switches responsive tokens for desktop, so 600px or less counts as mobile (ADR 0011). "Hardcover only" is a `<button>` styled as a link, since it performs an action rather than navigating.
- Accessibility:
  - semantic `<header>`/`<main>`/`<section aria-labelledby>`/`<ul>`
  - an `aria-live="polite"` results region
  - no `aria-pressed`, because the actions aren't toggles. The view is conveyed by the headings and a polite status summary (A21)
  - visible focus rings
  - colour contrast checked: white on #0079c8 is about 4.6:1, which passes AA
  - axe checks in the tests

### Quality tooling

- TypeScript `strict` across all workspaces.
- ESLint 10 flat config (typescript-eslint, @eslint-react, jsx-a11y-x), Prettier, EditorConfig.
- Husky + lint-staged pre-commit hooks.
- Root scripts: `dev` (runs both apps concurrently), `build`, `lint`, `typecheck`, `test`, `test:e2e`, `format`.

---

## Testing strategy

- **Server unit tests (Vitest)**:
  - `domain/books.ts`: the age boundaries 17, 18 and 0, de-duplication, case-insensitive sorting, type filtering, empty input, owners with no books, and both golden fixtures above.
  - Config validation.
  - Client retry and timeout behaviour (using MSW/undici MockAgent).
- **Server integration tests**:
  - `fastify.inject` against the routes with the upstream mocked: the 200 response shape, 400 for a bad `type`, 502/504 mapping, stale-cache fallback, and the health endpoints.
- **Client tests (Vitest + Testing Library + MSW)**:
  - the initial prompt, then Get Books showing the sorted lists, then Hardcover only changing the headings and lists, then Get Books resetting
  - the loading and error states, and that Retry works
  - empty categories
  - axe a11y checks
- **E2E (Playwright)**:
  - Runs the **built** web app and BFF, with the upstream replaced by a stub, so it's deterministic. Each test picks the stub's failure mode through the forwarded `x-request-id`, so error paths go through the real BFF (ADR 0013).
  - Desktop (1280px) and mobile (Pixel 7, 412px) projects that assert the layout differs (columns side by side versus stacked cards), plus an exact check at 600px and 601px.
  - Keyboard-only flow, and axe at WCAG 2.2 AA including colour contrast.
  - Optional `@live` smoke test tag that hits the real Bupa API.
- Coverage thresholds enforced in CI (around 90% for the domain and server layers).

## DevOps

- **Docker**:
  - Multi-stage `apps/server/Dockerfile` (`node:26.14-alpine3.25`, `--ignore-scripts`, production dependencies only, npm removed, non-root, liveness HEALTHCHECK).
  - `apps/web/Dockerfile` builds static assets and serves them with unprivileged nginx. nginx proxies `/api` and `/docs` to the server (overwriting `X-Forwarded-For`, passing on or generating `X-Request-Id`), and adds the SPA fallback, caching and strict security headers.
  - `docker-compose.yml` brings everything up with one command at http://localhost:8080. Both containers are read-only, drop all capabilities and set no-new-privileges, and the BFF isn't published (ADR 0014).
- **GitHub Actions** `ci.yml` (ADR 0015), on pushes to `main`, pull requests and manual runs. Least-privilege permissions, actions pinned to commit SHAs, job timeouts:
  - **quality:** `npm ci`, then format, lint, typecheck, coverage-gated tests, `npm audit` (high and above) and build
  - **e2e:** Playwright on the production builds against the stub upstream, uploading the report
  - **docker:** build, then `up --wait`, then a smoke test that doesn't depend on the upstream
  - **live-smoke:** weekly, the `@live` test against the real Bupa API
- Dependabot, weekly for npm, Actions and both Dockerfiles, with minor and patch updates grouped and conventional commit messages.

## Documentation (a key assessment criterion)

- **README.md**: overview, screenshots, quick start (`npm i && npm run dev`, and `docker compose up`), scripts, architecture diagram (Mermaid), API contract, testing, CI, and a "What I'd do next" section (auth, CDN, distributed cache, feature flags, i18n, real telemetry backend).
- **docs/ASSUMPTIONS.md**: each assumption is recorded in the commit that implements it, with where it's enforced (started in Step 4 with A1 to A7). The planned list:
  1. Age ≥ 18 is an Adult and ≤ 17 is a Child. A negative, non-integer or missing age makes the owner invalid, so it's excluded and logged.
  2. Titles are de-duplicated within each category (case-insensitive, trimmed). The brief asks for a list of books, not of ownership records. The response contains titles only, because that's all the UI displays.
  3. Sorting is case-insensitive using English locale collation, and leading articles are kept, so "The Hobbit" sorts under T, as in the screenshot.
  4. Hardcover is the only filter, because the brief needs nothing else. Type matching is case-insensitive, and books of any type, including unknown ones, appear under Get Books. Hardcover only is a filter action, and Get Books resets to all.
  5. Nothing loads before the first click; a prompt is shown instead, per "When you click Get Books…".
  6. Filtering and grouping happen server-side, because the brief says the server returns grouped data.
  7. Empty categories still show their heading with a "No books" message.
  8. Owner names aren't displayed or returned (data minimisation).
  9. Upstream data is cached for a short TTL because it's static reference data.
  10. Mobile is ≤600px.
- **docs/adr/**: an Architecture Decision Record for each significant decision, written in the same commit as the change (see ADR 0001). Existing ADRs: 0001 the ADR process, 0002 the BFF, 0003 the monorepo with a shared contract, 0004 ESLint 10, 0005 the API scope. Also written: 0006 Fastify and zod, 0007 upstream resilience, 0008 the cache, 0009 the HTTP API conventions, 0010 Node 26, 0011 CSS Modules and design tokens. 0012 TanStack Query, 0013 end-to-end tests against a stub upstream, 0014 hardened containers behind nginx, 0015 CI and supply-chain policy.
- **CLAUDE.md**: commands and architecture for future Claude Code sessions (this completes the earlier `/init` request).

## Execution order (each step is one or more conventional commits)

1. `git init`, the workspace skeleton, tooling (TS, ESLint, Prettier, Husky), `.gitignore`, `.nvmrc`.
2. `packages/shared` schemas, then the server domain logic built test-first against the golden fixtures.
3. The server upstream client, cache, routes, error handling, security plugins, health endpoints, OpenAPI, and integration tests.
4. The web app: tokens and layout matching the screenshots at both breakpoints, data hooks, all UI states, component tests.
5. Playwright e2e for desktop and mobile.
6. Dockerfiles, compose and nginx config.
7. GitHub Actions CI and Dependabot.
8. README, ASSUMPTIONS, CLAUDE.md, screenshots. The ADRs are written during each step.

## Verification

- `npm run lint && npm run typecheck && npm test` all pass, with coverage thresholds met.
- `npm run dev`:
  - open http://localhost:5173, click Get Books, and confirm the lists match the "All" row of the golden table
  - click Hardcover only and confirm the headings gain the "Hardcover" prefix and the lists match the "Hardcover" row
  - resize to ≤600px and confirm the cards stack and the button goes full width
- `curl localhost:3000/api/v1/books?type=Hardcover` returns the expected JSON, and `?type=foo` returns a 400 problem+json.
- Simulate upstream failure (a bad `UPSTREAM_BASE_URL`) and confirm a 502 problem+json from the API and an error state with Retry in the UI.
- `npm run test:e2e` passes for both the desktop and mobile projects.
- `docker compose up --build` serves http://localhost:8080 with the same behaviour, and the health checks are green.
- Push to GitHub and confirm the CI workflow passes.
