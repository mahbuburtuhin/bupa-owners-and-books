import type { BookOwner } from '../domain/books.js';
import { UpstreamError, UpstreamTimeoutError } from '../errors.js';
import type { Logger } from '../lib/logger.js';
import { withRetry } from '../lib/retry.js';
import { parseBookOwners } from './parseBookOwners.js';

export const BOOK_OWNERS_PATH = '/api/v1/bookowners';

/** Statuses that usually indicate a transient problem on the upstream side. */
const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([408, 429, 500, 502, 503, 504]);

export interface FetchContext {
  log: Logger;
  /** Forwarded as `x-request-id` so upstream logs can be correlated with ours. */
  requestId?: string;
}

/**
 * Source of validated book owners. Implemented by the upstream client and by the cache that
 * decorates it; the result is shared between requests, so it is read-only.
 */
export interface BookOwnersSource {
  fetchOwners(context: FetchContext): Promise<readonly BookOwner[]>;
}

export interface BookOwnersClientOptions {
  baseUrl: string;
  /** Per-attempt timeout, covering both the response headers and the body. */
  timeoutMs: number;
  /** Retries after the first attempt, for retryable failures only. */
  retries: number;
  /** Injected for tests; defaults to the global `fetch`. */
  fetchFn?: typeof fetch;
  /** Injected for tests; see `withRetry`. */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

/**
 * HTTP client for the upstream Bupa API.
 *
 * | Outcome                                           | Error                  | Retried |
 * | ------------------------------------------------- | ---------------------- | ------- |
 * | Network error                                     | UpstreamError (502)    | yes     |
 * | HTTP 408, 429, 500, 502, 503, 504                 | UpstreamError (502)    | yes     |
 * | Any other non-2xx status                          | UpstreamError (502)    | no      |
 * | 2xx with an empty body, invalid JSON or a payload | UpstreamError (502)    | yes     |
 * |   that fails validation                           |                        |         |
 * | No response within `timeoutMs`                    | UpstreamTimeoutError   | no      |
 *
 * Timeouts are not retried so that the worst-case latency stays bounded (ADR 0007).
 */
export class BookOwnersClient implements BookOwnersSource {
  private readonly url: URL;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: BookOwnersClientOptions) {
    this.url = new URL(BOOK_OWNERS_PATH, options.baseUrl);
    this.fetchFn = options.fetchFn ?? fetch;
  }

  fetchOwners({ log, requestId }: FetchContext): Promise<BookOwner[]> {
    return withRetry((attempt) => this.attempt(attempt, log, requestId), {
      retries: this.options.retries,
      shouldRetry: (error) => error instanceof UpstreamError && error.retryable,
      onRetry: (error, retry, delayMs) =>
        log.warn({ err: error, retry, delayMs }, 'Retrying upstream request'),
      ...(this.options.sleep && { sleep: this.options.sleep }),
      ...(this.options.random && { random: this.options.random }),
    });
  }

  private async attempt(attempt: number, log: Logger, requestId?: string): Promise<BookOwner[]> {
    const signal = AbortSignal.timeout(this.options.timeoutMs);
    const startedAt = performance.now();

    try {
      const response = await this.fetchFn(this.url, {
        headers: { accept: 'application/json', ...(requestId && { 'x-request-id': requestId }) },
        signal,
      });
      // Read the body as text so an empty body can be told apart from invalid JSON.
      const body = await response.text();

      log.info(
        {
          upstream: this.url.href,
          status: response.status,
          bodyLength: body.length,
          durationMs: Math.round(performance.now() - startedAt),
          attempt,
        },
        'Upstream response',
      );

      if (!response.ok) {
        throw new UpstreamError(`Upstream responded with HTTP ${response.status}`, {
          retryable: RETRYABLE_STATUSES.has(response.status),
        });
      }
      return parseBookOwners(parseJson(body));
    } catch (error) {
      if (error instanceof UpstreamError) throw error;
      if (signal.aborted) {
        throw new UpstreamTimeoutError(
          `Upstream did not respond within ${this.options.timeoutMs}ms`,
          { cause: error },
        );
      }
      throw new UpstreamError('Upstream request failed', { retryable: true, cause: error });
    }
  }
}

function parseJson(body: string): unknown {
  if (body.trim() === '') {
    throw new UpstreamError('Upstream returned an empty body', { retryable: true });
  }
  try {
    return JSON.parse(body) as unknown;
  } catch (error) {
    throw new UpstreamError('Upstream returned invalid JSON', { retryable: true, cause: error });
  }
}
