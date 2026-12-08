import { z } from 'zod';
import type { BookOwner } from '../domain/books.js';
import { UpstreamError } from '../errors.js';

/*
 * The upstream Swagger document declares no response schema, and the live API intermittently
 * returns malformed, partial payloads (e.g. upper-case keys and only some of the owners).
 * Validation is therefore strict: the payload is used only if every record is valid.
 * Otherwise the whole response is rejected as a retryable failure, because serving the valid
 * subset would silently present incomplete data as complete (ADR 0007).
 */

const UpstreamBookSchema = z.object({
  name: z.string().trim().min(1),
  type: z.string().trim().min(1),
});

const UpstreamOwnerSchema = z.object({
  age: z.number().int().nonnegative(),
  // `null` is how .NET serialises an empty collection, so it means "no books". A missing
  // key is malformed (the partial payloads put the books under "" or "BOOKS").
  books: z.array(UpstreamBookSchema).nullable(),
  // Other fields (including the owner's name) are not needed and are dropped.
});

const UpstreamPayloadSchema = z.array(UpstreamOwnerSchema);

/** Issues are summarised by path and message only: never values, which may be personal data. */
const MAX_REPORTED_ISSUES = 5;

export function parseBookOwners(payload: unknown): BookOwner[] {
  const result = UpstreamPayloadSchema.safeParse(payload);
  if (!result.success) {
    const details = result.error.issues
      .slice(0, MAX_REPORTED_ISSUES)
      .map(
        (issue) => `${issue.path.length > 0 ? issue.path.join('.') : '(root)'}: ${issue.message}`,
      );
    throw new UpstreamError(
      `Upstream payload failed validation (${result.error.issues.length} issue(s))`,
      { retryable: true, details },
    );
  }

  return result.data.map((owner) => ({ age: owner.age, books: owner.books ?? [] }));
}
