import { BookTypeFilterSchema, BooksResponseSchema } from '@bupa/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { groupBooksByOwnerCategory } from '../domain/books.js';
import { problemResponse } from '../plugins/errorHandler.js';
import type { BookOwnersSource } from '../upstream/bookOwnersClient.js';

/** Browsers and proxies may reuse a books response briefly; the server cache refreshes every 60s. */
const CACHE_CONTROL = 'public, max-age=30';

export interface BooksRoutesOptions {
  booksSource: BookOwnersSource;
}

export const booksRoutes: FastifyPluginAsyncZod<BooksRoutesOptions> = async (
  app,
  { booksSource },
) => {
  app.get(
    '/api/v1/books',
    {
      schema: {
        operationId: 'getBooks',
        tags: ['books'],
        summary: 'List book titles grouped by owner age category',
        description:
          'Owners aged 18 and over are Adults; 17 and under are Children. Each category lists ' +
          'unique titles in alphabetical order. Use `type=Hardcover` for hardcover books only.',
        querystring: z.object({ type: BookTypeFilterSchema.optional() }),
        response: {
          200: BooksResponseSchema,
          400: problemResponse('The `type` filter is not supported'),
          429: problemResponse('Too many requests from this client'),
          500: problemResponse('Unexpected server error'),
          502: problemResponse('The book data source failed or returned unusable data'),
          504: problemResponse('The book data source timed out'),
        },
      },
    },
    async (request, reply) => {
      const type = request.query.type ?? null;
      const owners = await booksSource.fetchOwners({ log: request.log, requestId: request.id });
      void reply.header('cache-control', CACHE_CONTROL);
      return { categories: groupBooksByOwnerCategory(owners, { type }), filter: { type } };
    },
  );
};
