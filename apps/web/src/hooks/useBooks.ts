import { skipToken, useQuery } from '@tanstack/react-query';
import type { BooksFilter } from '../api/booksApi';

/**
 * Server state for one view. `null` means nothing has been requested yet: the query is
 * skipped, so no request is made before the user chooses a view (assumption A18).
 */
export function useBooks(filter: BooksFilter | null) {
  return useQuery({
    queryKey: ['books', filter],
    queryFn:
      filter === null
        ? skipToken
        : async ({ signal }) => {
            // Loaded on first use: zod and the contract (about 30% of the JS) are only needed
            // once a view is requested, so they stay off the initial page load.
            const { fetchBooks } = await import('../api/booksApi');
            return fetchBooks(filter, signal);
          },
  });
}
