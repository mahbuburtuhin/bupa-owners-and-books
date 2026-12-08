import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './ApiError';

/** Matches the API's `Cache-Control: max-age=30`. */
export const BOOKS_STALE_TIME_MS = 30_000;

/**
 * Retry once, and only failures that may be transient: network errors and 5xx. The BFF
 * already retries the upstream (ADR 0007), so more client retries would only add latency.
 * 4xx responses and contract violations will not fix themselves.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && error instanceof ApiError && error.retryable;
}

export function createQueryClient({ retryDelay }: { retryDelay?: number } = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: BOOKS_STALE_TIME_MS,
        retry: shouldRetry,
        ...(retryDelay !== undefined && { retryDelay }),
      },
    },
  });
}
