# Owners and Books

[![CI](https://github.com/mahbuburtuhin/bupa-owners-and-books/actions/workflows/ci.yml/badge.svg)](https://github.com/mahbuburtuhin/bupa-owners-and-books/actions/workflows/ci.yml)

A solution to the [Bupa Australia coding test](https://digitalcodingtest.bupa.com.au/). A
**React** client lists every book, alphabetically, under the age category of its owner. It
gets the data from a **Node.js + TypeScript backend-for-frontend (BFF)**, which fetches and
processes the data from Bupa's book owners API.

| Desktop                                                            | Mobile (600px or less)                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![Desktop: Get Books](docs/screenshots/desktop-all.png)            | ![Mobile: Get Books](docs/screenshots/mobile-all.png)            |
| ![Desktop: Hardcover only](docs/screenshots/desktop-hardcover.png) | ![Mobile: Hardcover only](docs/screenshots/mobile-hardcover.png) |

<sub>Captured from the Docker stack with live data, in headless Chromium. The font was set to
Ubuntu Sans to approximate macOS and Windows UI fonts, because the only default font on
headless Linux (DejaVu Sans) is much wider.</sub>

## Contents

- [The brief, and where it's met](#the-brief-and-where-its-met)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [API](#api)
- [Configuration](#configuration)
- [Testing](#testing)
- [Quality, security and accessibility](#quality-security-and-accessibility)
- [Documentation](#documentation)
- [What I'd do next](#what-id-do-next)

## The brief, and where it's met

| Requirement                                                                            | Implementation                                                                                                                                  | Verified by                                              |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| A server side that returns the grouped data                                            | Fastify BFF, `GET /api/v1/books` ([ADR 0002](docs/adr/0002-backend-for-frontend.md))                                                            | `apps/server/test/app.test.ts`                           |
| A client side that fetches from that server and displays the data                      | React + TanStack Query, through the same-origin `/api` proxy                                                                                    | `apps/web/src/App.test.tsx`, `e2e/tests/books.spec.ts`   |
| Books in **alphabetical order** under **Adults** (18+) and **Children** (17 and under) | `apps/server/src/domain/books.ts` (assumptions [A1–A3](docs/ASSUMPTIONS.md))                                                                    | Tests against the exact lists in the brief's screenshots |
| **Get Books** shows every book, grouped and sorted                                     | `App.tsx` / `useBooks`                                                                                                                          | Unit, component and e2e tests                            |
| **Hardcover only** shows hardcovers, with headings "Hardcover Books owned by …"        | `?type=Hardcover`, `categoryHeading()` ([ADR 0005](docs/adr/0005-api-scope-follows-the-brief.md))                                               | Unit, component and e2e tests                            |
| Blue **#0079c8**                                                                       | `--color-brand` in `apps/web/src/styles/tokens.css`                                                                                             | e2e asserts `rgb(0, 121, 200)`                           |
| Mobile breakpoint **600px**                                                            | One `@media (width > 600px)` ([ADR 0011](docs/adr/0011-css-modules-with-design-tokens.md))                                                      | e2e checks the layout at 600px and 601px                 |
| Must be a React app                                                                    | React 19 + Vite 8                                                                                                                               | —                                                        |
| Document any assumptions                                                               | [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) (23 assumptions, each linked to the code and test that enforce it) and [15 ADRs](docs/adr/README.md) | —                                                        |
| Production quality and industry best practices                                         | See [Quality, security and accessibility](#quality-security-and-accessibility)                                                                  | CI on every push                                         |

**Something the brief doesn't mention: the upstream is unreliable.** Sampling the live API
showed that about 35% of responses are unusable: empty `200` bodies, `429`s, and partial
payloads with upper-case keys and only 2 of the 5 owners. The BFF validates every response
strictly, retries transient failures with backoff, and caches valid data with
stale-if-error, so users see the complete list and never a partial one
([ADR 0007](docs/adr/0007-upstream-resilience-policy.md), [ADR 0008](docs/adr/0008-in-memory-cache-with-stale-if-error.md)).

## Quick start

### With Docker (one command)

```bash
docker compose up --build
```

Then open **http://localhost:8080**. The API docs are at http://localhost:8080/docs.

### For development

You need **Node.js 26** ([ADR 0010](docs/adr/0010-target-node-26-lts.md)). `.nvmrc` pins it,
and `.npmrc` makes npm refuse other versions.

```bash
nvm install && nvm use     # Node 26, from .nvmrc
npm ci
npm run dev                # BFF on http://localhost:3000, web app on http://localhost:5173
```

Open **http://localhost:5173**. Vite proxies `/api` to the BFF. To override settings, copy
`apps/server/.env.example` to `apps/server/.env`.

### Scripts (from the repository root)

| Command                                                 | What it does                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`                                           | BFF (watch mode, pretty logs) and the web app (Vite, hot reload) together             |
| `npm run build`                                         | Production builds: `apps/server/dist/server.mjs` and `apps/web/dist/`                 |
| `npm start`                                             | Runs the built BFF                                                                    |
| `npm test`                                              | Unit, integration and component tests (Vitest) in every package                       |
| `npm run test:coverage`                                 | The same, with coverage thresholds enforced                                           |
| `npm run test:e2e`                                      | Playwright end-to-end tests against the production builds (run `npm run build` first) |
| `npm run e2e:live -w @bupa/e2e`                         | A smoke test against the real Bupa API                                                |
| `npm run lint` / `npm run format` / `npm run typecheck` | ESLint, Prettier and TypeScript, across the monorepo                                  |
| `npm run validate`                                      | Everything CI's quality job runs: format, lint, typecheck, coverage and build         |

To run a single test file, or a single test by name:

```bash
npm test -w @bupa/server -- test/domain/books.test.ts -t "Hardcover only"
npm test -w @bupa/web -- src/App.test.tsx
npx playwright test -c e2e/playwright.config.ts -g "keyboard"
```

The first time you run the e2e tests, install the browser: `npx playwright install --with-deps chromium`.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -->|"/api/v1/books (same origin)"| P["nginx :8080<br/>(Vite proxy in dev)"]
  P -->|static files| S[(SPA build)]
  P -->|"/api, /docs"| F["BFF :3000<br/>Fastify + zod"]
  F --> C["Cache<br/>60s TTL, 1h stale-if-error,<br/>request coalescing"]
  C --> U["Upstream client<br/>5s timeout, 3 retries with jitter,<br/>strict validation"]
  U --> A[(Bupa API<br/>/api/v1/bookowners)]
```

npm workspaces monorepo ([ADR 0003](docs/adr/0003-monorepo-with-shared-contract.md)):

```text
packages/shared/  API contract: zod schemas + types, used by both server and client
apps/server/      BFF: config → upstream client → cache → domain rules → HTTP routes
apps/web/         React SPA: components, CSS Modules + design tokens, TanStack Query
e2e/              Playwright tests, plus a stub upstream with switchable failure modes
docs/             plans, assumptions, ADRs and screenshots
```

**One contract, checked at both ends.** The zod schemas in `@bupa/shared` validate what the
BFF sends, generate its OpenAPI document, and validate what the client receives. If the two
sides drift apart, you get an error, not incorrect data.

Inside the BFF:

- `config.ts` validates the environment once at boot and fails fast, listing every problem.
- `upstream/` holds the HTTP client: a timeout per attempt, retries with exponential backoff
  and full jitter, and a strict zod parse of the untyped upstream payload.
- `services/` holds the read-through cache, a decorator that implements the same interface
  as the client.
- `domain/books.ts` holds the business rules as pure functions: the age category, unique
  titles, the hardcover filter and natural-order sorting.
- `routes/` and `plugins/` hold the HTTP layer: Problem Details errors, request IDs, security
  headers, rate limiting and health probes.

## API

### `GET /api/v1/books`

| Query  | Values                                                    | Default   |
| ------ | --------------------------------------------------------- | --------- |
| `type` | `Hardcover` (case-insensitive). Anything else is a `400`. | All books |

```json
{
  "categories": [
    {
      "key": "adults",
      "label": "Adults",
      "books": ["Great Expectations", "Gulliver's Travels", "…"]
    },
    { "key": "children", "label": "Children", "books": ["Great Expectations", "Hamlet", "…"] }
  ],
  "filter": { "type": null }
}
```

- Both categories are always present, in the order Adults then Children, as unique titles
  sorted alphabetically.
- Owner names and ages are never returned (data minimisation).
- Successful responses carry `Cache-Control: public, max-age=30` and an `ETag`, so a repeat
  request with `If-None-Match` gets a `304`.

**Errors** are always [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) Problem Details
(`application/problem+json`), and include the `requestId`, which is also in every log line:

| Status        | `type`                           | When                                                                                                |
| ------------- | -------------------------------- | --------------------------------------------------------------------------------------------------- |
| 400           | `/problems/validation-error`     | Unsupported `type` filter                                                                           |
| 404, 429, 500 | `about:blank`                    | Unknown route, rate limit (with `Retry-After`), unexpected error (no internal details are returned) |
| 502           | `/problems/upstream-unavailable` | The upstream failed, or returned unusable data on every attempt, and no cached data could be served |
| 504           | `/problems/upstream-timeout`     | The upstream didn't respond in time                                                                 |

**Other endpoints:**

- `GET /health/live`: liveness, with no dependencies.
- `GET /health/ready`: ready once book data is cached. Before that, it tries a fetch.
- `GET /docs`: Swagger UI for the OpenAPI 3.1 document generated from the contract.

See [ADR 0009](docs/adr/0009-http-api-conventions.md) for the HTTP conventions.

## Configuration

The BFF reads environment variables, validated at boot. Empty values use the default. Every
variable is documented in [`apps/server/.env.example`](apps/server/.env.example).

| Variable                                   | Default                                 | Purpose                                                                               |
| ------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------- |
| `PORT` / `HOST`                            | `3000` / `0.0.0.0`                      | Listen address                                                                        |
| `LOG_LEVEL`                                | `info`                                  | pino level. Logs are JSON, or pretty in `NODE_ENV=development`                        |
| `UPSTREAM_BASE_URL`                        | `https://digitalcodingtest.bupa.com.au` | The Bupa API                                                                          |
| `UPSTREAM_TIMEOUT_MS` / `UPSTREAM_RETRIES` | `5000` / `3`                            | Per-attempt timeout, and retries for transient failures                               |
| `CACHE_TTL_MS` / `CACHE_MAX_STALE_MS`      | `60000` / `3600000`                     | How long data stays fresh, and how long stale data is served while the upstream fails |
| `CORS_ORIGIN`                              | (empty: CORS off)                       | Comma-separated allowed origins. Not needed with the same-origin proxy                |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS`  | `100` / `60000`                         | Requests per client IP per window                                                     |
| `TRUST_PROXY`                              | `false`                                 | Set to `true` behind a reverse proxy (Docker sets it)                                 |
| `ENABLE_DOCS`                              | `true`                                  | Serve Swagger UI at `/docs`                                                           |

With Docker, override them from your shell or a `.env` file next to `docker-compose.yml`, for
example `LOG_LEVEL=debug docker compose up`.

## Testing

| Layer                        | Tool                             | What it covers                                                                                                                                                                                                          | Count |
| ---------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Contract                     | Vitest                           | Schemas: the filter's case handling, valid and invalid responses                                                                                                                                                        | 18    |
| Server unit and integration  | Vitest + `fastify.inject`        | Config, domain rules (against the brief's exact lists), the upstream client against **captured live failure responses**, the cache (fake clock), every HTTP status and header                                           | 166   |
| Web components and behaviour | Vitest + Testing Library + MSW 3 | Every UI state: idle, loading, results, empty, errors with retry, a failed refresh, and the retry policy                                                                                                                | 54    |
| Web accessibility            | axe-core + user-event            | No axe violations in any state, landmarks, live regions, keyboard use, focus management                                                                                                                                 | 13    |
| End-to-end                   | Playwright (desktop and Pixel 7) | The production builds in a real browser: the flows, the layout at the breakpoint, WCAG 2.2 AA **including colour contrast**, zero violations of the **production CSP**, upstream failures injected through the real BFF | 28    |
| Live smoke                   | Playwright, `@live`              | The real Bupa API, run weekly in CI                                                                                                                                                                                     | 2     |

- **Coverage:** shared, server and web are at **100%** of statements, branches, functions and
  lines. The thresholds (90/85/90/90, and 100% for the contract) are enforced, so builds
  below them fail.
- **Deterministic end-to-end tests** ([ADR 0013](docs/adr/0013-end-to-end-tests-against-a-stub-upstream.md)).
  A stub replaces the upstream. Each test chooses its failure mode (`500`, empty body,
  partial payload, or flaky) through the `x-request-id` the BFF forwards, so the error paths
  exercise the real retry and validation code.
- **The tests were checked to catch real faults.** For example, moving the breakpoint to 640px
  fails the 600px test, and removing the focus fix fails both focus tests.

## Quality, security and accessibility

- **Lighthouse**, on the production build (Docker): **100 in all four categories**
  (Performance, Accessibility, Best Practices and SEO), on both mobile and desktop. The
  API client and zod load on first use, which keeps the initial bundle to 81 kB gzipped.
- **Strict TypeScript** everywhere (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`).
  ESLint 10 with typescript-eslint, `@eslint-react`, `jsx-a11y-x` and the Playwright rules,
  plus Prettier, run by a pre-commit hook ([ADR 0004](docs/adr/0004-eslint-10-with-maintained-react-plugins.md)).
- **CI** ([ADR 0015](docs/adr/0015-ci-pipeline-and-supply-chain-policy.md)):
  - every push runs quality checks (including `npm audit`), the e2e tests and a Docker build
    with a smoke test
  - a live-API smoke test runs weekly
  - actions are pinned to commit SHAs, with read-only permissions
  - Dependabot updates npm, Actions and both Dockerfiles
- **Supply chain:**
  - npm 11's install-script blocking is on, and the only script (esbuild's) is denied
  - Docker builds use `npm ci --ignore-scripts`
  - `engine-strict` enforces the Node version
- **BFF hardening:**
  - helmet security headers
  - CORS off by default
  - per-IP rate limiting, including unknown routes
  - request IDs validated before they're logged
  - no internal error details in responses
  - graceful shutdown on `SIGTERM`, so in-flight requests finish
- **Containers** ([ADR 0014](docs/adr/0014-hardened-containers-behind-nginx.md)):
  - both run as non-root, with read-only filesystems, all capabilities dropped and
    `no-new-privileges`
  - the BFF isn't exposed outside the Docker network
  - nginx overwrites `X-Forwarded-For`, so clients can't spoof their IP for rate limiting
  - a strict CSP with no `unsafe-inline`
- **Accessibility:**
  - semantic landmarks and headings
  - lists that keep their semantics in Safari
  - "Hardcover only" is a real `<button>`
  - visible focus rings, and contrast at WCAG AA (white on #0079c8 is 4.6:1)
  - polite screen-reader summaries and assertive error alerts
  - after **Try again**, focus moves to the results instead of being lost

## Documentation

- [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md): every interpretation of the brief, with where
  it's enforced.
- [docs/adr/](docs/adr/README.md): 15 Architecture Decision Records, each written in the
  commit that made the decision.
- [docs/PLAN.md](docs/PLAN.md) and [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md):
  the original plan, and the step-by-step build it was carried out in, including what
  changed along the way.
- **Commit history:** one commit per step, following
  [the commit convention](docs/IMPLEMENTATION_PLAN.md#commit-message-convention). Fixes found
  in later steps have their own `fix(…)` commits.

## What I'd do next

- **Observability:** OpenTelemetry traces across browser, BFF and upstream (the request ID
  is already propagated), RED metrics, and alerts on 5xx rate and upstream retry rate.
- **Scale-out:** a shared cache (Redis) and rate-limit store for multiple replicas, and a
  circuit breaker so a long upstream outage isn't retried on every request after the cache
  expires.
- **Delivery:** a CDN for the static assets, TLS and HSTS at the edge, signed images with an
  SBOM, and a vulnerability scan in CI.
- **Testing:** Firefox and WebKit e2e projects, visual regression snapshots, and a consumer
  contract test against the upstream.
- **Product:** internationalisation (copy is currently inline), a monitoring hook for
  client-side errors (`onCaughtError`), and feature flags.
