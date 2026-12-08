/**
 * Application errors. The central error handler (Step 7) maps an `AppError` to an RFC 9457
 * Problem Details response; any other error becomes a generic 500 without internal details.
 */
export abstract class AppError extends Error {
  /** HTTP status returned to the client. */
  abstract readonly statusCode: number;
  /** Stable slug that identifies the problem type in the response `type` URI. */
  abstract readonly problemType: string;
  /** Short summary that is safe to show to API consumers. */
  abstract readonly title: string;
}

export interface UpstreamErrorOptions {
  /** True when the failure is likely transient and the request may be retried. */
  retryable?: boolean;
  /** Diagnostic details for logs (never sent to clients). */
  details?: readonly string[];
  cause?: unknown;
}

/** The upstream Bupa API failed or returned something we cannot use. */
export class UpstreamError extends AppError {
  override readonly name = 'UpstreamError';
  readonly statusCode = 502;
  readonly problemType = 'upstream-unavailable';
  readonly title = 'Book data is temporarily unavailable';
  readonly retryable: boolean;
  readonly details: readonly string[];

  constructor(
    message: string,
    { retryable = false, details = [], cause }: UpstreamErrorOptions = {},
  ) {
    super(message, { cause });
    this.retryable = retryable;
    this.details = details;
  }
}

/** The upstream Bupa API did not respond within the configured timeout. */
export class UpstreamTimeoutError extends AppError {
  override readonly name = 'UpstreamTimeoutError';
  readonly statusCode = 504;
  readonly problemType = 'upstream-timeout';
  readonly title = 'Book data source timed out';
}
