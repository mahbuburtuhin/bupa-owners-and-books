# Architecture Decision Records

Each significant decision is recorded in this folder, in the same commit as the change it
describes. See [0001](0001-record-architecture-decisions.md) for the process and
[template.md](template.md) for the format.

| ADR                                                      | Decision                                                                        | Status   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------- | -------- |
| [0001](0001-record-architecture-decisions.md)            | Record architecture decisions                                                   | Accepted |
| [0002](0002-backend-for-frontend.md)                     | Node.js + TypeScript backend-for-frontend in front of the Bupa API              | Accepted |
| [0003](0003-monorepo-with-shared-contract.md)            | npm workspaces monorepo with a shared zod contract                              | Accepted |
| [0004](0004-eslint-10-with-maintained-react-plugins.md)  | ESLint 10 with @eslint-react and jsx-a11y-x                                     | Accepted |
| [0005](0005-api-scope-follows-the-brief.md)              | API scope follows the brief: Hardcover filter, titles only                      | Accepted |
| [0006](0006-fastify-and-zod-for-the-bff.md)              | Fastify with zod for the BFF; configuration validated at boot                   | Accepted |
| [0007](0007-upstream-resilience-policy.md)               | Validate upstream responses strictly and retry transient failures               | Accepted |
| [0008](0008-in-memory-cache-with-stale-if-error.md)      | Cache upstream data in memory with request coalescing and stale-if-error        | Accepted |
| [0009](0009-http-api-conventions.md)                     | HTTP API conventions: errors, request IDs, caching, health and security         | Accepted |
| [0010](0010-target-node-26-lts.md)                       | Target Node.js 26 (Active LTS)                                                  | Accepted |
| [0011](0011-css-modules-with-design-tokens.md)           | CSS Modules and design tokens, with the breakpoint in one place                 | Accepted |
| [0012](0012-tanstack-query-for-server-state.md)          | Manage server state with TanStack Query and validate every response             | Accepted |
| [0013](0013-end-to-end-tests-against-a-stub-upstream.md) | Run end-to-end tests on production builds against a deterministic stub upstream | Accepted |
| [0014](0014-hardened-containers-behind-nginx.md)         | Two hardened containers, with nginx serving the SPA and proxying the API        | Accepted |
| [0015](0015-ci-pipeline-and-supply-chain-policy.md)      | Gate every change in CI, and treat dependencies as a supply-chain risk          | Accepted |

To add one, copy `template.md` to `NNNN-short-title.md` using the next number, fill it in, and
add a row above.
