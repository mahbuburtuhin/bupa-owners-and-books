# 0007. Validate upstream responses strictly and retry transient failures

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

We sampled the live `GET https://digitalcodingtest.bupa.com.au/api/v1/bookowners` 30 times
(at about one request per second, with `Accept: application/json`). It is deliberately
unreliable:

| Response                                                                                                                     | Share |
| ---------------------------------------------------------------------------------------------------------------------------- | ----- |
| `200` with the full valid payload (641 bytes, identical every time)                                                          | ~65%  |
| `200` with an **empty body**, with `text/plain` or no content type                                                           | ~20%  |
| `429` with body `"Too many requests"` and **no `Retry-After`** header                                                        | ~10%  |
| `200` with a **partial, malformed** payload: 2 of the 5 owners, upper-case keys (`NAME`, `AGE`), books under `""` or `BOOKS` | ~7%   |

A partial payload is the dangerous case. If invalid records were skipped, every record would
be dropped, and the API would return "no books" as a **successful** response, which would then
be cached.

## Options considered

1. **Lenient:** skip invalid records and serve the rest. This silently presents incomplete data
   as complete.
2. **Normalise key casing, then validate:** `NAME` would be read as `name`. The 216-byte variant
   would then "validate", but it holds only 2 of the 5 owners.
3. **Strict:** use a payload only if every record is valid; otherwise treat the whole response
   as a transient failure and retry.

## Decision

We will validate **strictly** and **retry** transient failures (option 3):

| Outcome                                                                | Result                       | Retried |
| ---------------------------------------------------------------------- | ---------------------------- | ------- |
| Network error                                                          | `UpstreamError` → 502        | yes     |
| HTTP 408, 429, 500, 502, 503, 504                                      | `UpstreamError` → 502        | yes     |
| Any other non-2xx status (e.g. 404: misconfiguration)                  | `UpstreamError` → 502        | no      |
| 2xx with an empty body, invalid JSON, or any record failing validation | `UpstreamError` → 502        | yes     |
| No response or body within `UPSTREAM_TIMEOUT_MS` (5s)                  | `UpstreamTimeoutError` → 504 | no      |

- Retry with **exponential backoff and full jitter**: delay ceilings of 200ms, 400ms and 800ms,
  capped at 2s. Jitter spreads retries out instead of hitting a struggling upstream in sync.
  The upstream sends no `Retry-After`, so we don't parse it.
- `UPSTREAM_RETRIES` defaults to **3**, so up to 4 attempts. At the observed failure rate of
  about 35%, all four fail roughly 0.35⁴ ≈ **1.5%** of the time (2 retries would be about 4.3%).
- **Timeouts are not retried**, so the worst-case latency stays bounded at about one timeout
  plus the backoff. Without this, retries could stack timeouts into 20s or more.
- Validation errors are logged as issue **paths and messages only** (at most 5), never values,
  because a value could be personal data.
- The client reads the body as text, so an empty body is reported separately from invalid
  JSON. That makes the logs show exactly which failure mode occurred.

## Consequences

- We never present partial data as complete. A bad response costs a retry, not correctness.
- In a live run of 10 fetches, every fetch returned the full data set. One needed all 4
  attempts (empty, empty, partial, then valid). With 2 retries it would have failed.
- Retries add latency (typically under 1s) and extra upstream load. The cache (Step 6, ADR 0008)
  absorbs most of this, and serves stale data if every attempt fails.
- If the upstream permanently changes shape, every request fails with a 502 instead of
  serving garbage. That's loud and easy to alert on, which is the right failure mode for a
  contract break.
- Revisit if the upstream adds `Retry-After` or a published schema.
