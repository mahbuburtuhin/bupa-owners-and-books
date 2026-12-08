# 0012. Manage server state with TanStack Query, and validate every response

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The client fetches one resource in two views ("Get Books" and "Hardcover only"). Even that
needs loading, error and retry states, request cancellation when the view changes, protection
against out-of-order responses, and caching, so switching back to a view doesn't refetch data
that's still fresh. The response must also match the shared contract
([0003](0003-monorepo-with-shared-contract.md)).

## Options considered

1. **`useEffect` + `fetch` + `useState`.** No dependency, but every concern above has to be
   hand-written and tested, and race conditions and StrictMode double effects are easy to get
   wrong.
2. **SWR.** Lighter, but has less control over retry predicates and cancellation.
3. **TanStack Query v5.** The de facto standard for server state in React, with caching,
   deduplication, `AbortSignal` cancellation, retry predicates, `skipToken` and good devtools.
4. **Redux Toolkit Query.** Only worth it if Redux is already in use, which it isn't.

## Decision

- Use **TanStack Query v5**. `useBooks(filter)` uses `queryKey: ['books', filter]`, and passes
  **`skipToken`** while `filter` is `null`, so nothing is requested before the user picks a view.
- `staleTime` is **30s**, matching the API's `Cache-Control: max-age=30`. Switching back to a
  view within 30s is instant. Choosing the view already shown calls `refetch()`, so
  "Get Books" always gets books.
- Retry **once**, and only network errors and 5xx. The BFF already retries the upstream three
  times ([0007](0007-upstream-resilience-policy.md)). 4xx responses and contract violations
  are never retried. Users always get a **Try again** button.
- `fetchBooks()` calls the same-origin `/api` path and **parses every 2xx body with
  `BooksResponseSchema`**. Every failure is normalised to an `ApiError`, of kind `http`,
  `network` or `invalid-response`, with the status and request ID. Only a Problem Details
  `title` from our BFF is shown to users verbatim. Anything else, such as a proxy's
  "Bad Gateway", gets generic copy, so users never see jargon.
- The headings come from the **data shown** (`filter.type` in the response), not from the
  button last pressed, so the headings and the lists always agree.
- If a refresh fails while data is shown, the data stays and a notice offers to try again.

## Consequences

- Loading, error, empty, retry and stale-refresh states are all handled with little code, and
  each is covered by a test using MSW.
- TanStack Query adds about 13 kB gzipped to the bundle.
- The query cache is per tab and in memory, which is appropriate for reference data.
- Tests create a fresh `QueryClient` each time, with `retryDelay: 0`, so retries are fast
  and no state leaks between tests.

## Notes

- 2026-12-08 (final review): zod v4 probes for `new Function` **when object schemas are
  created**, and the app's CSP (no eval) reported that as a violation on every page.
  `src/api/zodConfig.ts` sets `z.config({ jitless: true })` and is imported first in
  `booksApi.ts`, so it runs before `@bupa/shared` creates its schemas. An e2e test now runs
  the whole flow under the production CSP and fails on any violation.
- 2026-12-08 (final review): `useBooks` loads `booksApi` (and with it zod and the contract,
  about 30% of the JavaScript) with a dynamic `import()` on the first request. Nothing is
  fetched before the first click (A18), so none of it belongs on the critical path. The
  initial bundle went from 105 to 81 kB gzipped, and Lighthouse mobile performance from 74
  to 100 (Total Blocking Time from 1,630 to 80 ms).
