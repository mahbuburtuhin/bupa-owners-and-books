import { Writable } from 'node:stream';
import { BooksResponseSchema, ProblemDetailsSchema } from '@bupa/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp, resolveRequestId, type App } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import type { BookOwner } from '../src/domain/books.js';
import { UpstreamError, UpstreamTimeoutError } from '../src/errors.js';
import type { BookOwnersSource } from '../src/upstream/bookOwnersClient.js';
import { parseBookOwners } from '../src/upstream/parseBookOwners.js';
import {
  bookOwnersPayload,
  expectedAllBooks,
  expectedHardcoverBooks,
} from './fixtures/bookOwners.js';

const owners: readonly BookOwner[] = parseBookOwners(bookOwnersPayload);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface TestAppOptions {
  env?: Record<string, string>;
  fetchOwners?: BookOwnersSource['fetchOwners'];
  hasData?: boolean;
  /** Capture JSON log lines instead of discarding them. */
  captureLogs?: boolean;
}

let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function createApp({
  env = {},
  fetchOwners = vi.fn(async () => owners),
  hasData = false,
  captureLogs = false,
}: TestAppOptions = {}) {
  const logs: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      logs.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      done();
    },
  });
  const booksSource = { fetchOwners: vi.fn(fetchOwners), hasData };
  app = await buildApp({
    config: loadConfig({ NODE_ENV: 'test', ...env }),
    booksSource,
    logger: captureLogs ? { level: 'info', stream } : false,
  });
  return { app, booksSource, logs };
}

/** Asserts the response is RFC 9457 Problem Details and returns the parsed body. */
function expectProblem(response: Awaited<ReturnType<App['inject']>>, status: number, type: string) {
  expect(response.statusCode).toBe(status);
  expect(response.headers['content-type']).toBe('application/problem+json; charset=utf-8');
  expect(response.headers['cache-control']).toBe('no-store');
  const problem = ProblemDetailsSchema.parse(response.json());
  expect(problem).toMatchObject({ status, type, requestId: response.headers['x-request-id'] });
  return problem;
}

describe('GET /api/v1/books', () => {
  it('returns all books grouped and sorted (Get Books)', async () => {
    const { app } = await createApp();
    const response = await app.inject({ url: '/api/v1/books' });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(response.json()).toEqual({ categories: expectedAllBooks, filter: { type: null } });
    expect(BooksResponseSchema.safeParse(response.json()).success).toBe(true);
  });

  it.each(['Hardcover', 'hardcover', 'HARDCOVER'])(
    'returns hardcover books only for type=%s',
    async (type) => {
      const { app } = await createApp();
      const response = await app.inject({ url: '/api/v1/books', query: { type } });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        categories: expectedHardcoverBooks,
        filter: { type: 'Hardcover' },
      });
    },
  );

  it('passes the request logger and ID to the books source', async () => {
    const { app, booksSource } = await createApp();
    await app.inject({ url: '/api/v1/books', headers: { 'x-request-id': 'abc-123' } });

    expect(booksSource.fetchOwners).toHaveBeenCalledWith({
      log: expect.objectContaining({ info: expect.any(Function) }),
      requestId: 'abc-123',
    });
  });

  it('is cacheable briefly and supports conditional requests', async () => {
    const { app } = await createApp();
    const first = await app.inject({ url: '/api/v1/books' });
    expect(first.headers['cache-control']).toBe('public, max-age=30');
    expect(first.headers.etag).toBeTruthy();

    const second = await app.inject({
      url: '/api/v1/books',
      headers: { 'if-none-match': String(first.headers.etag) },
    });
    expect(second.statusCode).toBe(304);
    expect(second.body).toBe('');
  });

  it.each(['Paperback', 'Ebook', 'foo', ''])('rejects type=%j with a 400 problem', async (type) => {
    const { app, booksSource } = await createApp();
    const response = await app.inject({ url: '/api/v1/books', query: { type } });

    const problem = expectProblem(response, 400, '/problems/validation-error');
    expect(problem.title).toBe('Invalid request');
    expect(problem.detail).toMatch(/^querystring\/type: /);
    expect(problem.instance).toBe(`/api/v1/books?type=${type}`);
    expect(booksSource.fetchOwners).not.toHaveBeenCalled();
  });

  it('maps an upstream failure to 502 without leaking internals', async () => {
    const { app } = await createApp({
      fetchOwners: async () => {
        throw new UpstreamError('Upstream responded with HTTP 503', { retryable: true });
      },
    });
    const response = await app.inject({ url: '/api/v1/books' });

    const problem = expectProblem(response, 502, '/problems/upstream-unavailable');
    expect(problem.title).toBe('Book data is temporarily unavailable');
    expect(response.body).not.toContain('HTTP 503');
  });

  it('maps an upstream timeout to 504', async () => {
    const { app } = await createApp({
      fetchOwners: async () => {
        throw new UpstreamTimeoutError('Upstream did not respond within 5000ms');
      },
    });
    const response = await app.inject({ url: '/api/v1/books' });

    expect(expectProblem(response, 504, '/problems/upstream-timeout').title).toBe(
      'Book data source timed out',
    );
  });

  it('maps an unexpected error to a generic 500 and logs the real error', async () => {
    const { app, logs } = await createApp({
      captureLogs: true,
      fetchOwners: async () => {
        throw new Error('database password is hunter2');
      },
    });
    const response = await app.inject({ url: '/api/v1/books' });

    const problem = expectProblem(response, 500, 'about:blank');
    expect(problem.title).toBe('Internal Server Error');
    expect(response.body).not.toContain('hunter2');
    expect(logs).toContainEqual(
      expect.objectContaining({
        level: 50,
        msg: 'Unexpected error',
        err: expect.objectContaining({ message: 'database password is hunter2' }),
      }),
    );
  });

  it.each([
    ['a thrown non-Error value', 'boom'],
    ['an unknown error claiming a 5xx status', Object.assign(new Error('x'), { statusCode: 503 })],
    ['a non-numeric statusCode', Object.assign(new Error('x'), { statusCode: '400' })],
  ])('treats %s as a generic 500', async (_case, thrown) => {
    const { app } = await createApp({
      fetchOwners: async () => {
        throw thrown;
      },
    });
    const response = await app.inject({ url: '/api/v1/books' });
    expectProblem(response, 500, 'about:blank');
    expect(response.body).not.toMatch(/boom|operator|FST_/);
  });

  it('passes through client error statuses, with a generic title when non-standard', async () => {
    const { app } = await createApp({
      fetchOwners: async () => {
        throw Object.assign(new Error('client closed request'), { statusCode: 499 });
      },
    });
    const problem = expectProblem(await app.inject({ url: '/api/v1/books' }), 499, 'about:blank');
    expect(problem.title).toBe('Error');
  });

  it('returns a 500 when the response would break the contract', async () => {
    const { app } = await createApp({
      fetchOwners: async () => [{ age: 30, books: [{ name: '   ', type: 'Hardcover' }] }],
    });
    const response = await app.inject({ url: '/api/v1/books' });
    expectProblem(response, 500, 'about:blank');
  });
});

describe('buildApp', () => {
  it('logs JSON at the configured level by default', async () => {
    app = await buildApp({
      config: loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }),
      booksSource: { fetchOwners: async () => owners, hasData: true },
    });
    expect(app.log.level).toBe('silent');
  });
});

describe('request IDs', () => {
  it('echoes a well-formed incoming x-request-id', async () => {
    const { app } = await createApp();
    const response = await app.inject({
      url: '/health/live',
      headers: { 'x-request-id': 'nginx-7f3a.1' },
    });
    expect(response.headers['x-request-id']).toBe('nginx-7f3a.1');
  });

  it('generates a UUID when none is sent', async () => {
    const { app } = await createApp();
    const response = await app.inject({ url: '/health/live' });
    expect(response.headers['x-request-id']).toMatch(UUID);
  });

  it.each([
    ['too long', 'a'.repeat(129)],
    ['containing spaces', 'a b'],
    ['containing a newline (log injection)', 'abc\nlevel=error'],
    ['empty', ''],
  ])('replaces an incoming ID that is %s', (_case, header) => {
    expect(resolveRequestId(header)).toMatch(UUID);
  });

  it('replaces a repeated header', () => {
    expect(resolveRequestId(['a', 'b'])).toMatch(UUID);
  });

  it('includes the request ID on error responses', async () => {
    const { app } = await createApp();
    const response = await app.inject({
      url: '/nope',
      headers: { 'x-request-id': 'trace-me' },
    });
    expect(response.headers['x-request-id']).toBe('trace-me');
    expect(response.json()).toMatchObject({ requestId: 'trace-me' });
  });
});

describe('unknown routes', () => {
  it('returns a 404 problem', async () => {
    const { app } = await createApp();
    const response = await app.inject({ url: '/api/v1/authors?x=1' });

    const problem = expectProblem(response, 404, 'about:blank');
    expect(problem).toMatchObject({
      title: 'Not Found',
      detail: 'No route for GET /api/v1/authors',
      instance: '/api/v1/authors?x=1',
    });
  });

  it('rejects methods the API does not support', async () => {
    const { app } = await createApp();
    const response = await app.inject({ method: 'DELETE', url: '/api/v1/books' });
    expectProblem(response, 404, 'about:blank');
  });

  it('turns a malformed URL into a 400 problem', async () => {
    const { app } = await createApp();
    const response = await app.inject({
      url: '/api/v1/books%',
      headers: { 'x-request-id': 'bad-url-1' },
    });

    const problem = expectProblem(response, 400, 'about:blank');
    expect(problem).toMatchObject({ title: 'Bad Request', requestId: 'bad-url-1' });
    expect(response.body).not.toContain('FST_ERR');
  });
});

describe('health probes', () => {
  it('reports liveness', async () => {
    const { app } = await createApp();
    const response = await app.inject({ url: '/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('is ready without calling the upstream once data is cached', async () => {
    const { app, booksSource } = await createApp({ hasData: true });
    const response = await app.inject({ url: '/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ready' });
    expect(booksSource.fetchOwners).not.toHaveBeenCalled();
  });

  it('warms the cache before reporting ready', async () => {
    const { app, booksSource } = await createApp({ hasData: false });
    const response = await app.inject({ url: '/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(booksSource.fetchOwners).toHaveBeenCalledTimes(1);
  });

  it('is unavailable while the upstream cannot be reached and nothing is cached', async () => {
    const { app } = await createApp({
      fetchOwners: async () => {
        throw new UpstreamError('down', { retryable: true });
      },
    });
    const response = await app.inject({ url: '/health/ready' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'unavailable' });
    expect(response.headers['cache-control']).toBe('no-store');
  });
});

describe('security', () => {
  it('sets security headers', async () => {
    const { app } = await createApp();
    const response = await app.inject({ url: '/api/v1/books' });
    expect(response.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
      'strict-transport-security': expect.stringContaining('max-age='),
      'content-security-policy': expect.stringContaining("default-src 'self'"),
    });
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('sends no CORS headers when no origins are configured', async () => {
    const { app } = await createApp();
    const response = await app.inject({
      url: '/api/v1/books',
      headers: { origin: 'https://evil.example' },
    });
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows only the configured CORS origins', async () => {
    const { app } = await createApp({ env: { CORS_ORIGIN: 'http://localhost:5173' } });
    const allowed = await app.inject({
      url: '/api/v1/books',
      headers: { origin: 'http://localhost:5173' },
    });
    const denied = await app.inject({
      url: '/api/v1/books',
      headers: { origin: 'https://evil.example' },
    });
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-expose-headers']).toBe('x-request-id');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rate-limits clients with a 429 problem and Retry-After', async () => {
    const { app } = await createApp({ env: { RATE_LIMIT_MAX: '2' } });
    await app.inject({ url: '/api/v1/books' });
    await app.inject({ url: '/api/v1/books' });
    const limited = await app.inject({ url: '/api/v1/books' });

    expectProblem(limited, 429, 'about:blank');
    expect(limited.headers['retry-after']).toBeTruthy();
  });

  it('rate-limits unknown routes too', async () => {
    const { app } = await createApp({ env: { RATE_LIMIT_MAX: '1' } });
    await app.inject({ url: '/nope' });
    expectProblem(await app.inject({ url: '/nope' }), 429, 'about:blank');
  });

  it('never rate-limits health probes', async () => {
    const { app } = await createApp({ env: { RATE_LIMIT_MAX: '1' } });
    const statuses = [];
    for (let i = 0; i < 5; i++) {
      statuses.push((await app.inject({ url: '/health/live' })).statusCode);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200]);
  });
});

describe('API documentation', () => {
  it('publishes an OpenAPI 3.1 document generated from the shared contract', async () => {
    const { app } = await createApp();
    const response = await app.inject({ url: '/docs/json' });
    expect(response.statusCode).toBe(200);

    const spec = response.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.components.schemas)).toEqual(
      expect.arrayContaining(['BooksResponse', 'BookCategory', 'ProblemDetails']),
    );

    const getBooks = spec.paths['/api/v1/books'].get;
    expect(getBooks.operationId).toBe('getBooks');
    expect(getBooks.parameters).toContainEqual(
      expect.objectContaining({ in: 'query', name: 'type', required: false }),
    );
    expect(getBooks.responses['502'].content).toHaveProperty('application/problem+json');
  });

  it('serves Swagger UI', async () => {
    const { app } = await createApp();
    const response = await app.inject({ url: '/docs/' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
  });

  it('lets Swagger UI apply its inline styles, but never inline scripts', async () => {
    const { app } = await createApp();
    const csp = String((await app.inject({ url: '/docs/' })).headers['content-security-policy']);
    expect(csp).toContain("style-src 'self' https: 'unsafe-inline'");
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('keeps the strict CSP on the API itself', async () => {
    const { app } = await createApp();
    const csp = String(
      (await app.inject({ url: '/api/v1/books' })).headers['content-security-policy'],
    );
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('can be disabled', async () => {
    const { app } = await createApp({ env: { ENABLE_DOCS: 'false' } });
    expect((await app.inject({ url: '/docs/json' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/v1/books' })).statusCode).toBe(200);
  });
});
