import type { BookOwner } from '../domain/books.js';
import type { BookOwnersSource, FetchContext } from '../upstream/bookOwnersClient.js';

export interface CacheOptions {
  /** How long a successful response is served from memory. 0 means always refresh. */
  ttlMs: number;
  /** How long after expiry a cached response may still be served while refreshes fail. */
  maxStaleMs: number;
  /** Injected for tests. */
  now?: () => number;
}

interface CacheEntry {
  readonly owners: readonly BookOwner[];
  readonly expiresAt: number;
}

/**
 * Read-through, in-memory cache in front of another {@link BookOwnersSource} (ADR 0008).
 *
 * - **Fresh:** within `ttlMs` of a successful fetch, owners are served from memory.
 * - **Coalesced:** concurrent misses share one refresh, so a burst of requests triggers one
 *   upstream fetch. The refresh runs with the first caller's context (logger, request ID).
 * - **Stale-if-error:** if a refresh fails within `maxStaleMs` of expiry, the previous
 *   owners are served and the failure is logged. After that window, the error propagates.
 *
 * The cache lives in this process. With several replicas, each keeps its own copy; use a
 * shared cache such as Redis if they must agree.
 */
export class CachedBookOwnersSource implements BookOwnersSource {
  private entry: CacheEntry | undefined;
  private inFlight: Promise<readonly BookOwner[]> | undefined;
  private readonly now: () => number;

  constructor(
    private readonly source: BookOwnersSource,
    private readonly options: CacheOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  /** True once a successful response has been cached (used by the readiness check). */
  get hasData(): boolean {
    return this.entry !== undefined;
  }

  async fetchOwners(context: FetchContext): Promise<readonly BookOwner[]> {
    if (this.entry && this.now() < this.entry.expiresAt) {
      return this.entry.owners;
    }

    this.inFlight ??= this.refresh(context).finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  private async refresh(context: FetchContext): Promise<readonly BookOwner[]> {
    try {
      const owners = await this.source.fetchOwners(context);
      this.entry = { owners, expiresAt: this.now() + this.options.ttlMs };
      return owners;
    } catch (error) {
      const staleForMs = this.entry ? this.now() - this.entry.expiresAt : Infinity;
      if (this.entry && staleForMs <= this.options.maxStaleMs) {
        context.log.warn({ err: error, staleForMs }, 'Upstream refresh failed; serving stale data');
        return this.entry.owners;
      }
      throw error;
    }
  }
}
