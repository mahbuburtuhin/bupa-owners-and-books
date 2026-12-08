import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { allBooks, hardcoverBooks, upstreamUnavailable } from '../test/fixtures';
import { BOOKS_URL, requests, server } from '../test/server';
import { ApiError } from './ApiError';
import { booksUrl, fetchBooks } from './booksApi';

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => {
      throw new Error('Expected the request to fail');
    },
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw error;
  return error;
}

describe('zod configuration', () => {
  it('parses without JIT, so the CSP (no eval) is never probed', () => {
    expect(z.config().jitless).toBe(true);
  });
});

describe('booksUrl', () => {
  it('uses the same-origin API path, adding the filter only for hardcover', () => {
    expect(booksUrl('all').href).toBe(`${window.location.origin}/api/v1/books`);
    expect(booksUrl('hardcover').href).toBe(
      `${window.location.origin}/api/v1/books?type=Hardcover`,
    );
  });
});

describe('fetchBooks', () => {
  it('returns the validated response for each view', async () => {
    await expect(fetchBooks('all')).resolves.toEqual(allBooks);
    await expect(fetchBooks('hardcover')).resolves.toEqual(hardcoverBooks);
    expect(requests.map((url) => url.search)).toEqual(['', '?type=Hardcover']);
  });

  it('turns a problem response into an ApiError with its title, status and request ID', async () => {
    server.use(http.get(BOOKS_URL, () => HttpResponse.json(upstreamUnavailable, { status: 502 })));
    const error = await rejection(fetchBooks('all'));

    expect(error).toMatchObject({
      kind: 'http',
      status: 502,
      title: 'Book data is temporarily unavailable',
      message: 'HTTP 502: Book data is temporarily unavailable',
      requestId: 'req-502-abc',
      retryable: true,
    });
  });

  it('keeps the status text out of the title, and uses the header request ID, for a non-problem error', async () => {
    server.use(
      http.get(
        BOOKS_URL,
        () =>
          new HttpResponse('<html>Bad gateway</html>', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'x-request-id': 'req-from-header' },
          }),
      ),
    );
    const error = await rejection(fetchBooks('all'));
    expect(error).toMatchObject({
      kind: 'http',
      status: 503,
      title: undefined,
      message: 'HTTP 503 Service Unavailable',
      requestId: 'req-from-header',
    });
  });

  it('uses the status code when there is no status text (as over HTTP/2)', async () => {
    // MSW always fills in a reason phrase, so use a native Response for this case.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 500, statusText: '' }),
    );
    expect((await rejection(fetchBooks('all'))).message).toBe('HTTP 500');
  });

  it('marks client errors as not retryable', async () => {
    server.use(http.get(BOOKS_URL, () => HttpResponse.json({}, { status: 400 })));
    expect((await rejection(fetchBooks('all'))).retryable).toBe(false);
  });

  it('reports a network failure', async () => {
    server.use(http.get(BOOKS_URL, () => HttpResponse.error()));
    const error = await rejection(fetchBooks('all'));
    expect(error).toMatchObject({ kind: 'network', status: undefined, retryable: true });
  });

  it.each([
    ['a body that breaks the contract', () => HttpResponse.json({ categories: 'nope' })],
    ['a body that is not JSON', () => new HttpResponse('<html>', { status: 200 })],
  ])('rejects %s', async (_case, resolver) => {
    server.use(http.get(BOOKS_URL, resolver));
    const error = await rejection(fetchBooks('all'));
    expect(error).toMatchObject({ kind: 'invalid-response', retryable: false });
  });

  it('rethrows an abort so callers can tell it apart from a failure', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(fetchBooks('all', controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
