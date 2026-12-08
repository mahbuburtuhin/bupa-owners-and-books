/**
 * Responses captured from the live upstream on 2026-12-08 while sampling
 * `GET /api/v1/bookowners` (30 requests). Kept verbatim so the tests exercise the real
 * failure modes, not imagined ones. Valid responses are in `bookOwners.ts`.
 */

/** 200 with no body (about 20% of responses), with `text/plain` or no content type. */
export const emptyBody = '';

/** 429 body (about 10% of responses). No `Retry-After` header was sent. */
export const tooManyRequestsBody = '"Too many requests"';

/** 200, 206 bytes: partial (2 of 5 owners), upper-case keys, books under an empty key. */
export const partialPayloadEmptyBooksKey =
  '[{"NAME":"Charles","AGE":17,"":[{"NAME":"Little Red Riding Hood","TYPE":"Hardcover"},{"NAME":"The Hobbit","TYPE":"Ebook"}]},{"NAME":"William","AGE":15,"":[{"NAME":"Great Expectations","TYPE":"Hardcover"}]}]';

/** 200, 216 bytes: partial (2 of 5 owners), upper-case owner keys, books under "BOOKS". */
export const partialPayloadUpperCaseKeys =
  '[{"NAME":"Charles","AGE":17,"BOOKS":[{"name":"Little Red Riding Hood","type":"Hardcover"},{"name":"The Hobbit","type":"Ebook"}]},{"NAME":"William","AGE":15,"BOOKS":[{"name":"Great Expectations","type":"Hardcover"}]}]';
