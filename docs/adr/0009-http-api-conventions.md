# 0009. HTTP API conventions: errors, request IDs, caching, health and security

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The BFF ([0002](0002-backend-for-frontend.md)) is consumed by our React client and potentially
by others. Operators need to trace failures, clients need errors they can handle
consistently, and the service must be safe to expose. These cross-cutting rules apply to every
route, so they are decided once.

## Decision

**Errors: RFC 9457 Problem Details for every error.**

- Every error response is `application/problem+json` with
  `{ type, title, status, detail?, instance, requestId }` and `Cache-Control: no-store`.
  That includes 404s, rate limiting and errors Fastify raises before routing (for example a
  malformed URL, via the `frameworkErrors` option).
- `type` is `about:blank` for generic HTTP errors, where the status code says it all (400 for
  a bad URL, 404, 429, 500), as RFC 9457 recommends. API-specific problems use relative URIs:
  `/problems/validation-error` (400), `/problems/upstream-unavailable` (502) and
  `/problems/upstream-timeout` (504). These are documented in the OpenAPI document rather than
  being dereferenceable pages.
- Unexpected errors, including non-Error values being thrown, become a generic 500. The real
  error is logged and never returned. Internal messages, codes (`FST_*`) and upstream details
  never reach clients.

**Request IDs.**

- An incoming `x-request-id` is reused if it matches `^[\w.:-]{1,128}$`, so nginx or a load
  balancer can set it. Otherwise a UUID is generated. Validating it prevents log injection,
  for example through a newline.
- It is returned on **every** response, included in error bodies and in every log line, and
  forwarded to the upstream.

**HTTP caching.**

- A successful `GET /api/v1/books` returns `Cache-Control: public, max-age=30` and an `ETag`.
  `If-None-Match` gets a `304`. Errors and health probes are `no-store`.

**Health probes.**

- `/health/live`: the process is running. It has no dependencies, so a restart is never
  triggered by the upstream.
- `/health/ready`: book data can be served. It's ready if data is already cached. Otherwise it
  tries a fetch, which warms the cache, and returns `503` if that fails. Once data is cached,
  readiness no longer depends on the upstream, so an upstream outage doesn't take every
  replica out of service while stale data can still be served
  ([0008](0008-in-memory-cache-with-stale-if-error.md)).

**Security.**

- `@fastify/helmet` defaults: CSP, HSTS, `nosniff`, frame and referrer policies, and no
  `x-powered-by`.
- CORS is **off** unless `CORS_ORIGIN` lists exact origins. Normally the browser uses the
  same-origin `/api` proxy.
- Per-IP rate limiting (default 100 requests per minute) also applies to unknown routes, so
  they can't be probed cheaply. Health probes are exempt. `TRUST_PROXY` makes the client IP
  the real one behind nginx.
- Query parameters are validated against the shared zod contract before the handler runs.

**Documentation:** an OpenAPI 3.1 document generated from the same zod schemas is served at
`/docs` (Swagger UI) and `/docs/json`. It can be turned off with `ENABLE_DOCS=false`.

## Consequences

- Clients handle every failure the same way, and users can quote a request ID that support
  can find in the logs.
- The problem `type` URIs can't be dereferenced. Serve documentation pages at `/problems/*`
  if external consumers need them.
- Rate-limit counters and readiness are per process, like the cache. A shared store would be
  needed at scale.
- Errors are logged at `error` level (5xx) or `info` level (4xx), so alerting can key off
  `level >= 50`.
