// Must stay the first import: it configures zod before the shared schemas are created.
import './zodConfig';
import { BooksResponseSchema, ProblemDetailsSchema, type BooksResponse } from '@bupa/shared';
import { ApiError } from './ApiError';

/** The two views in the brief: "Get Books" and "Hardcover only". */
export type BooksFilter = 'all' | 'hardcover';

/** Same-origin path; the dev server and nginx proxy it to the BFF (ADR 0002). */
const BOOKS_PATH = '/api/v1/books';

export function booksUrl(filter: BooksFilter): URL {
  const url = new URL(BOOKS_PATH, window.location.origin);
  if (filter === 'hardcover') url.searchParams.set('type', 'Hardcover');
  return url;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Fetches books for a view and validates the response against the shared contract, so a
 * mismatch surfaces as an error instead of rendering incorrect data.
 *
 * @throws ApiError for HTTP errors, network failures and invalid responses. An aborted
 *   request rethrows the abort error, so TanStack Query can treat it as a cancellation.
 */
export async function fetchBooks(
  filter: BooksFilter,
  signal?: AbortSignal,
): Promise<BooksResponse> {
  let response: Response;
  try {
    response = await fetch(booksUrl(filter), { headers: { accept: 'application/json' }, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('network', 'Network request failed', { cause: error });
  }

  const headerRequestId = response.headers.get('x-request-id') ?? undefined;
  const body = await readJson(response);

  if (!response.ok) {
    // Only our BFF's Problem Details carry a user-facing title. Anything else (e.g. a proxy
    // error page) keeps its raw status text in the technical message only.
    const problem = ProblemDetailsSchema.safeParse(body);
    const title = problem.success ? problem.data.title : undefined;
    const statusText = response.statusText ? ` ${response.statusText}` : '';
    throw new ApiError('http', `HTTP ${response.status}${title ? `: ${title}` : statusText}`, {
      status: response.status,
      title,
      requestId: (problem.success ? problem.data.requestId : undefined) ?? headerRequestId,
    });
  }

  const parsed = BooksResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError('invalid-response', 'Unexpected response from the server', {
      status: response.status,
      requestId: headerRequestId,
      cause: parsed.error,
    });
  }
  return parsed.data;
}
