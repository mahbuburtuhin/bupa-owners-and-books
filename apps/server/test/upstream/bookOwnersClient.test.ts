import { describe, expect, it, vi } from 'vitest';
import { UpstreamError, UpstreamTimeoutError } from '../../src/errors.js';
import type { Logger } from '../../src/lib/logger.js';
import {
  BookOwnersClient,
  type BookOwnersClientOptions,
} from '../../src/upstream/bookOwnersClient.js';
import { bookOwnersPayload } from '../fixtures/bookOwners.js';
import {
  emptyBody,
  partialPayloadEmptyBooksKey,
  partialPayloadUpperCaseKeys,
  tooManyRequestsBody,
} from '../fixtures/upstreamResponses.js';

const validBody = JSON.stringify(bookOwnersPayload);
const json = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

function createLogger() {
  return {
    debug: vi.fn<Logger['debug']>(),
    info: vi.fn<Logger['info']>(),
    warn: vi.fn<Logger['warn']>(),
    error: vi.fn<Logger['error']>(),
  } satisfies Logger;
}

/** A client whose fetch returns the given responses (or throws the given errors) in order. */
function clientReturning(
  responses: (Response | Error)[],
  options: Partial<BookOwnersClientOptions> = {},
) {
  const fetchFn = vi.fn<typeof fetch>(async () => {
    const next = responses.shift();
    if (!next) throw new Error('Unexpected extra fetch call');
    if (next instanceof Error) throw next;
    return next;
  });
  const client = new BookOwnersClient({
    baseUrl: 'https://upstream.test',
    timeoutMs: 1000,
    retries: 3,
    fetchFn,
    sleep: async () => {},
    ...options,
  });
  return { client, fetchFn };
}

async function fetchError(client: BookOwnersClient, log: Logger = createLogger()) {
  return client.fetchOwners({ log }).then(
    () => {
      throw new Error('Expected fetchOwners to reject');
    },
    (error: unknown) => error,
  );
}

describe('BookOwnersClient', () => {
  it('fetches, validates and returns the owners', async () => {
    const { client, fetchFn } = clientReturning([json(validBody)]);
    const owners = await client.fetchOwners({ log: createLogger() });

    expect(owners).toHaveLength(5);
    expect(owners[4]).toEqual({
      age: 17,
      books: [
        { name: 'Little Red Riding Hood', type: 'Hardcover' },
        { name: 'The Hobbit', type: 'Ebook' },
      ],
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(String(fetchFn.mock.calls[0]?.[0])).toBe('https://upstream.test/api/v1/bookowners');
  });

  it('asks for JSON and forwards the request ID', async () => {
    const { client, fetchFn } = clientReturning([json(validBody)]);
    await client.fetchOwners({ log: createLogger(), requestId: 'req-123' });

    const init = fetchFn.mock.calls[0]?.[1];
    expect(init?.headers).toEqual({ accept: 'application/json', 'x-request-id': 'req-123' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('omits the request ID header when there is none', async () => {
    const { client, fetchFn } = clientReturning([json(validBody)]);
    await client.fetchOwners({ log: createLogger() });
    expect(fetchFn.mock.calls[0]?.[1]?.headers).toEqual({ accept: 'application/json' });
  });

  it('logs each upstream response with status, size, duration and attempt', async () => {
    const log = createLogger();
    const { client } = clientReturning([text(emptyBody), json(validBody)]);
    await client.fetchOwners({ log });

    expect(log.info).toHaveBeenCalledTimes(2);
    expect(log.info).toHaveBeenLastCalledWith(
      expect.objectContaining({
        upstream: 'https://upstream.test/api/v1/bookowners',
        status: 200,
        bodyLength: validBody.length,
        durationMs: expect.any(Number),
        attempt: 1,
      }),
      'Upstream response',
    );
  });

  describe('recovers from the failure modes observed on the live upstream', () => {
    it.each([
      ['an empty 200 body', text(emptyBody)],
      ['a 200 with no content type and no body', new Response('', { status: 200 })],
      ['a 429 Too Many Requests', json(tooManyRequestsBody, 429)],
      ['a partial payload with books under an empty key', json(partialPayloadEmptyBooksKey)],
      ['a partial payload with upper-case keys', json(partialPayloadUpperCaseKeys)],
    ])('retries after %s', async (_case, failure) => {
      const log = createLogger();
      const { client, fetchFn } = clientReturning([failure, json(validBody)]);

      await expect(client.fetchOwners({ log })).resolves.toHaveLength(5);
      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(log.warn).toHaveBeenCalledWith(
        expect.objectContaining({ err: expect.any(UpstreamError), retry: 1 }),
        'Retrying upstream request',
      );
    });
  });

  it.each([
    ['a network error', new TypeError('fetch failed')],
    ['HTTP 500', json('{}', 500)],
    ['HTTP 502', json('{}', 502)],
    ['HTTP 503', json('{}', 503)],
    ['HTTP 504', json('{}', 504)],
    ['HTTP 408', json('{}', 408)],
    ['invalid JSON', json('[{"age": 1,')],
  ])('retries %s', async (_case, failure) => {
    const { client, fetchFn } = clientReturning([failure, json(validBody)]);
    await expect(client.fetchOwners({ log: createLogger() })).resolves.toHaveLength(5);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['HTTP 400', 400],
    ['HTTP 401', 401],
    ['HTTP 403', 403],
    ['HTTP 404', 404],
  ])('does not retry %s', async (_case, status) => {
    const { client, fetchFn } = clientReturning([json('{}', status)]);
    const error = await fetchError(client);

    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).retryable).toBe(false);
    expect((error as UpstreamError).message).toBe(`Upstream responded with HTTP ${status}`);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('gives up after the configured retries with the last failure', async () => {
    const { client, fetchFn } = clientReturning(
      [text(emptyBody), json(tooManyRequestsBody, 429), text(emptyBody), json('{}', 503)],
      { retries: 3 },
    );
    const error = await fetchError(client);

    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).message).toBe('Upstream responded with HTTP 503');
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });

  it('wraps network errors, keeping the cause', async () => {
    const cause = new TypeError('fetch failed');
    const { client } = clientReturning([cause], { retries: 0 });
    const error = await fetchError(client);

    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).cause).toBe(cause);
  });

  it('reports an empty body distinctly from invalid JSON', async () => {
    const empty = await fetchError(clientReturning([text('  ')], { retries: 0 }).client);
    const invalid = await fetchError(clientReturning([json('{')], { retries: 0 }).client);

    expect((empty as Error).message).toBe('Upstream returned an empty body');
    expect((invalid as Error).message).toBe('Upstream returned invalid JSON');
  });

  it('times out a slow upstream without retrying', async () => {
    const fetchFn = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const client = new BookOwnersClient({
      baseUrl: 'https://upstream.test',
      timeoutMs: 20,
      retries: 3,
      fetchFn,
      sleep: async () => {},
    });
    const error = await fetchError(client);

    expect(error).toBeInstanceOf(UpstreamTimeoutError);
    expect((error as UpstreamTimeoutError).statusCode).toBe(504);
    expect((error as UpstreamTimeoutError).message).toBe('Upstream did not respond within 20ms');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('times out when the body stalls after the headers arrive', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (_url, init) => {
      const body = new ReadableStream({
        start(controller) {
          init?.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
        },
      });
      return new Response(body, { status: 200 });
    });
    const client = new BookOwnersClient({
      baseUrl: 'https://upstream.test',
      timeoutMs: 20,
      retries: 3,
      fetchFn,
    });

    await expect(fetchError(client)).resolves.toBeInstanceOf(UpstreamTimeoutError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('uses the global fetch by default', async () => {
    const globalFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(validBody));
    const client = new BookOwnersClient({
      baseUrl: 'https://upstream.test',
      timeoutMs: 1000,
      retries: 0,
    });

    await expect(client.fetchOwners({ log: createLogger() })).resolves.toHaveLength(5);
    expect(globalFetch).toHaveBeenCalledTimes(1);
  });

  it('passes an injected random source to the backoff', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { client } = clientReturning([text(emptyBody), json(validBody)], {
      sleep,
      random: () => 0.5,
    });
    await client.fetchOwners({ log: createLogger() });
    expect(sleep).toHaveBeenCalledWith(100);
  });
});
