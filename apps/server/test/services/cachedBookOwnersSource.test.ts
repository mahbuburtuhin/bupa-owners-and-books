import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BookOwner } from '../../src/domain/books.js';
import { UpstreamError } from '../../src/errors.js';
import type { Logger } from '../../src/lib/logger.js';
import { CachedBookOwnersSource } from '../../src/services/cachedBookOwnersSource.js';
import type { BookOwnersSource, FetchContext } from '../../src/upstream/bookOwnersClient.js';

const TTL = 60_000;
const MAX_STALE = 3_600_000;

const ownersV1: readonly BookOwner[] = [{ age: 30, books: [{ name: 'Emma', type: 'Hardcover' }] }];
const ownersV2: readonly BookOwner[] = [{ age: 10, books: [{ name: 'Matilda', type: 'Ebook' }] }];
const outage = new UpstreamError('Upstream responded with HTTP 503', { retryable: true });

function createLogger() {
  return {
    debug: vi.fn<Logger['debug']>(),
    info: vi.fn<Logger['info']>(),
    warn: vi.fn<Logger['warn']>(),
    error: vi.fn<Logger['error']>(),
  } satisfies Logger;
}

function setup({ ttlMs = TTL, maxStaleMs = MAX_STALE } = {}) {
  let time = 1_000_000;
  const clock = {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
  const fetchOwners = vi.fn<BookOwnersSource['fetchOwners']>();
  const cache = new CachedBookOwnersSource({ fetchOwners }, { ttlMs, maxStaleMs, now: clock.now });
  const log = createLogger();
  const context: FetchContext = { log, requestId: 'req-1' };
  return { cache, fetchOwners, clock, log, context };
}

/** A promise that the test resolves or rejects explicitly. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('CachedBookOwnersSource', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('fresh entries', () => {
    it('fetches on the first call and serves from memory within the TTL', async () => {
      const { cache, fetchOwners, clock, context } = setup();
      fetchOwners.mockResolvedValue(ownersV1);

      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV1);
      clock.advance(TTL - 1);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV1);

      expect(fetchOwners).toHaveBeenCalledTimes(1);
    });

    it('passes the caller context to the source', async () => {
      const { cache, fetchOwners, context } = setup();
      fetchOwners.mockResolvedValue(ownersV1);
      await cache.fetchOwners(context);
      expect(fetchOwners).toHaveBeenCalledWith(context);
    });

    it('refreshes once the TTL has elapsed', async () => {
      const { cache, fetchOwners, clock, context } = setup();
      fetchOwners.mockResolvedValueOnce(ownersV1).mockResolvedValueOnce(ownersV2);

      await cache.fetchOwners(context);
      clock.advance(TTL);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV2);

      expect(fetchOwners).toHaveBeenCalledTimes(2);
    });

    it('always refreshes when the TTL is 0', async () => {
      const { cache, fetchOwners, context } = setup({ ttlMs: 0 });
      fetchOwners.mockResolvedValue(ownersV1);

      await cache.fetchOwners(context);
      await cache.fetchOwners(context);
      await cache.fetchOwners(context);

      expect(fetchOwners).toHaveBeenCalledTimes(3);
    });

    it('uses the system clock by default', async () => {
      vi.useFakeTimers({ now: 0 });
      const fetchOwners = vi.fn<BookOwnersSource['fetchOwners']>().mockResolvedValue(ownersV1);
      const cache = new CachedBookOwnersSource({ fetchOwners }, { ttlMs: TTL, maxStaleMs: 0 });
      const context = { log: createLogger() };

      await cache.fetchOwners(context);
      vi.setSystemTime(TTL - 1);
      await cache.fetchOwners(context);
      vi.setSystemTime(TTL);
      await cache.fetchOwners(context);

      expect(fetchOwners).toHaveBeenCalledTimes(2);
    });
  });

  describe('request coalescing', () => {
    it('shares one upstream fetch between concurrent callers', async () => {
      const { cache, fetchOwners, context } = setup();
      const pending = deferred<readonly BookOwner[]>();
      fetchOwners.mockReturnValue(pending.promise);

      const calls = Array.from({ length: 5 }, () => cache.fetchOwners(context));
      pending.resolve(ownersV1);

      await expect(Promise.all(calls)).resolves.toEqual(Array(5).fill(ownersV1));
      expect(fetchOwners).toHaveBeenCalledTimes(1);
    });

    it('rejects every concurrent caller when the shared fetch fails, then tries again', async () => {
      const { cache, fetchOwners, context } = setup();
      const pending = deferred<readonly BookOwner[]>();
      fetchOwners.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(ownersV1);

      const calls = Array.from({ length: 3 }, () => cache.fetchOwners(context));
      pending.reject(outage);

      const results = await Promise.allSettled(calls);
      expect(results.every((result) => result.status === 'rejected')).toBe(true);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV1);
      expect(fetchOwners).toHaveBeenCalledTimes(2);
    });

    it('coalesces refreshes of an expired entry too', async () => {
      const { cache, fetchOwners, clock, context } = setup();
      const pending = deferred<readonly BookOwner[]>();
      fetchOwners.mockResolvedValueOnce(ownersV1).mockReturnValueOnce(pending.promise);

      await cache.fetchOwners(context);
      clock.advance(TTL);
      const calls = [cache.fetchOwners(context), cache.fetchOwners(context)];
      pending.resolve(ownersV2);

      await expect(Promise.all(calls)).resolves.toEqual([ownersV2, ownersV2]);
      expect(fetchOwners).toHaveBeenCalledTimes(2);
    });
  });

  describe('stale-if-error', () => {
    it('serves the previous owners when a refresh fails, and logs a warning', async () => {
      const { cache, fetchOwners, clock, log, context } = setup();
      fetchOwners.mockResolvedValueOnce(ownersV1).mockRejectedValueOnce(outage);

      await cache.fetchOwners(context);
      clock.advance(TTL + 5_000);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV1);

      expect(log.warn).toHaveBeenCalledWith(
        { err: outage, staleForMs: 5_000 },
        'Upstream refresh failed; serving stale data',
      );
    });

    it('still serves stale data exactly at the end of the stale window', async () => {
      const { cache, fetchOwners, clock, context } = setup();
      fetchOwners.mockResolvedValueOnce(ownersV1).mockRejectedValueOnce(outage);

      await cache.fetchOwners(context);
      clock.advance(TTL + MAX_STALE);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV1);
    });

    it('propagates the error once the stale window has passed', async () => {
      const { cache, fetchOwners, clock, context } = setup();
      fetchOwners.mockResolvedValueOnce(ownersV1).mockRejectedValueOnce(outage);

      await cache.fetchOwners(context);
      clock.advance(TTL + MAX_STALE + 1);
      await expect(cache.fetchOwners(context)).rejects.toBe(outage);
    });

    it('keeps retrying the upstream on later requests while serving stale data', async () => {
      const { cache, fetchOwners, clock, context } = setup();
      fetchOwners
        .mockResolvedValueOnce(ownersV1)
        .mockRejectedValueOnce(outage)
        .mockResolvedValueOnce(ownersV2);

      await cache.fetchOwners(context);
      clock.advance(TTL);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV1);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV2);

      // The successful refresh starts a new TTL.
      clock.advance(TTL - 1);
      await expect(cache.fetchOwners(context)).resolves.toBe(ownersV2);
      expect(fetchOwners).toHaveBeenCalledTimes(3);
    });

    it('propagates the error when nothing has been cached yet', async () => {
      const { cache, fetchOwners, log, context } = setup();
      fetchOwners.mockRejectedValue(outage);

      await expect(cache.fetchOwners(context)).rejects.toBe(outage);
      expect(log.warn).not.toHaveBeenCalled();
    });

    it('never serves stale data when maxStaleMs is 0', async () => {
      const { cache, fetchOwners, clock, context } = setup({ maxStaleMs: 0 });
      fetchOwners.mockResolvedValueOnce(ownersV1).mockRejectedValueOnce(outage);

      await cache.fetchOwners(context);
      clock.advance(TTL + 1);
      await expect(cache.fetchOwners(context)).rejects.toBe(outage);
    });
  });

  describe('hasData', () => {
    it('is false until a fetch succeeds, then true even while serving stale data', async () => {
      const { cache, fetchOwners, clock, context } = setup();
      fetchOwners
        .mockRejectedValueOnce(outage)
        .mockResolvedValueOnce(ownersV1)
        .mockRejectedValueOnce(outage);

      expect(cache.hasData).toBe(false);
      await cache.fetchOwners(context).catch(() => undefined);
      expect(cache.hasData).toBe(false);

      await cache.fetchOwners(context);
      expect(cache.hasData).toBe(true);

      clock.advance(TTL);
      await cache.fetchOwners(context);
      expect(cache.hasData).toBe(true);
    });
  });
});
