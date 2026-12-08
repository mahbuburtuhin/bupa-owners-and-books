import { describe, expect, it } from 'vitest';
import { ApiError } from './ApiError';
import { BOOKS_STALE_TIME_MS, createQueryClient, shouldRetry } from './queryClient';

describe('shouldRetry', () => {
  it.each([
    ['a network error', new ApiError('network', 'x'), true],
    ['a 502', new ApiError('http', 'x', { status: 502 }), true],
    ['a 429', new ApiError('http', 'x', { status: 429 }), false],
    ['a 404', new ApiError('http', 'x', { status: 404 }), false],
    ['an invalid response', new ApiError('invalid-response', 'x', { status: 200 }), false],
    ['an unknown error', new Error('x'), false],
    ['an HTTP error without a status', new ApiError('http', 'x'), false],
  ])('retries %s: %s', (_case, error, expected) => {
    expect(shouldRetry(0, error)).toBe(expected);
  });

  it('retries at most once', () => {
    expect(shouldRetry(1, new ApiError('network', 'x'))).toBe(false);
  });
});

describe('createQueryClient', () => {
  it('keeps books fresh for as long as the API allows caching', () => {
    const options = createQueryClient().getDefaultOptions().queries;
    expect(options?.staleTime).toBe(BOOKS_STALE_TIME_MS);
    expect(options?.retry).toBe(shouldRetry);
    expect(options).not.toHaveProperty('retryDelay');
  });

  it('accepts a retry delay (for tests)', () => {
    expect(createQueryClient({ retryDelay: 0 }).getDefaultOptions().queries?.retryDelay).toBe(0);
  });
});
