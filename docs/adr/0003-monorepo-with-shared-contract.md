# 0003. Use an npm workspaces monorepo with a shared zod contract package

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The React client and the BFF must agree on the response shape. If they drift apart, the UI
fails silently or renders incorrect data. We want the contract checked both at compile time
(types) and at runtime (validation), and documented for API consumers (OpenAPI).

## Options considered

1. **Separate repositories with duplicated TypeScript types.** Simple, but the copies drift and
   nothing enforces them at runtime.
2. **OpenAPI-first with code generation.** A strong contract, but it adds a generator,
   generated code and a build step. That's heavy for a single endpoint.
3. **A monorepo with a shared schema package.** One definition provides the runtime validation,
   the static types and the OpenAPI document.

## Decision

We will use **npm workspaces** (`packages/shared`, `apps/server`, `apps/web`, `e2e`) and define
the contract once in `@bupa/shared` as **zod schemas**:

- `@bupa/shared` exports TypeScript **source** (`"exports": "./src/index.ts"`), so it needs no
  build step. Vite and Vitest consume the source directly, and the server bundles it with tsup
  (`noExternal`).
- The server validates its responses against the schemas and generates OpenAPI from them.
- The client parses every response with the same schemas, so deployment skew surfaces as a
  clear error.

We chose plain npm workspaces over pnpm, Turborepo or Nx because they need no extra tooling.

## Consequences

- A contract change is a single commit, and type errors show up on both sides immediately.
- The client and server are versioned and released together. That's appropriate for a BFF,
  which by definition belongs to the frontend.
- zod is included in the client bundle (a modest size cost).
- `@bupa/shared` must stay free of Node-only and browser-only code.
- Revisit Turborepo or Nx if build and test times grow with more packages.

## Notes

- 2026-12-08: the server bundler is now **tsdown** rather than tsup, because tsup is no
  longer maintained ([0010](0010-target-node-26-lts.md)). The decision above is unchanged.
