# 0006. Use Fastify with zod for the BFF, with configuration validated at boot

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The BFF ([0002](0002-backend-for-frontend.md)) needs request validation, an OpenAPI document,
structured logging with request IDs, security middleware (headers, CORS, rate limiting) and
fast, network-free tests. Its contract is already defined with zod
([0003](0003-monorepo-with-shared-contract.md)), and it is configured through environment
variables, which are untyped strings.

## Options considered

1. **Express 5.** The most widely used, but it has no built-in schema validation, serialisation
   or logging, so each needs separate middleware, and its typings live in `@types`.
2. **NestJS.** Batteries included (dependency injection, decorators, modules), but heavyweight
   and opinionated for a single endpoint.
3. **Hono.** Modern and runs on many runtimes, but has a smaller ecosystem of official
   Node-specific plugins (rate limiting, Swagger UI).
4. **Fastify 5.** Schema-first routes, built-in pino logging with request IDs, `inject()` for
   in-process HTTP tests, plugin encapsulation, and **official** plugins for helmet, CORS, rate
   limiting, ETag and Swagger.

For validation: Fastify's native JSON Schema/TypeBox, joi, class-validator or **zod**.

## Decision

- We will use **Fastify 5** with **`fastify-type-provider-zod`**, so route schemas are zod
  schemas from `@bupa/shared`. They validate requests, serialise responses and generate
  OpenAPI from a single definition.
- **zod is the only schema library on the server**: for the API contract, the upstream payload
  parsing (Step 5) and the configuration.
- **Configuration fails fast.** `loadConfig()` parses `process.env` once at startup into a
  typed, frozen `Config` object, and throws a `ConfigError` listing **every** invalid variable.
  It never echoes their values, because a value could be a secret. Empty strings count as
  unset, so defaults apply. The rest of the code receives `Config` and never reads
  `process.env`.
- `.env` files are loaded by Node's built-in `--env-file-if-exists` flag, so `dotenv` isn't
  needed.

## Consequences

- There is one schema language across the contract, the upstream, the config and the docs.
- Misconfiguration stops the process at deploy time, with a message listing every problem,
  instead of failing on the first request.
- Code that takes `Config` as a parameter is easy to test: just pass a plain object.
- zod validation is slower than Fastify's AJV-compiled JSON Schema. That doesn't matter at this
  scale, but revisit it for very high-throughput endpoints.
- We depend on a community type provider. It is pinned to a major version, widely used, and
  TypeBox is a known fallback.
