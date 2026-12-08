# 0010. Target Node.js 26 (Active LTS)

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The project started on the Node.js already installed on the development machine (22.12.0).
While choosing the server bundler (Step 8), we checked the official release schedule
(`nodejs/Release` `schedule.json`) on 2026-12-08:

| Line              | Status                           | End of life    |
| ----------------- | -------------------------------- | -------------- |
| Node 26 "Lithium" | **Active LTS** since 2026-10-28  | 2029-04-30     |
| Node 24 "Krypton" | Maintenance LTS since 2026-10-20 | 2028-04-30     |
| Node 22 "Jod"     | Maintenance LTS since 2025-10-21 | **2027-04-30** |

- 22.12.0 was also 11 minor releases behind the latest 22.x (22.23.5), so it was missing
  security fixes.
- `tsup`, the bundler in the plan, now says it is "not actively maintained" and recommends
  `tsdown`, which needs Node `^22.18 || ^24.11 || >=26`.
- Vite 8 needs Node `^20.19 || >=22.12`. Every current dependency supports Node 26.

## Options considered

1. **Stay on Node 22.** No setup is needed, but it reaches end of life about 5 months after
   submission, and we'd have to build with the unmaintained tsup or a custom esbuild script.
2. **Node 24.** Supported until 2028, but already in maintenance.
3. **Node 26.** The current Active LTS, supported until 2029.

## Decision

We will target **Node.js 26**:

- `.nvmrc` contains `26`, so `nvm use` and CI pick up the latest 26.x with its security fixes.
- `package.json` sets `"engines": { "node": ">=26.0.0", "npm": ">=11" }`, and `.npmrc` sets
  `engine-strict=true`, so `npm install` on another version fails with a clear `EBADENGINE`
  instead of misbehaving later.
- The Docker images use `node:26-alpine` (Step 13), and CI reads `.nvmrc` (Step 14).
- Locally, Node 26 is installed per user with **nvm**, and nvm's default is left at `system`,
  so other projects on the machine are unaffected.

## Consequences

- The project is supported for the longest possible period, and we can use the maintained
  `tsdown` bundler.
- Contributors need Node 26 (`nvm install && nvm use`). Commands and git hooks should run with
  Node 26 active.
- The full suite was re-run on a clean install under Node 26.14.0 and passed. The only new
  warning (a deprecated `@eslint/js` 10.0.0) was fixed by moving to 10.0.1.
