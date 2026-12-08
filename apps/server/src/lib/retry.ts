export interface RetryOptions {
  /** Retries after the first attempt (0 = try once). */
  retries: number;
  /** Delay ceiling before the first retry; doubles on each subsequent retry. */
  baseDelayMs?: number;
  /** Upper bound for any single delay. */
  maxDelayMs?: number;
  /** Whether a failure is transient and worth retrying. */
  shouldRetry: (error: unknown) => boolean;
  /** Called before each retry, e.g. for logging. `attempt` is the retry number (1-based). */
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Injected for tests; must return a value in [0, 1). */
  random?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `operation`, retrying transient failures with exponential backoff and full jitter:
 * the delay before retry `n` is a random value in [0, min(maxDelayMs, baseDelayMs * 2^(n-1))].
 * Jitter spreads retries from many clients so they don't hit a struggling upstream in sync.
 * See https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/
 */
export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  {
    retries,
    baseDelayMs = 200,
    maxDelayMs = 2000,
    shouldRetry,
    onRetry,
    sleep = defaultSleep,
    random = Math.random,
  }: RetryOptions,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation(attempt);
    } catch (error) {
      if (attempt >= retries || !shouldRetry(error)) throw error;
      const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const delayMs = Math.floor(random() * ceiling);
      onRetry?.(error, attempt + 1, delayMs);
      await sleep(delayMs);
    }
  }
}
