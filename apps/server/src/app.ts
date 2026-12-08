import { randomUUID } from 'node:crypto';
import cors from '@fastify/cors';
import etag from '@fastify/etag';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Config } from './config.js';
import { handleFrameworkError, registerErrorHandling } from './plugins/errorHandler.js';
import { booksRoutes } from './routes/books.js';
import { healthRoutes } from './routes/health.js';
import type { BookOwnersSource } from './upstream/bookOwnersClient.js';

export interface AppDependencies {
  config: Config;
  /** Usually a `CachedBookOwnersSource`; `hasData` drives the readiness probe. */
  booksSource: BookOwnersSource & { readonly hasData: boolean };
  /** Logger options or `false`. Defaults to JSON logs at `config.LOG_LEVEL`. */
  logger?: FastifyServerOptions['logger'];
}

/**
 * CSP for the Swagger UI pages. It is the plugin's own `staticCSP` policy plus
 * `'unsafe-inline'` for **styles only**, because Swagger UI applies inline styles at runtime.
 * Scripts stay `'self'`. The API and the web app keep their strict policies.
 */
export const DOCS_CSP =
  "default-src 'self'; base-uri 'self'; font-src 'self' https: data:; frame-ancestors 'self'; " +
  "img-src 'self' data: validator.swagger.io; object-src 'none'; script-src 'self'; " +
  "script-src-attr 'none'; style-src 'self' https: 'unsafe-inline'; upgrade-insecure-requests;";

/** Characters allowed in an incoming `x-request-id`; anything else is replaced (log safety). */
const REQUEST_ID_PATTERN = /^[\w.:-]{1,128}$/;

/** Reuses a well-formed incoming request ID (e.g. set by nginx), otherwise generates one. */
export function resolveRequestId(header: string | string[] | undefined): string {
  return typeof header === 'string' && REQUEST_ID_PATTERN.test(header) ? header : randomUUID();
}

/**
 * Builds the HTTP application without starting it, so tests can exercise it in-process with
 * `app.inject()`. The process entrypoint (`server.ts`) wires real dependencies and listens.
 */
export async function buildApp({ config, booksSource, logger }: AppDependencies) {
  const app = Fastify({
    logger: logger ?? { level: config.LOG_LEVEL },
    // Request IDs come from `genReqId`, which validates the incoming header.
    requestIdHeader: false,
    genReqId: (request) => resolveRequestId(request.headers['x-request-id']),
    trustProxy: config.TRUST_PROXY,
    frameworkErrors: handleFrameworkError,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Echo the request ID on every response, including errors, so users can quote it.
  app.addHook('onRequest', async (request, reply) => {
    void reply.header('x-request-id', request.id);
  });

  await app.register(helmet);
  if (config.CORS_ORIGIN.length > 0) {
    await app.register(cors, {
      origin: [...config.CORS_ORIGIN],
      methods: ['GET', 'HEAD'],
      exposedHeaders: ['x-request-id'],
    });
  }
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
  });
  await app.register(etag);

  if (config.ENABLE_DOCS) {
    await app.register(swagger, {
      openapi: {
        openapi: '3.1.0',
        info: {
          title: 'Owners and Books API',
          description:
            'Backend-for-frontend for the Bupa coding test: book titles grouped by the age ' +
            'category of their owners. Errors are RFC 9457 Problem Details.',
          version: '1.0.0',
        },
        tags: [
          { name: 'books', description: 'Book titles by owner age category' },
          { name: 'health', description: 'Liveness and readiness probes' },
        ],
      },
      transform: jsonSchemaTransform,
      transformObject: jsonSchemaTransformObject,
    });
    await app.register(swaggerUi, { routePrefix: '/docs', staticCSP: DOCS_CSP });
  }

  // After rate-limit (the not-found handler uses it) and before the routes.
  registerErrorHandling(app);

  await app.register(booksRoutes, { booksSource });
  await app.register(healthRoutes, { booksSource });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
