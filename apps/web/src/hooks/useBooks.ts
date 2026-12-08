import { skipToken, useQuery } from '@tanstack/react-query';
import { fetchBooks, type BooksFilter } from '../api/booksApi';

/**
 * Server state for one view. `null` means nothing has been requested yet: the query is
 * skipped, so no request is made before the user chooses a view (assumption A18).
 */
export function useBooks(filter: BooksFilter | null) {
  return useQuery({
    queryKey: ['books', filter],
    queryFn: filter === null ? skipToken : ({ signal }) => fetchBooks(filter, signal),
  });
}
