import type { BooksResponse } from '@bupa/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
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
  const resultsRef = useRef<HTMLDivElement>(null);
  const shouldFocusResultsRef = useRef(false);

  // "Try again" disappears once the retry succeeds, which would drop keyboard focus to
  // <body>. Move it to the results instead. "Try again" is only offered in an error state,
  // so a successful retry always flips `isSuccess` to true, even if the data is unchanged.
  useEffect(() => {
    if (shouldFocusResultsRef.current && query.isSuccess) {
      shouldFocusResultsRef.current = false;
      resultsRef.current?.focus();
    }
  }, [query.isSuccess]);

  if (filter === null) {
    return (
      <StatusMessage>
        Select <strong>Get Books</strong> to see the list.
      </StatusMessage>
    );
  }

  if (query.isPending) return <StatusMessage>Loading books…</StatusMessage>;

  const retry = {
    label: 'Try again',
    onClick: () => {
      shouldFocusResultsRef.current = true;
      void query.refetch();
    },
  };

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
      <div
        ref={resultsRef}
        className={styles.categories}
        role="group"
        aria-label="Books"
        aria-busy={query.isFetching}
        // Focusable from script only (after a retry), not part of the Tab order.
        tabIndex={-1}
      >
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
