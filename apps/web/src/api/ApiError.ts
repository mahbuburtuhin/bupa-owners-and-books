export type ApiErrorKind =
  /** The server answered with an error status (body: RFC 9457 Problem Details). */
  | 'http'
  /** The request never got a response (offline, DNS, connection reset). */
  | 'network'
  /** The server answered 2xx, but the body broke the shared contract. */
  | 'invalid-response';

interface ApiErrorOptions {
  status?: number;
  /** The `title` of the BFF's Problem Details, which is written to be shown to users. */
  title?: string;
  /** The server's request ID, which users can quote to support. */
  requestId?: string;
  cause?: unknown;
}

/** Every failure from the books API, normalised so the UI can describe it. */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;
  readonly title: string | undefined;
  readonly requestId: string | undefined;

  /** `message` is technical (for logs); show `title` (or generic copy) to users instead. */
  constructor(
    kind: ApiErrorKind,
    message: string,
    { status, title, requestId, cause }: ApiErrorOptions = {},
  ) {
    super(message, { cause });
    this.kind = kind;
    this.status = status;
    this.title = title;
    this.requestId = requestId;
  }

  /** Worth retrying automatically: the network failed or the server had a problem (5xx). */
  get retryable(): boolean {
    return this.kind === 'network' || (this.kind === 'http' && (this.status ?? 0) >= 500);
  }
}
