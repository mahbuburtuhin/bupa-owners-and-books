# 0002. Use a Node.js + TypeScript backend-for-frontend in front of the Bupa API

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- The brief requires "a server side, to return data similar to the above, and a client side, to
  fetch the data from your server".
- We verified that the upstream `GET https://digitalcodingtest.bupa.com.au/api/v1/bookowners`
  sends **no CORS headers**, so a browser on another origin cannot call it directly.
- The upstream Swagger document declares **no response schema**. It is an external dependency
  we do not control, and it may be slow, unavailable or change shape.
- The upstream payload contains owner names and ages, which the UI does not need.

## Options considered

1. **The browser calls the upstream directly.** This is blocked by CORS, puts business rules in
   the browser, and doesn't meet the brief's server requirement.
2. **A thin pass-through proxy** that only solves CORS. Grouping, sorting and filtering would
   still live in the browser.
3. **A backend-for-frontend (BFF)** that owns the business rules and exposes an API shaped for
   this UI.

For the BFF's runtime, we compared **ASP.NET Core** (which the upstream uses) with **Node.js +
TypeScript**.

## Decision

We will build a **Node.js + TypeScript BFF** that:

- fetches the upstream server-to-server and validates the payload defensively
- applies the business rules (age category, Hardcover filter, de-duplication and sorting) and
  returns `GET /api/v1/books`
- adds resilience (timeouts, retries, caching) and consistent RFC 9457 errors

The browser only ever calls the BFF, through a **same-origin `/api` proxy** (the Vite dev
server locally, nginx in Docker). CORS is therefore not needed in normal deployments.

We chose Node.js + TypeScript over ASP.NET Core so that the client and server share one
language, one toolchain, and the same contract types (see [0003](0003-monorepo-with-shared-contract.md)).

## Consequences

- The business rules live in one place on the server, where they are easy to unit test.
- We own the API contract, so upstream changes can be absorbed in the BFF without touching the UI.
- Owner names and ages never reach the browser (data minimisation).
- It adds one more service to build, deploy and monitor, and one more network hop.
- The cache is per process. Scaling out to several replicas would need a shared cache.
