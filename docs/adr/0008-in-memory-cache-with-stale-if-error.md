# 0008. Cache upstream data in memory, with request coalescing and stale-if-error

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- About 35% of upstream requests fail ([ADR 0007](0007-upstream-resilience-policy.md)). Even
  with 3 retries, about 1.5% of fetches fail outright, and retries add latency.
- The upstream rate-limits (`429`), so every request we avoid sending helps.
- The data is a small list of book owners (641 bytes) that changed in none of our samples.
  It's reference data, not a live feed.
- "Get Books" and "Hardcover only" both use the same upstream data, filtered differently.

## Options considered

1. **No cache.** Every page load pays the upstream's failure rate and latency.
2. **An HTTP cache in front of the upstream** (nginx `proxy_cache` or a CDN). This adds
   infrastructure, and the cache would sit outside the code that validates responses, so it
   could cache a malformed `200`.
3. **An external shared cache (Redis).** Consistent across replicas, but it's another service
   to run for a single 641-byte payload.
4. **An in-process, read-through cache** of the **validated** owners.

## Decision

We will use an in-process read-through cache, `CachedBookOwnersSource`. It's a decorator that
implements the same `BookOwnersSource` interface as the upstream client, so the route doesn't
know whether a cache is present.

- **TTL: `CACHE_TTL_MS` = 60s.** Within it, requests are served from memory.
- **Request coalescing.** Concurrent misses share one in-flight refresh, so a burst of
  requests costs one upstream fetch (with its retries), not one each.
- **Stale-if-error: `CACHE_MAX_STALE_MS` = 1h.** If a refresh fails and the last good data
  expired at most an hour ago, it's served and a warning is logged. Later requests keep
  trying to refresh, and the first success starts a new TTL.
- **Only validated data is cached.** Strict validation runs first, so a partial or malformed
  response can never be cached.
- Both filters are computed from the same cached owners. Grouping and sorting a handful of
  records is cheap, so caching the computed responses isn't worth it.

## Consequences

- After the first successful fetch, the upstream's failure rate is invisible to users for up
  to an hour of upstream outage.
- Upstream load is at most about one refresh per minute per server process, plus retries.
- Data can be up to 60s old normally, and up to 1h old during an outage (assumption A13).
- Each replica has its own cache, so replicas may briefly disagree. Switch to Redis if that
  matters or if there are many replicas.
- A coalesced refresh logs under the request that started it, so other waiting requests
  won't show the upstream attempts in their own logs.
- During a long outage, every request after expiry still triggers a refresh attempt.
  Rate limiting (Step 7) bounds this. Revisit with a failure cooldown or circuit breaker, or
  with stale-while-revalidate to hide refresh latency, if traffic grows.
