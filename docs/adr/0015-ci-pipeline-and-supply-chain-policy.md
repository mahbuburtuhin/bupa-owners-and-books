# 0015. Gate every change in CI, and treat dependencies as a supply-chain risk

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The brief asks for "production quality … industry best practices". Every change should be
checked the same way, regardless of who made it or on which machine. The project also
depends on hundreds of third-party packages and CI actions, any of which could be
compromised.

## Decision

**GitHub Actions** (`.github/workflows/ci.yml`), on pushes to `main`, pull requests and manual
runs:

1. **quality:**
   - `npm ci`, `format:check`, `lint`, `typecheck`
   - `test:coverage`, so the coverage thresholds gate the build
   - `npm audit --omit=dev --audit-level=high`
   - `build`
2. **e2e** (after quality): Playwright, using Chromium installed `--with-deps`, against the
   production builds and the stub upstream ([0013](0013-end-to-end-tests-against-a-stub-upstream.md)).
   The HTML report and traces are uploaded as artifacts.
3. **docker** (after quality):
   - `docker compose build`, then `up --wait`, so both health checks must pass
   - a smoke test that doesn't depend on the flaky upstream: `/healthz`, the SPA shell, the
     proxied `/docs/json`, and a validation problem from `/api`
   - container logs are printed on failure
4. **live-smoke** (weekly on a schedule, and on demand): the `@live` test against the real Bupa
   API, so an upstream contract change is noticed without making every pipeline run flaky.

Pipeline hardening:

- `permissions: contents: read` at workflow level.
- Every third-party action is pinned to a **full commit SHA**, with the version as a comment.
  Tags can be moved, but commit SHAs can't.
- `concurrency` cancels superseded pull-request runs, but never runs on `main`.
- Every job has a timeout, and Node comes from `.nvmrc`.

**Dependency policy:**

- npm 11 blocks dependency install scripts by default. The only one in the tree (esbuild's
  binary check) is explicitly denied in `allowScripts`, because the platform binary comes
  from an optional dependency.
- Docker builds use `npm ci --ignore-scripts`.
- `.npmrc` sets `engine-strict` ([0010](0010-target-node-26-lts.md)).
- **Dependabot**, weekly (Monday, Sydney time) for npm, GitHub Actions and both Dockerfiles.
  Minor and patch updates are grouped into one PR per ecosystem; majors arrive individually.
  Commit messages follow the repo convention (`build(deps): …`, `ci(deps): …`). Base images
  are literal `FROM` lines so Dependabot can update them.

## Consequences

- A broken format, lint rule, type, test, coverage threshold, audit, build, browser flow or
  container fails the pipeline before review.
- Both workflow files are validated locally with `actionlint` and the SchemaStore schemas, and
  each job's steps were run locally (`quality` from a clean `npm ci`, `e2e` in CI mode,
  `docker` with the exact smoke commands). Confirming it on GitHub needs a push.
- Running in CI mode exposed a test-harness race, which was fixed by running the e2e suite
  serially (see the note on ADR 0013).
- Pinned SHAs and grouped updates mean some routine Dependabot PRs to review each week.
