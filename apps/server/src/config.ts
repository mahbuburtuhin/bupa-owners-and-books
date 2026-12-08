import { z } from 'zod';

const httpUrl = z.url({ protocol: /^https?$/, error: 'Must be an http(s) URL' });

/** Accepts the usual spellings of a boolean environment variable. */
const booleanFlag = z
  .enum(['true', 'false', '1', '0'], { error: 'Must be one of: true, false, 1, 0' })
  .transform((value) => value === 'true' || value === '1');

/** Comma-separated list of origins, normalised to `scheme://host[:port]` (no path or trailing slash). */
const originList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(httpUrl.transform((url) => new URL(url).origin)));

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  UPSTREAM_BASE_URL: httpUrl.default('https://digitalcodingtest.bupa.com.au'),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  UPSTREAM_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

  CACHE_TTL_MS: z.coerce.number().int().min(0).default(60_000),
  CACHE_MAX_STALE_MS: z.coerce.number().int().min(0).default(3_600_000),

  CORS_ORIGIN: originList.default([]),

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),

  TRUST_PROXY: booleanFlag.default(false),
  ENABLE_DOCS: booleanFlag.default(true),
});

export type Config = Readonly<z.output<typeof ConfigSchema>>;

/** Thrown at startup when the environment is invalid; lists every problem at once. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';

  constructor(readonly issues: readonly string[]) {
    super(`Invalid configuration:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
  }
}

/**
 * Builds the server configuration from environment variables.
 *
 * Fails fast: an invalid environment throws a {@link ConfigError} at boot rather than
 * surfacing as a confusing failure on the first request. Empty strings are treated as unset
 * so defaults apply (common with `KEY=` in `.env` files and `${KEY:-}` in docker-compose).
 * Unrelated variables (PATH, HOME, ...) are ignored. Values are never echoed in errors.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const provided = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));

  const result = ConfigSchema.safeParse(provided);
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }
  return Object.freeze(result.data);
}
