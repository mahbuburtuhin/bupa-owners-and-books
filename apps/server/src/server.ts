/**
 * Process entrypoint: load configuration, wire dependencies, listen, and shut down gracefully.
 * Everything testable lives in `buildApp` (app.ts). This file is exercised by running the
 * server (and by the end-to-end tests), not by unit tests.
 */
import type { FastifyServerOptions } from 'fastify';
import { buildApp, type App } from './app.js';
import { ConfigError, loadConfig, type Config } from './config.js';
import { CachedBookOwnersSource } from './services/cachedBookOwnersSource.js';
import { BookOwnersClient } from './upstream/bookOwnersClient.js';

/** In-flight requests get this long to finish after SIGTERM before the process is killed. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

function loggerOptions(config: Config): FastifyServerOptions['logger'] {
  if (config.NODE_ENV !== 'development') return { level: config.LOG_LEVEL };
  // Human-readable logs locally; JSON everywhere else (for log aggregation).
  return {
    level: config.LOG_LEVEL,
    transport: {
      target: 'pino-pretty',
      options: { translateTime: 'SYS:HH:MM:ss.l', ignore: 'pid,hostname' },
    },
  };
}

function readConfig(): Config {
  try {
    return loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    throw error;
  }
}

function handleShutdown(app: App): void {
  let shuttingDown = false;

  const shutdown = (reason: string, exitCode: number) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ reason }, 'Shutting down');

    const forceExit = setTimeout(() => {
      app.log.error({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, 'Graceful shutdown timed out');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    // Stops accepting connections, then waits for in-flight requests to complete.
    app.close().then(
      () => {
        app.log.info('Server closed');
        process.exit(exitCode);
      },
      (error: unknown) => {
        app.log.error({ err: error }, 'Error during shutdown');
        process.exit(1);
      },
    );
  };

  process.once('SIGTERM', () => shutdown('SIGTERM', 0));
  process.once('SIGINT', () => shutdown('SIGINT', 0));
  process.on('unhandledRejection', (reason) => {
    app.log.fatal({ err: reason }, 'Unhandled promise rejection');
    shutdown('unhandledRejection', 1);
  });
  process.on('uncaughtException', (error) => {
    app.log.fatal({ err: error }, 'Uncaught exception');
    shutdown('uncaughtException', 1);
  });
}

async function main(): Promise<void> {
  const config = readConfig();

  const client = new BookOwnersClient({
    baseUrl: config.UPSTREAM_BASE_URL,
    timeoutMs: config.UPSTREAM_TIMEOUT_MS,
    retries: config.UPSTREAM_RETRIES,
  });
  const booksSource = new CachedBookOwnersSource(client, {
    ttlMs: config.CACHE_TTL_MS,
    maxStaleMs: config.CACHE_MAX_STALE_MS,
  });
  const app = await buildApp({ config, booksSource, logger: loggerOptions(config) });

  handleShutdown(app);
  await app.listen({ host: config.HOST, port: config.PORT });
  app.log.info(
    { upstream: config.UPSTREAM_BASE_URL, docs: config.ENABLE_DOCS ? '/docs' : 'disabled' },
    'Owners and Books API ready',
  );
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Failed to start: ${error instanceof Error ? error.stack : String(error)}\n`,
  );
  process.exit(1);
});
