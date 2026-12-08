import type { BooksResponse } from '@bupa/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import { ApiError } from '../../api/ApiError';
import type { BooksFilter } from '../../api/booksApi';
import { BookCategory } from '../BookCategory/BookCategory';
import { StatusMessage } from '../StatusMessage/StatusMessage';
import styles from './BooksResults.module.css';

interface BooksResultsProps {
  filter: BooksFilter | null;
  query: UseQueryResult<BooksResponse>;
}

/** User-facing copy for a failure. Only the BFF's Problem Details `title` is shown verbatim. */
export function describeError(error: unknown): { message: string; reference?: string | undefined } {
  if (!(error instanceof ApiError)) return { message: 'Something went wrong. Please try again.' };
  switch (error.kind) {
    case 'network':
      return { message: 'We couldn’t reach the server. Check your connection and try again.' };
    case 'invalid-response':
      return {
        message: 'The server sent an unexpected response. Please try again later.',
        reference: error.requestId,
      };
    case 'http':
      return {
        message: `${error.title ?? 'The server had a problem'}. Please try again.`,
        reference: error.requestId,
      };
  }
}

/** Screen-reader summary of what is now shown, announced politely after each change. */
export function summarise({ categories, filter }: BooksResponse): string {
  const view = filter.type === 'Hardcover' ? 'Hardcover books' : 'All books';
  const counts = categories
    .map(({ books, label }) => `${books.length} owned by ${label.toLowerCase()}`)
    .join(', ');
  return `${view}: ${counts}.`;
}

export function BooksResults({ filter, query }: BooksResultsProps) {
  if (filter === null) {
    return (
      <StatusMessage>
        Select <strong>Get Books</strong> to see the list.
      </StatusMessage>
    );
  }

  if (query.isPending) return <StatusMessage>Loading books…</StatusMessage>;

  const retry = { label: 'Try again', onClick: () => void query.refetch() };

  // No data at all: the first fetch for this view failed.
  if (query.data === undefined) {
    const { message, reference } = describeError(query.error);
    return (
      <StatusMessage
        tone="error"
        title="We couldn’t load the books"
        reference={reference}
        action={retry}
      >
        {message}
      </StatusMessage>
    );
  }

  const { data } = query;
  // Headings follow the data being shown, not the button last pressed.
  const hardcoverOnly = data.filter.type === 'Hardcover';

  return (
    <>
      <div className={styles.categories} aria-busy={query.isFetching}>
        {data.categories.map((category) => (
          <BookCategory key={category.key} category={category} hardcoverOnly={hardcoverOnly} />
        ))}
      </div>
      <p className={styles.visuallyHidden} role="status">
        {summarise(data)}
      </p>
      {query.isError && (
        <div className={styles.notice}>
          <StatusMessage
            tone="error"
            title="We couldn’t refresh the books"
            reference={describeError(query.error).reference}
            action={retry}
          >
            Showing the last list we loaded.
          </StatusMessage>
        </div>
      )}
    </>
  );
}
