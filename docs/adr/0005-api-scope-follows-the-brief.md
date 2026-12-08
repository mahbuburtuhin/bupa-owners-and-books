# 0005. Limit the API to what the brief requires: Hardcover filter and titles only

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- The brief requires exactly two views: **all books** ("Get Books") and **hardcover books
  only** ("Hardcover only").
- The sample upstream data also contains `Paperback` and `Ebook` books.
- The UI only displays book **titles**.
- The first draft of the contract allowed `Hardcover`, `Paperback` and `Ebook` as filters, and
  returned `{ name, types[] }` per book. Neither is needed by the brief or the UI.

## Options considered

Filter parameter:

1. `?type=` restricted to `Hardcover`.
2. `?hardcoverOnly=true`, a boolean that mirrors the button. Simple, but it needs a new
   parameter for any future filter.
3. `?type=` accepting any string, with no validation. Unknown types silently return empty
   lists.
4. `?type=` accepting all three types seen in the sample data. That's speculative scope, and it
   hardcodes upstream data into our contract.

Book shape: `string` (title only) or `{ name, types[] }`.

## Decision

- `FILTER_BOOK_TYPES = ['Hardcover']`. `GET /api/v1/books?type=hardcover` is accepted in any
  letter case and normalised to `Hardcover`. Any other value returns **400** Problem Details.
- Book types are not hardcoded anywhere else. Without a filter, books of **any** type are
  returned, including types the upstream adds in future.
- Each category's `books` is a **plain array of unique, sorted titles** (`string[]`).
- Owner names and ages are not part of the response (data minimisation).

## Consequences

- The contract is the smallest one that meets the brief, so there is less to test, document
  and maintain.
- Strict validation turns client mistakes into a clear 400 rather than an empty list.
- Adding another filter means adding one value to `FILTER_BOOK_TYPES`, plus tests.
- A consumer that needs book formats would require a contract change. Adding a new field would
  be non-breaking.
- De-duplicating titles deliberately drops per-copy information (who owns which format).
