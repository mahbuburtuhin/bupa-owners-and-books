import { describe, expect, it, vi } from 'vitest';
import { withRetry } from '../../src/lib/retry.js';

const transient = new Error('transient');
const permanent = new Error('permanent');
const shouldRetry = (error: unknown) => error === transient;

/** An operation that fails with the given errors in order, then succeeds with 'ok'. */
function failThenSucceed(...errors: Error[]) {
  return vi.fn(async (attempt: number) => {
    const error = errors[attempt];
    if (error) throw error;
    return 'ok';
  });
}

describe('withRetry', () => {
  it('returns the first successful result without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    const operation = failThenSucceed();
    await expect(withRetry(operation, { retries: 3, shouldRetry, sleep })).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries transient failures and passes the attempt number', async () => {
    const operation = failThenSucceed(transient, transient);
    const result = await withRetry(operation, { retries: 3, shouldRetry, sleep: async () => {} });
    expect(result).toBe('ok');
    expect(operation.mock.calls.map(([attempt]) => attempt)).toEqual([0, 1, 2]);
  });

  it('gives up after the configured number of retries with the last error', async () => {
    const operation = failThenSucceed(transient, transient, transient, transient);
    await expect(
      withRetry(operation, { retries: 3, shouldRetry, sleep: async () => {} }),
    ).rejects.toBe(transient);
    expect(operation).toHaveBeenCalledTimes(4);
  });

  it('tries exactly once when retries is 0', async () => {
    const operation = failThenSucceed(transient);
    await expect(withRetry(operation, { retries: 0, shouldRetry })).rejects.toBe(transient);
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('does not retry errors that are not retryable', async () => {
    const operation = failThenSucceed(permanent);
    await expect(withRetry(operation, { retries: 3, shouldRetry })).rejects.toBe(permanent);
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('backs off exponentially with full jitter, capped at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const onRetry = vi.fn();
    const operation = failThenSucceed(transient, transient, transient, transient, transient);

    await withRetry(operation, {
      retries: 5,
      baseDelayMs: 100,
      maxDelayMs: 500,
      shouldRetry,
      onRetry,
      sleep,
      random: () => 0.5,
    });

    // Ceilings 100, 200, 400, 500 (capped), 500 (capped); jitter picks half of each.
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([50, 100, 200, 250, 250]);
    expect(onRetry.mock.calls.map(([error, retry, delay]) => [error, retry, delay])).toEqual([
      [transient, 1, 50],
      [transient, 2, 100],
      [transient, 3, 200],
      [transient, 4, 250],
      [transient, 5, 250],
    ]);
  });

  it('uses real timers by default', async () => {
    vi.useFakeTimers();
    try {
      const promise = withRetry(failThenSucceed(transient), {
        retries: 1,
        baseDelayMs: 1000,
        shouldRetry,
        random: () => 0.999,
      });
      await vi.advanceTimersByTimeAsync(1000);
      await expect(promise).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
});
