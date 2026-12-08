import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { BookOwnersSource } from '../upstream/bookOwnersClient.js';

export interface HealthRoutesOptions {
  /** `hasData` reports whether book data is already cached. */
  booksSource: BookOwnersSource & { readonly hasData: boolean };
}

const HealthSchema = z.object({ status: z.enum(['ok', 'ready', 'unavailable']) });

/** Probes are excluded from rate limiting and never cached. */
const probeConfig = { rateLimit: false } as const;

export const healthRoutes: FastifyPluginAsyncZod<HealthRoutesOptions> = async (
  app,
  { booksSource },
) => {
  app.addHook('onSend', async (_request, reply) => {
    void reply.header('cache-control', 'no-store');
  });

  app.get(
    '/health/live',
    {
      config: probeConfig,
      schema: {
        tags: ['health'],
        summary: 'Liveness: the process is running',
        response: { 200: HealthSchema },
      },
    },
    async () => ({ status: 'ok' as const }),
  );

  app.get(
    '/health/ready',
    {
      config: probeConfig,
      schema: {
        tags: ['health'],
        summary: 'Readiness: book data can be served',
        description:
          'Ready once book data is cached. Before that, it tries to fetch (warming the cache) ' +
          'and reports 503 if the upstream is unavailable.',
        response: { 200: HealthSchema, 503: HealthSchema },
      },
    },
    async (request, reply) => {
      if (booksSource.hasData) return { status: 'ready' as const };
      try {
        await booksSource.fetchOwners({ log: request.log, requestId: request.id });
        return { status: 'ready' as const };
      } catch {
        return reply.code(503).send({ status: 'unavailable' });
      }
    },
  );
};
