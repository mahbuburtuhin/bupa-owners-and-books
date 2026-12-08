# Implementation Plan — Step by Step

This file breaks [PLAN.md](./PLAN.md) into **16 small steps**. Each step produces one commit. Every step lists:

- **Goal**: what the step delivers
- **Files**: what to create or change
- **Details**: the decisions and snippets that matter, i.e. the parts that are easy to get wrong
- **Verify**: what must pass before you commit
- **Commit**: a ready-to-use [Conventional Commits](https://www.conventionalcommits.org/) subject that follows the [commit message convention](#commit-message-convention)

**Definition of done for every step:** `npm run lint`, `npm run typecheck` and `npm test` pass (once they exist), and the commit contains only that step's changes. If the step makes a significant decision, its **ADR is written in the same commit** ([docs/adr](./adr/README.md), see ADR 0001), and a row is added to the ADR index. Likewise, any **assumption** about an ambiguous requirement is added to [docs/ASSUMPTIONS.md](./ASSUMPTIONS.md) in the same commit, along with where it's enforced.

---

## Commit message convention

Every commit uses the same structure:

```text
<type>(<scope>): <summary>

- <what changed, and why>
- <one bullet per change; wrap at 72 columns and indent
  continuation lines by two spaces>
- docs: <related plan or ADR updates, always as the last bullets>

Co-Authored-By: <name> <email>
```

| Part      | Rule                                                                                                                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`    | `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `ci` or `chore`                                                                                                                                                         |
| `scope`   | **Always present.** One of `repo` (root tooling and config), `shared`, `server`, `web`, `e2e`, `docker`, `github`, `adr`, `plan`, `readme` `deps` or `deps-dev` (dependency updates from Dependabot, which also capitalises "Bump") |
| `summary` | Imperative mood ("add", not "added"), starts lower case, no trailing period. The whole subject line is **72 characters or fewer**                                                                                                   |
| body      | Always a bullet list (`- `), never a paragraph. Explain what and why, not how. Wrap at 72 columns                                                                                                                                   |
| footer    | A `Co-Authored-By:` trailer when the commit was AI-assisted                                                                                                                                                                         |

Check the subject length before committing: `git log -1 --format=%s | awk '{print length}'`.

---

## Step 0 — Prerequisites and pinned versions (no commit)

Tools: **Node 26** (the Active LTS, see [ADR 0010](./adr/0010-target-node-26-lts.md)) with npm 11, installed with nvm (`nvm install && nvm use` reads `.nvmrc`), plus git and Docker with Compose.

Versions I checked against the npm registry on 2026-12-08, with the compatibility notes that matter:

| Package                                    | Version                              | Note                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| typescript                                 | **~5.9.3**                           | Don't use TS 7. `typescript-eslint` peer-requires `<6.1`.                                                                                                                                                                                                                                                                       |
| eslint                                     | **^10**                              | ESLint 9 is no longer supported (npm prints a deprecation warning). `eslint-plugin-react` and `eslint-plugin-jsx-a11y` don't support 10, so use **`@eslint-react/eslint-plugin`** (which includes the hooks rules, so `eslint-plugin-react-hooks` isn't needed) and **`eslint-plugin-jsx-a11y-x`** (the eslint-community fork). |
| fastify                                    | ^5.12                                |                                                                                                                                                                                                                                                                                                                                 |
| zod                                        | ^4.6                                 |                                                                                                                                                                                                                                                                                                                                 |
| fastify-type-provider-zod                  | ^7                                   | Peers: `zod >=4.1.5`, `@fastify/swagger >=9.5.1`, `fastify ^5.5`                                                                                                                                                                                                                                                                |
| @fastify/swagger                           | ^9.9                                 |                                                                                                                                                                                                                                                                                                                                 |
| @fastify/swagger-ui                        | **^6.1.5**                           | Older versions pull a vulnerable `@fastify/static` (GHSA-8pvw-jcv7-9cmj). 6.1.5 resolves to `@fastify/static` 10.1.12, which is patched.                                                                                                                                                                                        |
| @fastify/cors / etag / helmet / rate-limit | ^11.4 / ^6.2 / ^13.2 / **^11.3**     | rate-limit is on major 11                                                                                                                                                                                                                                                                                                       |
| react / react-dom                          | ^19.3                                |                                                                                                                                                                                                                                                                                                                                 |
| vite                                       | ^8.4                                 |                                                                                                                                                                                                                                                                                                                                 |
| @vitejs/plugin-react                       | ^6.3                                 |                                                                                                                                                                                                                                                                                                                                 |
| vitest + @vitest/coverage-v8               | ^5.1 (keep both on the same version) |                                                                                                                                                                                                                                                                                                                                 |
| @tanstack/react-query                      | ^5.108                               |                                                                                                                                                                                                                                                                                                                                 |
| msw                                        | ^3                                   |                                                                                                                                                                                                                                                                                                                                 |
| @playwright/test                           | ^1.65                                |                                                                                                                                                                                                                                                                                                                                 |
| tsx / tsdown                               | ^4.23 / ^0.23                        | **tsdown, not tsup.** tsup's README now says it is "not actively maintained". tsdown needs Node `>=22.18` (see ADR 0010).                                                                                                                                                                                                       |

**Environment check (2026-12-08):**

| Tool             | Status                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Node             | v22.12.0 at first. **Superseded by ADR 0010:** Node 26.14.0 is now installed with nvm, and `nvm use` activates it in this repo. |
| npm              | 10.9.0                                                                                                                          |
| git              | 2.53.0                                                                                                                          |
| Docker / Compose | 29.9.3 / v5.7.0, daemon running                                                                                                 |
| gh CLI           | 2.102.0 (for creating the GitHub repo)                                                                                          |
| nvm              | v0.41.0, installed per user (`~/.nvm`, sourced from `~/.zshrc`). Its default is `system`, so other projects keep Node 22.       |
| git identity     | **not set**. Run this before the first commit: `git config --global user.name "…"` and `git config --global user.email "…"`     |

Upstream facts: `GET https://digitalcodingtest.bupa.com.au/api/v1/bookowners` returns `[{ name, age, books: [{ name, type }] }]`. There's no CORS and no response schema. **It's deliberately unreliable** (30 samples): about 65% valid JSON, about 20% a `200` with an empty body, about 10% a `429` with no `Retry-After`, and about 7% a `200` with a partial, malformed payload (2 of 5 owners, upper-case keys). Step 5 handles this. The types seen are `Hardcover`, `Paperback` and `Ebook`. Only **Hardcover** is a filter, because that's all the brief needs. Other types are still read and shown under Get Books.

---

## Step 1 — Repository scaffold and tooling

**Goal:** an empty monorepo that lints, formats and enforces quality on commit.

**Files:**

- `package.json` with npm workspaces: `packages/*`, `apps/*`, `e2e`
- `tsconfig.base.json`
- `eslint.config.js`
- `.prettierrc.json`, `.prettierignore`
- `.editorconfig`, `.gitignore`, `.nvmrc` (containing `26`, see ADR 0010. It was `22.12.0` until then)
- `.husky/pre-commit`
- `.vscode/extensions.json`

**Details:**

- Root `package.json` settings: `"private": true`, `"type": "module"` and `"engines": { "node": ">=26.0.0", "npm": ">=11" }` (from ADR 0010, with `engine-strict=true` in `.npmrc`). The scripts:
  ```json
  "dev": "concurrently -k -n server,web \"npm:dev -w @bupa/server\" \"npm:dev -w @bupa/web\"",
  "build": "npm run build -w @bupa/server -w @bupa/web",
  "lint": "eslint .",
  "format": "prettier . --write",
  "format:check": "prettier . --check",
  "typecheck": "npm run typecheck --workspaces --if-present",
  "test": "npm run test --workspaces --if-present",
  "test:coverage": "npm run test:coverage --workspaces --if-present",
  "test:e2e": "npm run e2e -w @bupa/e2e",
  "validate": "npm run format:check && npm run lint && npm run typecheck && npm run test:coverage && npm run build",
  "prepare": "husky || true"
  ```
  Name the e2e workspace's script **`e2e`**, not `test`, so that the root `npm test` doesn't start Playwright.
- `tsconfig.base.json` settings: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax`, `isolatedModules`, `moduleResolution: "Bundler"`, `target: "ES2023"`, `noEmit: true` and `skipLibCheck`.
- ESLint flat config uses `defineConfig` and `globalIgnores` from `eslint/config` (`tseslint.config()` is deprecated). The order is `@eslint/js` recommended, then `typescript-eslint` recommended, then `@eslint-react` `recommended-typescript` and `jsx-a11y-x` `recommended`, each **scoped with `files: ['apps/web/**/*.{ts,tsx}']`**, then browser globals for the web app, and `eslint-config-prettier` last. Don't add `eslint-plugin-react-hooks` as well: it duplicates `@eslint-react/rules-of-hooks`, so every hooks error would be reported twice. Useful rules: `consistent-type-imports`, `eqeqeq`, and `no-console` (off in config, script and e2e files).
- lint-staged runs `eslint --fix` and `prettier --write` on staged files.
- Install the dev dependencies at the root with `npm i -D ...`. Don't use `-w .`, because it fails with "No workspaces found".
  ```
  eslint@^10 @eslint/js@^10 typescript-eslint @eslint-react/eslint-plugin
  eslint-plugin-jsx-a11y-x eslint-config-prettier globals prettier husky lint-staged
  concurrently typescript@~5.9.3
  ```

**Verify:** `npm run lint` and `npm run format:check` pass. A throwaway `.tsx` file with a conditional hook, an `<img>` without `alt` and a clickable `<div>` produces each error **once**. A commit triggers the husky hook. `npm run typecheck` and `npm test` print "No workspaces found" until Step 2 adds the first package, which is expected.

**Commit:** `chore(repo): scaffold npm workspaces monorepo and tooling`

---

## Step 2 — Shared API contract (`packages/shared`)

**Goal:** a single source of truth for the BFF response, used by both the server (validation and OpenAPI) and the client (parsing the response at runtime).

**Files:** `packages/shared/{package.json,tsconfig.json,vitest.config.ts,src/index.ts,test/contract.test.ts}`

**Details:**

- `package.json` points `"exports": { ".": "./src/index.ts" }` at TypeScript source, so nothing needs building. Vite and Vitest consume the source directly, and the server bundles it with tsdown (Step 8).
- Exports:
  - `FILTER_BOOK_TYPES = ['Hardcover'] as const`. These are the only types the API can filter by, because the brief only needs "Hardcover only". Supporting another filter means adding a value here. Book types are deliberately **not** hardcoded anywhere else, so an upstream type we've never seen (say "Audiobook") still appears under Get Books.
  - `ADULT_MIN_AGE = 18`
  - `CATEGORY_KEYS = ['adults','children'] as const`
  - `CATEGORY_LABELS` (`adults` → `Adults`, `children` → `Children`)
  - `BookTypeFilterSchema = z.string().transform(canonicaliseFilterType).pipe(z.enum(FILTER_BOOK_TYPES))`. `canonicaliseFilterType` is a private helper that maps `' hardcover '` to `Hardcover`. Any other value then fails the enum check, so the route returns a 400. Using a pipe rather than a custom `transform` with `addIssue` means the **input** JSON Schema is a plain `{ type: 'string' }` (good for OpenAPI query docs), the output is the enum, and the error messages are zod's standard ones.
  - `BookCategorySchema = { key, label, books: string[] }`. `books` holds **unique titles only**, sorted, because the UI only shows titles and book types are used only for server-side filtering. It has `.meta({ id: 'BookCategory' })`, so it appears as a named OpenAPI component.
  - `BooksResponseSchema = { categories: BookCategory[], filter: { type: FilterBookType | null } }`, with `.meta({ id: 'BooksResponse' })` so it becomes a named OpenAPI component
  - `ProblemDetailsSchema` (RFC 9457, which replaced RFC 7807): `{ type, title, status (100 to 599), detail?, instance?, requestId? }`
- Each schema also exports its type via `z.infer`.
- Add `zod` explicitly with `npm i zod@^4.6.7 -w @bupa/shared`. `@eslint-react` already pulls zod in transitively, so a plain `npm i zod -w ...` can report success without writing the dependency into `package.json`. Check that the file lists it afterwards.
- Zod's registry overwrites a duplicate `meta.id` instead of throwing, so the `.meta({ id })` calls are safe when Vite hot-reloads the module.
- Contract tests (Vitest, with a 100% coverage threshold) cover:
  - `BookTypeFilterSchema` accepting `Hardcover` in any case or padding, rejecting `Paperback`, `Ebook`, `''` and `hard cover`, and producing `{type:'string'}` for its input JSON Schema
  - valid and invalid responses: an unknown category, an empty title, a non-string title, and an unsupported filter
  - problem details `status` bounds
  - the category order and labels

**Verify:** `npm run typecheck -w @bupa/shared` and `npm run test:coverage -w @bupa/shared` pass. From the root, `npm run typecheck` and `npm test` now find the workspace.

**Commit:** `feat(shared): add zod API contract for books and problem details`

---

## Step 3 — Server package and configuration

**Goal:** the `apps/server` workspace, with typed configuration that fails fast at boot.

**Files:**

- `apps/server/{package.json,tsconfig.json,vitest.config.ts,.env.example}`
- `src/config.ts`
- `test/config.test.ts`

**Details:**

- Dependencies: **add each one in the step that first uses it**, so every commit contains only what that step needs.
  - Step 3: runtime `zod`; dev `@bupa/shared`, `vitest`, `@vitest/coverage-v8`, `@types/node@^22`
  - Step 5: nothing new. The upstream client depends on a small `Logger` interface that pino satisfies, not on Fastify.
  - Step 7: `fastify`, `@fastify/{cors,etag,helmet,rate-limit,swagger,swagger-ui}` and `fastify-type-provider-zod`
  - Step 8: dev `tsx`, `tsdown` and `pino-pretty`

  Put `@bupa/shared` in **devDependencies**. It gets bundled into the build, so the runtime image doesn't need it.

  **npm pitfall:** when a package already exists in the tree (zod is pulled in by `@eslint-react`), a later `npm i -D … -w <ws>` can remove it from that workspace's `package.json`. After each install, check the `dependencies` block, and re-run `npm i zod@^4.6.7 -w <ws>` if it's missing.

- Scripts: `typecheck`, `test`, `test:watch`, `test:coverage` now. Step 8 adds `dev` (`tsx watch --env-file-if-exists=.env src/server.ts`), `build` (`tsdown`) and `start` (`node --enable-source-maps --env-file-if-exists=.env dist/server.mjs`), because `src/server.ts` doesn't exist until then.
- `loadConfig(env = process.env)`:
  - treats empty strings as unset
  - parses with zod and returns a **frozen** `Config`
  - on failure, throws a `ConfigError` whose `issues` lists **every** invalid variable, by name only. It never includes the value, because that could be a secret.
  - Unrelated variables such as `PATH` are ignored.
- URLs must be **http(s)**. `CORS_ORIGIN` entries are normalised to their origin, so `http://localhost:5173/` becomes `http://localhost:5173`. That matters because CORS compares origins exactly.

| Variable                                  | Default                                 | Rule                                              |
| ----------------------------------------- | --------------------------------------- | ------------------------------------------------- |
| `NODE_ENV`                                | `development`                           | `development`, `test` or `production`             |
| `HOST` / `PORT`                           | `0.0.0.0` / `3000`                      | port between 1 and 65535                          |
| `LOG_LEVEL`                               | `info`                                  | one of the pino levels                            |
| `UPSTREAM_BASE_URL`                       | `https://digitalcodingtest.bupa.com.au` | URL                                               |
| `UPSTREAM_TIMEOUT_MS`                     | `5000`                                  | > 0                                               |
| `UPSTREAM_RETRIES`                        | `3`                                     | 0 to 5 (raised from 2 in Step 5, see ADR 0007)    |
| `CACHE_TTL_MS`                            | `60000`                                 | ≥ 0                                               |
| `CACHE_MAX_STALE_MS`                      | `3600000`                               | ≥ 0 (the stale-if-error window)                   |
| `CORS_ORIGIN`                             | empty                                   | comma-separated list of URLs; empty disables CORS |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | `100` / `60000`                         | > 0                                               |
| `TRUST_PROXY`                             | `false`                                 | boolean string                                    |
| `ENABLE_DOCS`                             | `true`                                  | boolean string                                    |

- Vitest coverage thresholds: lines, functions and statements at 90%, branches at 85%. Exclude `src/server.ts`.

**Verify:** the tests (24, at 100% coverage) cover:

- the defaults, and empty strings falling back to defaults
- number coercion, CORS list parsing and normalisation, and every spelling of the boolean flags
- unrelated variables being ignored, and the config being frozen
- an invalid URL and port producing a `ConfigError` that names both variables, and the invalid value not being echoed
- a rejection case for every rule: `NODE_ENV=staging`, `PORT=0`, `abc` and `3000.5`, an `ftp://` URL, `UPSTREAM_RETRIES=6`, a negative TTL, a bad CORS entry, and `TRUST_PROXY=yes`

**ADR:** `docs/adr/0006-fastify-and-zod-for-the-bff.md`. Covers Fastify versus Express and NestJS, zod as the single schema library for config, validation and OpenAPI, and why config fails fast at boot.

**Commit:** `feat(server): add validated environment configuration`

---

## Step 4 — Domain logic, test-first

**Goal:** the core business rule as pure, fully tested functions. Write the tests first.

**Files:**

- `apps/server/src/domain/books.ts`
- `apps/server/test/domain/books.test.ts`
- `apps/server/test/fixtures/bookOwners.ts`: `bookOwnersPayload` (an exact copy of a valid live upstream response, names included), plus `expectedAllBooks` and `expectedHardcoverBooks`, which Step 7 reuses
- `docs/ASSUMPTIONS.md`: started here with A1 to A7, the business-rule assumptions

**Details:**

```ts
export interface OwnedBook { readonly name: string; readonly type: string }
export interface BookOwner { readonly age: number; readonly books: readonly OwnedBook[] }
// No owner name: nothing needs it, and it must never leave the BFF (ADR 0005)

categoriseOwner(age: number): CategoryKey
// age >= 18 -> 'adults', otherwise 'children'; throws RangeError for a negative or non-integer age

compareTitles(a, b): number
// Intl.Collator('en', { sensitivity: 'base', numeric: true }), with a code-point tie-break

groupBooksByOwnerCategory(owners, { type?: FilterBookType | null }): BookCategory[]
```

- Filter by type case-insensitively, ignoring surrounding whitespace. A title is included if **any** copy in that category matches.
- De-duplicate on the title after `trim().toLocaleLowerCase('en')`, keeping the first spelling seen. Use a `Map<key, title>` per category. The output is plain title strings.
- Sort with `compareTitles`. Leading articles count, so "The Hobbit" sorts under **T**, which matches the screenshot.
- Always return both categories in the order `adults`, `children`, even when one is empty.
- Use a `Record<CategoryKey, Map<...>>` for the buckets rather than a `Map`, which avoids needing non-null assertions.

**Required test cases:**

- Ages: 17 is a child, 18 is an adult, 0 is a child, and -1 or 17.5 throws.
- Golden fixture, all books. Adults: `Great Expectations, Gulliver's Travels, Hamlet, Jane Eyre, React: The Ultimate Guide, Wuthering Heights`. Children: `Great Expectations, Hamlet, Little Red Riding Hood, The Hobbit`.
- Golden fixture, hardcover only. Adults: `Great Expectations, Gulliver's Travels, Hamlet, React: The Ultimate Guide`. Children: `Great Expectations, Little Red Riding Hood`.
- Duplicate titles across owners and casings merge into one entry. For example, Jane's Hardcover "Hamlet" and another adult's Paperback "hamlet" produce a single "Hamlet".
- Case-insensitive sorting (`apple`, `Banana`, `cherry`) and natural number order (`Book 2` before `Book 10`).
- Empty input returns two empty categories, and an owner with no books contributes nothing.
- The type filter matches regardless of the casing of the stored type.

**Verify:** write the tests **first** and watch them fail (module not found), then implement. `npm run test:coverage -w @bupa/server` then passes with 100% coverage. Also run `npm run typecheck`, because Vitest doesn't type-check, so a wrong test helper call can pass at runtime and only fail `tsc`.

**Commit:** `feat(server): group, de-duplicate and sort books by owner age category`

---

## Step 5 — Upstream client: strict validation, timeout and retry

**Goal:** a client for the Bupa API that survives its observed failure modes, and never serves partial data.

**Files:**

- `src/errors.ts`, `src/lib/logger.ts`, `src/lib/retry.ts`
- `src/upstream/parseBookOwners.ts`, `src/upstream/bookOwnersClient.ts`
- `test/lib/retry.test.ts`, `test/upstream/parseBookOwners.test.ts`, `test/upstream/bookOwnersClient.test.ts`
- `test/fixtures/upstreamResponses.ts`: verbatim captured failures (empty body, the 429 body, both partial payloads)
- `src/config.ts`, `test/config.test.ts`, `.env.example`: `UPSTREAM_RETRIES` default changes from 2 to 3
- `docs/adr/0007-upstream-resilience-policy.md`, and assumptions A8 to A12 in `docs/ASSUMPTIONS.md`

**Details:**

- `errors.ts` defines an abstract `AppError` with `statusCode`, `problemType` and `title`, which the error handler (Step 7) uses. Two subclasses:
  - `UpstreamError`: status 502, type `upstream-unavailable`, with a `retryable` flag and `details` (log-only diagnostics).
  - `UpstreamTimeoutError`: status 504, type `upstream-timeout`.
- `lib/logger.ts` defines a `Logger` interface (`debug`, `info`, `warn`, `error`, each taking `(context, message)`). Pino, and therefore Fastify's `request.log`, satisfies it structurally, so the client doesn't depend on Fastify, and tests pass `vi.fn<Logger['info']>()` spies.
- `withRetry(operation, { retries, baseDelayMs=200, maxDelayMs=2000, shouldRetry, onRetry, sleep, random })` uses exponential backoff with full jitter. Inject `sleep` and `random` so tests run instantly and deterministically.
- `parseBookOwners(payload)` is **strict**:
  - It parses with `z.array(owner)`, where an owner is `{ age: int >= 0, books: array | null }` and a book is `{ name: trimmed non-empty, type: trimmed non-empty }`.
  - **Any** invalid record throws a retryable `UpstreamError`, with up to 5 `path: message` details and never any values.
  - `books: null` becomes `[]`, but a **missing** `books` key is invalid. Unknown extra fields are ignored. The owner's name is dropped.
- `BookOwnersClient({ baseUrl, timeoutMs, retries, fetchFn?, sleep?, random? })` implements `BookOwnersSource { fetchOwners({ log, requestId }) }`. Each attempt:
  - creates its own `AbortSignal.timeout(timeoutMs)`, which covers the headers **and** the body
  - sends `accept: application/json` and forwards `x-request-id`
  - reads the body with `response.text()`, so an empty body is reported separately from invalid JSON
  - logs `{ upstream, status, bodyLength, durationMs, attempt }` at `info`, and each retry at `warn`
  - in its `catch`, treats `signal.aborted` as a timeout

| Situation                                                  | Result                       | Retried?                                    |
| ---------------------------------------------------------- | ---------------------------- | ------------------------------------------- |
| Network error                                              | `UpstreamError` (502)        | yes                                         |
| HTTP 408, 429, 500, 502, 503 or 504                        | `UpstreamError` (502)        | yes                                         |
| Any other non-2xx status                                   | `UpstreamError` (502)        | no                                          |
| 2xx with an empty body, invalid JSON or any invalid record | `UpstreamError` (502)        | yes                                         |
| No headers or body within `timeoutMs`                      | `UpstreamTimeoutError` (504) | no, so the worst-case latency stays bounded |

**Verify:**

- `npm run test:coverage -w @bupa/server` passes (103 tests, 100%). The tests cover:
  - every row of the table
  - each **captured** failure fixture, followed by a successful retry
  - giving up after `retries`
  - a body that stalls after the headers arrive
  - backoff delays with injected `random`
  - the request ID header
  - that log details contain no values or owner names
- `npm run typecheck`
- **Live smoke run:** a throwaway test (deleted afterwards) that calls the real upstream 10 times at 1 request per second. Every fetch should return 5 owners. Expect some runs to log retries, for example an empty body followed by a partial payload and then success.

**ADR:** `docs/adr/0007-upstream-resilience-policy.md`. Covers the observed failure modes, strict validation versus skipping records versus normalising key case, which outcomes are retried, exponential backoff with full jitter, why timeouts are **not** retried, and why the default is 3 retries (about 1.5% of fetches fail).

**Commit:** `feat(server): add upstream client with timeout, retry and validation`

---

## Step 6 — Caching layer

**Goal:** reduce upstream load and hide upstream failures from users.

**Files:**

- `src/services/cachedBookOwnersSource.ts`, `test/services/cachedBookOwnersSource.test.ts`
- `src/upstream/bookOwnersClient.ts`: `BookOwnersSource.fetchOwners` now returns `readonly BookOwner[]`, because cached data is shared between requests
- `docs/adr/0008-in-memory-cache-with-stale-if-error.md`, and assumption A13 in `docs/ASSUMPTIONS.md`

**Details:**

- `new CachedBookOwnersSource(source, { ttlMs, maxStaleMs, now? })` is a **decorator** that implements the same `BookOwnersSource` interface as the upstream client. The route (Step 7) depends only on that interface, and tests can pass a plain fake.
- `fetchOwners(ctx)`:
  - If `now < expiresAt`, it returns the cached owners.
  - Otherwise, concurrent callers share **one in-flight refresh** (`this.inFlight ??= this.refresh(ctx).finally(clear)`). The refresh runs with the first caller's context.
- `refresh` failure handling: if an entry exists and `now - expiresAt <= maxStaleMs`, it logs `warn { err, staleForMs }` and returns the stale owners (stale-if-error). Otherwise it rethrows. A failed refresh never replaces the entry, and the next success starts a new TTL.
- A `hasData` getter is true once any fetch has succeeded, for the readiness check.
- The class comment documents that the cache is per process, and that Redis is the option if the service is scaled out.

**Verify:** 15 tests use an injected clock and deferred promises to cover:

- a hit within the TTL (one upstream call)
- a refetch at exactly the TTL
- `ttlMs: 0` always refetches
- the default system clock (using fake timers)
- 5 concurrent calls making 1 upstream call
- a concurrent failure rejecting every caller, followed by a fresh attempt
- coalesced refresh of an expired entry
- stale data served within the window, including **exactly at** its end, and an error just after it
- `maxStaleMs: 0` disabling stale data
- recovery after an outage
- no cache yet, so the error propagates
- `hasData` before, after and while stale

All server checks should pass at 100% coverage.

**ADR:** `docs/adr/0008-in-memory-cache-with-stale-if-error.md`. Covers no cache versus an HTTP cache versus Redis versus in-process caching, the TTL and stale windows, request coalescing, caching only validated data, the per-process limitation, and the circuit-breaker or stale-while-revalidate follow-ups.

**Commit:** `feat(server): add read-through cache with stale-if-error`

---

## Step 7 — Fastify app: routes, errors, security and docs

**Goal:** the HTTP layer, built through a testable factory function.

**Files:**

- `src/app.ts`, `src/plugins/errorHandler.ts`, `src/routes/books.ts`, `src/routes/health.ts`
- `test/app.test.ts`, `test/plugins/errorHandler.test.ts`
- `docs/adr/0009-http-api-conventions.md`

**Dependencies:** `fastify`, `@fastify/{cors,etag,helmet,rate-limit,swagger,swagger-ui}` and `fastify-type-provider-zod`. No `pino-pretty` yet: the pretty development logs are configured in Step 8.

**Details:**

- `buildApp({ config, booksSource, logger? })`. `booksSource` is any `BookOwnersSource` with `hasData` (in production, a `CachedBookOwnersSource`). `logger` defaults to `{ level: config.LOG_LEVEL }`, and tests pass `false` or a capturing stream.
- Fastify options:
  - `requestIdHeader: false`, with `genReqId` reusing an incoming `x-request-id` only if it matches `^[\w.:-]{1,128}$` (log safety), otherwise `randomUUID()`
  - `trustProxy` from config
  - **`frameworkErrors: handleFrameworkError`**. Errors raised before routing, such as a malformed URL, otherwise bypass `setErrorHandler` and leak `FST_ERR_*` codes as plain JSON.
- An `onRequest` hook echoes `x-request-id`. `sendProblem` sets it as well, because framework errors happen before the hook runs.
- Register in this order:
  1. zod `validatorCompiler` and `serializerCompiler`
  2. `@fastify/helmet`
  3. `@fastify/cors`, only when `CORS_ORIGIN` is non-empty (exact origins, `GET`/`HEAD`, exposing `x-request-id`)
  4. `@fastify/rate-limit`
  5. `@fastify/etag`
  6. `@fastify/swagger` (OpenAPI 3.1, `transform: jsonSchemaTransform`, `transformObject: jsonSchemaTransformObject`) and `@fastify/swagger-ui` at `/docs` with `staticCSP: true`, only when `ENABLE_DOCS` is on
  7. `registerErrorHandling(app)`, which must come after rate-limit, because the not-found handler uses `app.rateLimit()`
  8. the routes
- **`GET /api/v1/books?type=Hardcover`**
  - The query schema is `{ type: BookTypeFilterSchema.optional() }`. The responses are `200: BooksResponseSchema`, plus `problemResponse(...)` entries for 400, 429, 500, 502 and 504, declared as `application/problem+json` in OpenAPI.
  - The handler calls `booksSource.fetchOwners({ log: request.log, requestId: request.id })`, then `groupBooksByOwnerCategory`, and returns `{ categories, filter: { type } }` with `Cache-Control: public, max-age=30`. The etag plugin handles `If-None-Match` and returns 304.
- **Health routes** (`config: { rateLimit: false }`, `Cache-Control: no-store`):
  - `GET /health/live` always returns `200 { status: 'ok' }`.
  - `GET /health/ready` returns `200 { status: 'ready' }` if `hasData` is true or a fetch succeeds (which warms the cache), and `503 { status: 'unavailable' }` otherwise.
- **Error handler.** Every response is `application/problem+json` with `Cache-Control: no-store`, and includes `instance` (the request URL) and `requestId`:

| Error                                                                                        | Status           | `type`                                                                                                                                  |
| -------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| A thrown **non-object** (for example a string)                                               | 500              | `about:blank`. Handle this **first**, because the checks below use `in`, which throws on primitives and would crash the handler         |
| `hasZodFastifySchemaValidationErrors(err)`                                                   | 400              | `/problems/validation-error`, with `detail` from `formatValidationDetail`, e.g. `querystring/type: Invalid input: expected "Hardcover"` |
| `AppError`                                                                                   | `err.statusCode` | `/problems/<err.problemType>`, with the title only and no internal message                                                              |
| Another error with a numeric 4xx `statusCode` (rate limit, framework)                        | that status      | `about:blank`, with the title from `STATUS_CODES` (or `Error` for a non-standard status)                                                |
| Unknown route (`setNotFoundHandler` with an `app.rateLimit()` preHandler)                    | 404              | `about:blank`                                                                                                                           |
| Anything else, including a response-serialization failure or an unknown error claiming a 5xx | 500              | `about:blank`, with a generic title. The real error is logged at `error` level                                                          |

**Verify:**

- `npm run test:coverage -w @bupa/server` passes: 164 tests at 100% on every metric. The `app.inject()` tests cover:
  - the golden data, including `type=hardcover` in any case
  - a 400 for `Paperback`, `Ebook`, `foo` and an empty value, without calling the upstream
  - 502 and 504 problems that don't leak internals
  - a generic 500 that doesn't leak the thrown message, but logs it
  - a contract-breaking response returning 500
  - non-Error throws and fake statuses
  - request ID reuse, generation and rejection (too long, spaces, a newline, a repeated header)
  - a 404, an unsupported method, and a malformed URL returning a 400 problem
  - readiness: cached, warming, and unavailable
  - helmet headers and CORS (off, allowed, denied)
  - a 429 with `Retry-After`, including for unknown routes, with health never limited
  - the OpenAPI components and parameters, Swagger UI, and disabling the docs
- **Live check:** a throwaway test wires the real client, cache and app against the live upstream and is deleted afterwards. `/health/ready` should return 200, `/api/v1/books` should be served from the cache in milliseconds with the golden lists, and the Swagger UI page should contain no inline `<script>` (it's CSP-compatible).

**ADR:** `docs/adr/0009-http-api-conventions.md`. Covers Problem Details for every error (`about:blank` versus `/problems/*` types), request-ID validation and propagation, caching headers, liveness versus readiness (and why readiness stops depending on the upstream once data is cached), helmet, CORS, rate limiting and the OpenAPI docs.

**Commit:** `feat(server): expose books API with errors, health, security and docs`

---

## Step 8 — Server entry point and build

**Goal:** a runnable, production-buildable server.

**Files:**

- `src/server.ts`, `tsdown.config.ts`
- `apps/server/package.json`: the `dev`, `build` and `start` scripts, and `main`
- root `package.json`: an `allowScripts` entry (see below)

**Dependencies:** dev `tsdown` (**not tsup**, whose README now says it is "not actively maintained" and points to tsdown, see ADR 0010), `tsx` and `pino-pretty`. `@types/node` goes up to `^26` to match the runtime.

**Details:**

- `server.ts` does the following:
  - `readConfig()` calls `loadConfig()`. On a `ConfigError`, it writes the message to stderr and runs `process.exit(1)`.
  - It wires `BookOwnersClient` and wraps it in `CachedBookOwnersSource`, then calls `buildApp`.
  - The logger uses JSON everywhere except `NODE_ENV=development`, which uses the `pino-pretty` transport.
  - It registers shutdown handling, then calls `app.listen({ host, port })`.
- Shutdown handling:
  - On `SIGTERM` or `SIGINT`, it calls `app.close()`, which stops accepting connections and lets in-flight requests finish, then exits with `0`. An `unref()`'d 10s timer forces `exit(1)` if that hangs.
  - `unhandledRejection` and `uncaughtException` are logged at `fatal`, then shut down with exit code `1`.
- `tsdown.config.ts`: entry `src/server.ts`, `format: 'esm'`, `platform: 'node'`, `target: 'node26'`, `sourcemap: true`, `clean: true`, `dts: false`, and `deps: { alwaysBundle: ['@bupa/shared'], onlyBundle: [] }`.
  - The workspace symlink resolves `@bupa/shared` to local source, so it's inlined.
  - `onlyBundle: []` makes the build **fail** if anything from `node_modules` gets bundled.
  - The output is `dist/server.mjs` (about 27 kB). Its only bare imports are the 9 runtime dependencies and Node built-ins.
- Scripts:
  - `dev`: `tsx watch --env-file-if-exists=.env src/server.ts`
  - `build`: `tsdown`
  - `start`: `node --enable-source-maps --env-file-if-exists=.env dist/server.mjs`
- **npm 11 blocks dependency install scripts by default.** Only `esbuild` (via `tsx`) has one: a postinstall that checks its binary. `tsx` works without it, because the binary comes from `@esbuild/linux-x64`, so run `npm install-scripts deny esbuild`. That records `"allowScripts": { "esbuild": false }` in the root `package.json`, which is safer than approving it, and silences the warning.

**Verify:**

- `npm run build -w @bupa/server` succeeds. Check that `dist/server.mjs` contains no `@bupa/shared` import.
- Run the **built** bundle against the live API with `NODE_ENV=production node dist/server.mjs`, and check:
  - `/api/v1/books` and `?type=Hardcover` return the golden lists
  - `?type=foo` returns a 400 problem, and an unknown route returns a 404 problem
  - `If-None-Match` gets a `304`
  - `/docs/` and `/docs/json` both return 200
  - `/health/ready` may return `503` on a cold start if the upstream fails 4 times in a row (this was observed). That's correct behaviour: the next request succeeds.
- **Graceful shutdown:** point `UPSTREAM_BASE_URL` at a stub that responds after 1.5s, start a request, and send `SIGTERM` 0.3s later. The request should still get a `200`, and the process should exit with `0`.
- `PORT=abc UPSTREAM_BASE_URL=ftp://x node dist/server.mjs` should list both problems and exit with `1`.
- With an unreachable upstream (`UPSTREAM_BASE_URL=http://localhost:9`), books should return a `502` problem and readiness a `503`.
- `npm run dev -w @bupa/server` should show pretty logs.
- When scripting these checks, stop the servers using the PID from `$!`. Don't use `pkill -f <pattern>`: it also matches the shell that's running the script.

**Commit:** `feat(server): add entrypoint with graceful shutdown and production build`

---

## Step 9 — Web app scaffold and static UI

**Goal:** the React app with a layout that matches both screenshots, using hard-coded preview data at this stage.

**Files:**

- `apps/web/{package.json,tsconfig.json,vite.config.ts,index.html}`, `public/favicon.svg`
- `src/main.tsx`, `src/App.tsx`, `src/App.module.css`
- `src/styles/{tokens.css,global.css}`
- `src/components/{AppHeader,BookCategory,BookList,Actions}/*.{tsx,module.css,test.tsx}`, `src/App.test.tsx`, `src/test/setup.ts`
- `docs/adr/0011-css-modules-with-design-tokens.md`, and assumptions A14 to A17

**Dependencies** (added in the step that uses them):

- runtime: `react` and `react-dom`
- dev: `@bupa/shared`, `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `vitest`, `@vitest/coverage-v8`, `jsdom`, and `@testing-library/{react,dom,jest-dom}`
- Step 10 adds TanStack Query and `zod`. Step 11 adds `msw`, `@testing-library/user-event` and axe.
- Check `package.json` after installing: the npm pitfall dropped `react` and `react-dom` here as well.

**Details:**

- `vite.config.ts`:
  - `server.proxy` and `preview.proxy` both send `/api` to `API_PROXY_TARGET`, which defaults to `http://localhost:3000`
  - strict ports 5173 and 4173, and build source maps
  - the Vitest block: `jsdom`, a setup file, and coverage thresholds of 90/90/85/90
- `tokens.css`:
  - design tokens: brand `#0079c8`, `--color-brand-strong` `#005c99` for hover, the text, rule and focus colours, the system font stack, a spacing scale and the radius
  - responsive tokens (mobile values), with **the only media query in the app**: `@media (width > 600px)` switches them for desktop ([ADR 0011](./adr/0011-css-modules-with-design-tokens.md))
  - Components contain no breakpoints. They only use tokens.
- Mobile (600px or less):
  - stacked cards with a 2px border, the radius and a `5px 5px 0` shadow
  - a full-width rule, then a centred "Get Books" button (`min(100%, 12rem)`), with "Hardcover only" below it
- Desktop:
  - two 13rem columns side by side, centred, with no card styling
  - a rule across the content width
  - the actions row right-aligned, with "Hardcover only" to the left of the button (`row-reverse`)
- Semantics:
  - `<header>` holds the `<h1>`. `<main>` holds one `<section aria-labelledby={useId()}>` per category, with an `<h2>` and a `<ul role="list">`.
  - The explicit role keeps list semantics in Safari and VoiceOver despite `list-style: none`. It needs a commented `eslint-disable` for `jsx-a11y-x/no-redundant-roles`, which is verified as necessary.
  - Both actions are `<button type="button">`.
- `categoryHeading(label, hardcoverOnly)` returns `Books owned by ${label}`, prefixed with `Hardcover ` when filtered.
- `App.tsx` renders `PREVIEW_CATEGORIES` with no-op handlers. Step 10 replaces both.

**Verify:**

- `npm run test:coverage -w @bupa/web`: 14 tests at 100%. The coverage threshold really fails the command (exit 1) when it isn't met.
- `npm run validate` passes end to end for the first time, including both builds. The web bundle is about 221 kB (69 kB gzipped), and the CSS about 3.4 kB.
- Screenshots with Playwright's Chromium (`npx playwright@1.65.2 screenshot --viewport-size=W,H <url> out.png`) at 1280 and 443 should match the reference. At **600px** you should get the mobile layout and at **601px** the desktop layout.
- On this WSL machine, Chromium needs `libnss3`, `libnspr4` and `libasound2`. They're already extracted into `~/.cache/ms-playwright/locallibs`, so prefix commands with `LD_LIBRARY_PATH=~/.cache/ms-playwright/locallibs/root/usr/lib/x86_64-linux-gnu` (or run `sudo npx playwright install-deps chromium`).
- The headless Linux font, DejaVu Sans, is wide, so headings wrap onto 3 lines. With a typical-width font (tested with Ubuntu Sans) they wrap onto 2 lines, as in the reference (A17).

**Commit:** `feat(web): scaffold React app with responsive layout matching designs`

---

## Step 10 — Web data fetching, UI states and behaviour tests

**Goal:** connect the UI to the BFF with every state handled. The **behaviour tests ship with the feature** in this step, because the web coverage gate (90%) runs in `validate`.

**Files:**

- `src/api/{ApiError,booksApi,queryClient}.ts`, `src/hooks/useBooks.ts`
- `src/components/{StatusMessage,BooksResults,ErrorBoundary}/*`, plus updates to `BookList` (empty state) and `App.tsx`
- `main.tsx`: `ErrorBoundary` wrapping `QueryClientProvider`
- tests: `src/test/{setup.ts,server.ts,fixtures.ts,render.tsx}`, `App.test.tsx`, `api/*.test.ts`, `ErrorBoundary.test.tsx`, `BooksResults.test.ts`
- `docs/adr/0012-tanstack-query-for-server-state.md`, and assumptions A18 to A22

**Dependencies:**

- runtime: `@tanstack/react-query` and `zod`
- dev: `msw` (v3) and `@testing-library/user-event`
- Check `package.json` after installing, because of the dropped-dependency pitfall.

**Details:**

- `fetchBooks(filter, signal)` builds `new URL('/api/v1/books', location.origin)`, adding `type=Hardcover` for the hardcover view.
  - A network failure throws `ApiError('network')`. An abort rethrows the abort error.
  - A non-2xx response throws `ApiError('http')` with `status`, `requestId` (from the problem body or the `x-request-id` header), and `title`, which is set **only** when the body is our Problem Details. The `message` stays technical, for example `HTTP 503 Service Unavailable`.
  - A 2xx response is parsed with `BooksResponseSchema`. A mismatch, or a body that isn't JSON, throws `ApiError('invalid-response')`.
- `createQueryClient({ retryDelay? })`: `staleTime: 30_000`, and `retry: shouldRetry`, which retries **once** for network errors and 5xx, and never for 4xx or invalid responses.
- `useBooks(filter)`: `queryKey ['books', filter]`, with `queryFn` set to `skipToken` while `filter` is `null`.
- `App` holds `filter: 'all' | 'hardcover' | null`, starting at `null`. `show(next)` calls `refetch()` if `next` is the view already shown, and otherwise sets it.
- **No `aria-pressed`.** The actions aren't toggles (A21).
- `BooksResults` states:
  - **Idle:** "Select **Get Books** to see the list." (`role="status"`)
  - **Loading:** "Loading books…"
  - **First load failed:** `role="alert"` with the title "We couldn’t load the books", copy from `describeError` (A22), the reference, and **Try again**
  - **Success:** the categories, with headings derived from **`data.filter.type`**, `aria-busy` while refetching, and a visually hidden `role="status"` summary
  - **Refresh failed while data is shown:** the data stays, plus an alert reading "We couldn’t refresh the books" with **Try again**
- `BookList` shows "No books found." instead of an empty list.
- `ErrorBoundary` is a class component, as React requires. Its fallback offers "Reload the page", with `onReload` injectable for tests. React reports the error itself, through `onCaughtError` on the root.
- Desktop `--content-width` is fixed at `calc(2 * var(--category-width) + var(--categories-gap))`, so the rule and actions don't shift between states.
- MSW v3:
  - Use `server.listen({ onUnhandledFrame: 'error' })`. **The old `onUnhandledRequest` option is silently ignored** in v3, and only `tsc` catches it.
  - Use `import { http, HttpResponse, delay } from 'msw'` and `setupServer` from `msw/node`.
  - MSW always fills in a reason phrase, so test an empty `statusText` (as over HTTP/2) with a native `Response` from a stubbed `fetch`.

**Verify:**

- `npm run test:coverage -w @bupa/web`: 53 tests at 100%. The flow tests cover:
  - no request before a click, Get Books, Hardcover only, and back again from the cache
  - a refetch on a repeated click
  - the loading message, the screen-reader summary, and an empty category
  - a 502 retried once, then shown with its reference, then **Try again** recovering
  - a 429 not retried, and a network error retried once
  - a contract violation not retried
  - a failed refresh keeping the data
- A throwaway test that makes an unexpected request **fails**, which proves `onUnhandledFrame` works.
- **Real browser:** run the built BFF on 3000 and Vite on 5173 against the live upstream, and click through idle, all and hardcover (on desktop and mobile). Then stop the BFF and click Get Books, which should show the friendly error.
  - Vite 8 allows **one dev server per project** (a command lock), so test the error state by stopping the BFF, not by starting a second Vite.
  - Stop servers by PID: `$!`, or the owning PID from `ss -ltnp` for `npx`-spawned processes. Killing the `npx` wrapper doesn't stop Vite.

**ADR:** `docs/adr/0012-tanstack-query-for-server-state.md`. Covers TanStack Query versus `useEffect` and `fetch` versus SWR versus RTK Query, `skipToken`, the stale time, the retry policy, schema validation and `ApiError`, and headings derived from the data.

**Commit:** `feat(web): fetch books via BFF with loading, error and empty states`

---

## Step 11 — Accessibility and keyboard tests

**Goal:** automated accessibility checks and keyboard-only use. The behaviour tests moved into Step 10, so this step covers what they can't see.

**Files:** `src/a11y.test.tsx`, `src/test/axe.ts`, and fixes in `BooksResults.tsx` and `BooksResults.module.css`, plus assumption A23

**Dependencies:** dev `axe-core` only. `vitest-axe` 0.1.0 hasn't changed since January 2025 and is pre-1.0, and `jest-axe` pulls in Jest packages. Instead, a ~10-line `axeViolations()` helper runs `axe.run(document.body)` and returns readable `id: help → targets` strings, and the tests expect `[]`.

**Details:**

- jsdom does no layout, so the helper disables `color-contrast`. Contrast is checked in a real browser in Step 12.
- **Bug found and fixed.** When "Try again" succeeds, the focused button disappears and focus falls back to `<body>`.
  - The fix: the results container becomes `role="group" aria-label="Books" tabIndex={-1}`, and is focused when the retry succeeds.
  - The effect depends on `query.isSuccess`. "Try again" only exists in an error state, so success always flips it, even if the data is identical. I tried keying on `data` or `dataUpdatedAt` first, and they aren't needed.
- **Required tests:**
  1. `axe` finds no violations in the idle, loading (`delay('infinite')`), all, hardcover, empty-category, load-failed and refresh-failed states.
  2. Structure: one `banner`, one `main`, heading levels `[1, 2, 2]`.
  3. Live regions: success has exactly one `role="status"` and no alert. A failed first load has one `role="alert"` and no status.
  4. Keyboard: `Tab` reaches "Get Books" and then "Hardcover only", `Enter` and `Space` activate them, and focus stays on the pressed button.
  5. **Try again** is reachable with `Shift+Tab`, and afterwards focus lands on the results, both after a failed load and after a failed refresh.

**Verify:**

- `npm run test:coverage -w @bupa/web`: 66 tests at 100%.
- Prove the focus fix is needed: temporarily remove `resultsRef.current?.focus()`, and both focus tests should fail.

**Commit:** `test(web): add accessibility and keyboard tests`

---

## Step 12 — End-to-end tests (Playwright)

**Goal:** real-browser tests of the production builds at both breakpoints, run deterministically ([ADR 0013](./adr/0013-end-to-end-tests-against-a-stub-upstream.md)).

**Files:**

- `e2e/{package.json,playwright.config.ts,tsconfig.json,stub-upstream.ts}`, `e2e/fixtures/book-owners.json`
- `e2e/tests/{books,accessibility,layout.desktop,layout.mobile}.spec.ts`, plus `support.ts` and `layout.shared.ts`
- the root `eslint.config.js` gains `eslint-plugin-playwright` (`flat/recommended`), scoped to `e2e/tests/**`
- `docs/adr/0013-…`

**Dependencies:**

- e2e: `@playwright/test`, `@axe-core/playwright` and `@types/node@^26`
- root: `eslint-plugin-playwright`, which supports ESLint 10
- Check `e2e/package.json` after the root install: the dropped-dependency pitfall wiped it here.

**Details:**

- **Stub upstream** (`node stub-upstream.ts`, run with Node 26's native type stripping, and `erasableSyntaxOnly` in its tsconfig):
  - serves the captured valid payload by default
  - chooses a failure mode from `x-request-id`: `e2e-upstream-{500|empty|partial|flaky}-<uuid>`
  - `flaky` fails once per ID, then succeeds
- **Run with `workers: 1`.** All tests share one BFF, and its request coalescing would otherwise let a test receive the upstream failure mode another test chose. CI mode first showed this as a flaky test.
- **Before asserting the colour of an element you just clicked,** move the mouse away (`page.mouse.move(0, 0)`), or its `:hover` colour is what gets measured.
- **Processes started by `webServer`** (dedicated ports, `reuseExistingServer: false`):
  - the stub on :4010
  - the **built** BFF on :3100, with `CACHE_TTL_MS=0`, `CACHE_MAX_STALE_MS=0`, `UPSTREAM_RETRIES=1` and a high rate limit
  - `npm run preview -w @bupa/web -- --port 4180`, with `API_PROXY_TARGET` pointing at the BFF
- `E2E_UPSTREAM=live` drops the stub and points the BFF at the real API, for `@live` tests only. Otherwise the config sets `grepInvert: /@live/`.
- **Error paths go through the whole stack.** `upstreamWill(page, mode)` uses `page.route` only to add the `x-request-id`. The request still goes through the proxy and the BFF's retry and validation to the stub.
- **Projects:**
  - `desktop`: Desktop Chrome at 1280×800, ignoring `*.mobile.spec.ts`
  - `mobile`: Pixel 7 (412px), ignoring `*.desktop.spec.ts`
  - Pixel 7 rather than iPhone, because Playwright's iPhone profiles default to WebKit. Per-project files avoid conditionals and skips, which the Playwright lint rules flag.
- **Specs:**
  - books (both projects): the idle prompt; all, then hardcover, then all, with exact titles; keyboard alone
  - errors: a 500 shown with its reference, then **Try again** recovering; a partial payload never shown; a flaky upstream hidden by the retry
  - desktop layout: brand blue `rgb(0, 121, 200)`; side by side without card borders; "Hardcover only" left of "Get Books" on one row; **600px gives mobile and 601px desktop**
  - mobile layout: stacked cards (2px border, `5px 5px 0` shadow); "Get Books" above "Hardcover only"
  - axe (both projects): WCAG 2.2 AA **including colour contrast**, in the idle, all, hardcover and error states
  - `@live`: the golden lists from the real API

**Verify:**

- `npm run build && npm run test:e2e` gives **26 passed** in about 38s (serial), and no servers are left on :4010, :3100 or :4180. Also run `CI=true npx playwright test -c e2e/playwright.config.ts --repeat-each=3`, which should give 78 passed and none flaky.
- `npm run e2e:live -w @bupa/e2e` gives 2 passed.
- **Mutation check:** change the breakpoint to `width > 640px`, rebuild the web app, and the 600px test should fail. Then restore the file.
- **On this WSL machine,** export `LD_LIBRARY_PATH=~/.cache/ms-playwright/locallibs/root/usr/lib/x86_64-linux-gnu` first (see Step 9). CI uses `npx playwright install --with-deps chromium`.

**ADR:** `docs/adr/0013-end-to-end-tests-against-a-stub-upstream.md`

**Commit:** `test(e2e): add Playwright tests for desktop and mobile flows`

---

## Step 13 — Docker

**Goal:** `docker compose up --build` runs the whole app at http://localhost:8080 ([ADR 0014](./adr/0014-hardened-containers-behind-nginx.md)).

**Files:**

- `apps/server/Dockerfile`, `apps/web/Dockerfile`
- `apps/web/nginx/{default.conf,security-headers.conf}`
- `docker-compose.yml`, `.dockerignore`
- `docs/adr/0014-…`

**Details:**

- **Base images:** `node:26.14-alpine3.25` and `nginxinc/nginx-unprivileged:1.30-alpine3.24`, pinned to a minor version plus the Alpine release.
  - Write them as **literal `FROM` lines**, not `ARG` defaults, so Dependabot can update them.
  - The build context is the repo root, and `.dockerignore` excludes `node_modules`, `dist`, test output, `.env*` (except the example), `.git` and `docs`.
- **Server image:**
  - The `deps` stage copies **every** workspace `package.json` plus the lockfile and `.npmrc`, because `npm ci` must match the lockfile. It runs `npm ci --ignore-scripts -w @bupa/server -w @bupa/shared`. The build stage runs `npm run build -w @bupa/server`.
  - The `runtime` stage runs `npm ci --omit=dev --ignore-scripts -w @bupa/server`, then **removes npm**. That's for attack surface only, because npm is in the base layer, so the image doesn't shrink.
  - It copies `dist/`, runs as `USER node` with `CMD ["node","--enable-source-maps","apps/server/dist/server.mjs"]`, and has a `HEALTHCHECK` on `/health/live`.
- **Web image:**
  - The build stage runs `npm ci --ignore-scripts -w @bupa/web -w @bupa/shared --include-workspace-root` (the root provides TypeScript for `tsc`), then `npm run build -w @bupa/web`.
  - The runtime is nginx-unprivileged (uid 101, :8080), with a `HEALTHCHECK` on `/healthz`.
- **nginx config:**
  - `/assets/` is `public, max-age=31536000, immutable`, `/` is `no-cache` with the SPA fallback, and gzip and `server_tokens off` are on.
  - **The security headers live in a snippet included in each static `location`,** because `add_header` in a location replaces the inherited headers.
  - The CSP is `default-src 'self'` with no `'unsafe-inline'`, because the build has no inline code.
  - `/api/` and `/docs` are proxied to the BFF, with `resolver 127.0.0.11 valid=10s` and `set $bff http://server:3000` so the address is re-resolved.
  - `X-Forwarded-For` is **overwritten** with `$remote_addr` (anti-spoofing, because `TRUST_PROXY=true`).
  - An incoming `X-Request-Id` is passed on, or nginx's `$request_id` is used.
- **Compose:**
  - A shared `x-hardening` anchor applies `read_only`, `cap_drop: [ALL]`, `no-new-privileges` and `restart: unless-stopped` to both services. The BFF also gets `init: true`, and nginx a `tmpfs` at `/tmp`.
  - The BFF is only `expose`d, never published.
  - `web` uses `depends_on: server: condition: service_healthy` and publishes `${WEB_PORT:-8080}`.
  - Settings use `${VAR:-default}`, so the shell or a `.env` file can override them.

**Verify:**

- `docker compose up --build`, then `docker compose ps` shows both containers **healthy**. The images are about 311 MB (server, of which 252 MB is the Node 26 base) and about 93 MB (web).
- With `curl`, check:
  - the shell's headers and `no-cache`
  - an asset that's `immutable` and gzipped
  - the deep-link fallback
  - `/api/v1/books` through the proxy, carrying the BFF's headers and an nginx-generated request ID
  - an incoming `X-Request-Id` being kept
  - `/docs/json` and `/healthz`
- **Spoofing:** send `X-Forwarded-For: 6.6.6.6`. The BFF should log the real client address, and `6.6.6.6` should appear nowhere.
- **Real browser** against :8080 on desktop and mobile: the full flow with **no console errors or CSP violations**, including Swagger UI at `/docs/`. That check found Swagger UI's inline styles being blocked, which was fixed in the server: commit `fix(server): allow Swagger UI inline styles in the docs CSP`.
- `docker compose stop` should finish in under 1s, with both containers exiting with `0`, and "Shutting down" then "Server closed" in the BFF logs. Finish with `docker compose down`.
- Known cosmetic issue: `fastify-type-provider-zod` emits an unreferenced `*Input` variant of each registered schema in the OpenAPI document. That's the library's design, and there's no option to change it.

**Commit:** `build(docker): add Dockerfiles, nginx config and docker-compose`

---

## Step 14 — CI (GitHub Actions) and Dependabot

**Goal:** every push and pull request is checked automatically ([ADR 0015](./adr/0015-ci-pipeline-and-supply-chain-policy.md)).

**Files:** `.github/workflows/ci.yml`, `.github/dependabot.yml`, `docs/adr/0015-…`, plus the `deps` scope in the commit convention

**Details:**

- **Triggers:** `push` to `main`, `pull_request`, `workflow_dispatch`, and a weekly `schedule` for the live smoke test.
- **Workflow settings:**
  - `permissions: contents: read`
  - `concurrency`, which cancels superseded runs on pull requests only
  - `HUSKY: '0'`
  - a timeout on every job
- **Pin every action to a full commit SHA** with a `# vX.Y.Z` comment. Look the SHA up with `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`. At the time of writing: `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0 and `actions/upload-artifact` v7.0.2.
- **Jobs:**
  1. **quality:** `setup-node` with `node-version-file: .nvmrc` and `cache: npm`. Then `npm ci`, `format:check`, `lint`, `typecheck`, `test:coverage`, `npm audit --omit=dev --audit-level=high` and `build`. Upload the coverage folders.
  2. **e2e** (needs quality): `npm ci`, `npx playwright install --with-deps chromium`, `npm run build`, `npm run test:e2e`. Upload `e2e/playwright-report` and `e2e/test-results` with `if: always()`.
  3. **docker** (needs quality): `docker compose build`, then `docker compose up --detach --wait --wait-timeout 120`. Smoke test with `curl`: `/healthz`, the shell's `<div id="root">`, `"openapi":"3.1.0"` from `/docs/json`, and `/problems/validation-error` from `?type=foo`, none of which depend on the upstream. Run `docker compose logs` on failure and `down` always.
  4. **live-smoke** (on the schedule and `workflow_dispatch` only): `npm run e2e:live -w @bupa/e2e` against the real Bupa API.
- **Dependabot:**
  - weekly (Monday, `Australia/Sydney`) for `npm` at `/`, `github-actions` at `/`, and `docker` in `directories: [/apps/server, /apps/web]`
  - `groups` with `update-types: [minor, patch]` per ecosystem
  - `commit-message` prefixes of `build` or `ci` with `include: scope`, which gives `build(deps): …`

**Verify:**

- `docker run --rm -v "$PWD":/repo:ro -w /repo rhysd/actionlint` should report no issues.
- `check-jsonschema --builtin-schema vendor.github-workflows .github/workflows/ci.yml` and `--builtin-schema vendor.dependabot .github/dependabot.yml` should both pass. Run them in a throwaway `python:3.13-alpine` container.
- Run each job's steps locally:
  - `quality` from a clean `rm -rf node_modules && npm ci` with `HUSKY=0 CI=true`
  - `e2e` with `CI=true`. This exposed a parallelism race, fixed in `fix(e2e): run serially …`
  - `docker` using the exact smoke commands
- After pushing to GitHub, all jobs should be green. Running `live-smoke` once via **Run workflow** confirms it too.

**Commit:** `ci(github): add Actions pipeline and Dependabot`

---

## Step 15 — Documentation

**Goal:** documentation that makes the reasoning visible to the reviewers.

**Files:**

- `README.md`, `CLAUDE.md`
- `docs/screenshots/{desktop,mobile}-{all,hardcover}.png`
- `docs/ASSUMPTIONS.md`: reference fixes only

**Details:**

- **README:**
  - a requirements table (each line of the brief mapped to its implementation and the test that verifies it), with screenshots
  - a call-out about the unreliable upstream
  - the quick start for Docker and for development (Node 26 with nvm), a scripts table, and single-test commands
  - a Mermaid architecture diagram and the repository layout
  - the API, including its error types, and the configuration table
  - the testing pyramid with real counts and coverage
  - quality, security and accessibility notes
  - a documentation index, and "What I'd do next"
- **Screenshots** come from the Docker stack with live data, at 2× scale, through a throwaway Playwright script.
  - Headless Linux only has the wide DejaVu Sans font, so the font is set to Ubuntu Sans to approximate the macOS and Windows UI fonts, and **the caption says so**.
  - The strict CSP blocks the injected style, which is good evidence that it works, so the screenshots use a `bypassCSP` browser context. The app isn't changed.
- **ASSUMPTIONS review:** a script checks that every quoted test name in the "Enforced in" column exists. It found 3 broken references: two were parameterised `it.each` names, and one was shortened with an ellipsis. They were fixed to point at real names.
- **ADRs:** the index lists 0001 to 0015.
- **CLAUDE.md:** commands, the big-picture architecture, the conventions, and the version-specific pitfalls we hit.

**Verify:**

- The README's single-test commands run as written.
- `npm run format:check` passes.
- **Fresh clone:** `git clone <repo> && npm ci && npm run dev`, then `curl localhost:5173/api/v1/books` returns the books through the Vite proxy. `docker compose up --build` works from the clone too.

**Commit:** `docs(readme): add README, CLAUDE.md and screenshots`

---

## Step 16 — Final review and submission (no new features)

**Results (2026-12-08):**

- [x] `npm run validate` and `npm run test:e2e` pass locally (251 unit and component tests, plus 28 e2e tests), and CI is green on GitHub, including the `live-smoke` job, which was triggered once by hand.
- [x] `npm audit` shows 0 vulnerabilities, for both production and all dependencies.
- [x] Manual check against the brief: Get Books, Hardcover only with its headings, #0079c8, the switch at 600px and 601px, a React app, and the assumptions all documented. Each is also covered by an e2e test.
- [x] **Lighthouse** on the Docker stack: **100 in all four categories on mobile and desktop.**
  - Accessibility was already 100.
  - The review found and fixed three problems:
    1. **A CSP violation from zod's eval probe.** `zodConfig.ts` now sets `jitless`, `vite preview` sends the production CSP (read from the nginx config), and an e2e test now fails on any CSP violation. Removing the fix made it fail.
    2. **An invalid `robots.txt`**, which fell through to the SPA shell. A real file is now served.
    3. **Mobile performance of 74.** The API client and zod now load on first use, so the initial bundle is 81 kB gzipped instead of 105 kB, and Total Blocking Time is 80 ms instead of 1,630 ms.
- [x] Keyboard-only use: Tab, Enter and Space, plus focus after **Try again**. This is covered by component and e2e tests.
- [x] No `console.log` or `debugger`, no TODOs, no secrets, and the only env file in git is `.env.example`.
- [x] The commit history reads as a story. All commits pass the convention audit (scoped subject of 72 characters or fewer, bulleted body wrapped at 72, trailer), and fixes found later have their own `fix(…)` commits.
- [x] **Submission:** the repository is **private** at https://github.com/mahbuburtuhin/bupa-owners-and-books. The reviewers `agouzalibupa` and `murray-smart-bupa` were invited as collaborators on 2026-12-08. Personal repositories only support write-level collaborators, so read-only access would need the repo to be owned by an organization. Send the link to the recruitment contact.

**Open Dependabot PRs** (left for the owner to review and merge): **#1**, nginx 1.30 → 1.31, and **#2**, lint-staged 16 → 17 (major).

**Commits:** `fix(web): stop zod's eval probe …`, `fix(web): serve a robots.txt …`, `perf(web): load zod and the API client on first use`, and `docs(readme): record the final review`.
