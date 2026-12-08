import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config.js';

/** Runs `loadConfig` and returns the ConfigError it throws (fails the test if none is thrown). */
function configErrorFor(env: NodeJS.ProcessEnv): ConfigError {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error('Expected loadConfig to throw a ConfigError');
}

describe('loadConfig', () => {
  it('applies documented defaults when nothing is set', () => {
    expect(loadConfig({})).toEqual({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 3000,
      LOG_LEVEL: 'info',
      UPSTREAM_BASE_URL: 'https://digitalcodingtest.bupa.com.au',
      UPSTREAM_TIMEOUT_MS: 5000,
      UPSTREAM_RETRIES: 3,
      CACHE_TTL_MS: 60_000,
      CACHE_MAX_STALE_MS: 3_600_000,
      CORS_ORIGIN: [],
      RATE_LIMIT_MAX: 100,
      RATE_LIMIT_WINDOW_MS: 60_000,
      TRUST_PROXY: false,
      ENABLE_DOCS: true,
    });
  });

  it('treats empty strings as unset so defaults apply', () => {
    const config = loadConfig({
      PORT: '',
      UPSTREAM_BASE_URL: '',
      CORS_ORIGIN: '',
      ENABLE_DOCS: '',
    });
    expect(config.PORT).toBe(3000);
    expect(config.UPSTREAM_BASE_URL).toBe('https://digitalcodingtest.bupa.com.au');
    expect(config.CORS_ORIGIN).toEqual([]);
    expect(config.ENABLE_DOCS).toBe(true);
  });

  it('coerces numeric strings to numbers', () => {
    const config = loadConfig({
      PORT: '8080',
      UPSTREAM_TIMEOUT_MS: '2500',
      UPSTREAM_RETRIES: '0',
      CACHE_TTL_MS: '0',
      RATE_LIMIT_MAX: '10',
    });
    expect(config).toMatchObject({
      PORT: 8080,
      UPSTREAM_TIMEOUT_MS: 2500,
      UPSTREAM_RETRIES: 0,
      CACHE_TTL_MS: 0,
      RATE_LIMIT_MAX: 10,
    });
  });

  it('parses a comma-separated CORS list into normalised origins', () => {
    const config = loadConfig({ CORS_ORIGIN: ' http://localhost:5173/ ,https://example.com/app,' });
    expect(config.CORS_ORIGIN).toEqual(['http://localhost:5173', 'https://example.com']);
  });

  it.each([
    ['true', true],
    ['1', true],
    ['false', false],
    ['0', false],
  ])('parses boolean flag %j as %s', (raw, expected) => {
    expect(loadConfig({ TRUST_PROXY: raw, ENABLE_DOCS: raw })).toMatchObject({
      TRUST_PROXY: expected,
      ENABLE_DOCS: expected,
    });
  });

  it('ignores unrelated environment variables', () => {
    expect(loadConfig({ PATH: '/usr/bin', HOME: '/home/app' })).not.toHaveProperty('PATH');
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(loadConfig({}))).toBe(true);
  });

  it('reports every invalid variable at once', () => {
    const error = configErrorFor({ UPSTREAM_BASE_URL: 'not a url', PORT: '70000' });
    expect(error.issues).toHaveLength(2);
    expect(error.message).toMatch(/^Invalid configuration:/);
    expect(error.message).toContain('UPSTREAM_BASE_URL');
    expect(error.message).toContain('PORT');
  });

  it('does not echo the invalid value (it may be a secret)', () => {
    const error = configErrorFor({ UPSTREAM_BASE_URL: 'super-secret-token' });
    expect(error.message).not.toContain('super-secret-token');
  });

  it.each([
    ['NODE_ENV', 'staging'],
    ['PORT', '0'],
    ['PORT', 'abc'],
    ['PORT', '3000.5'],
    ['LOG_LEVEL', 'verbose'],
    ['UPSTREAM_BASE_URL', 'ftp://digitalcodingtest.bupa.com.au'],
    ['UPSTREAM_TIMEOUT_MS', '0'],
    ['UPSTREAM_RETRIES', '6'],
    ['CACHE_TTL_MS', '-1'],
    ['CORS_ORIGIN', 'http://ok.example,not-a-url'],
    ['RATE_LIMIT_WINDOW_MS', '0'],
    ['TRUST_PROXY', 'yes'],
  ])('rejects %s=%j', (key, value) => {
    const error = configErrorFor({ [key]: value });
    expect(error.issues.join('\n')).toContain(key);
  });
});
