import styles from './BookList.module.css';

interface BookListProps {
  /** Unique titles, already sorted by the API. */
  books: readonly string[];
}

export function BookList({ books }: BookListProps) {
  if (books.length === 0) return <p className={styles.empty}>No books found.</p>;

  return (
    // `list-style: none` makes Safari/VoiceOver drop list semantics; the explicit role keeps them.
    // eslint-disable-next-line jsx-a11y-x/no-redundant-roles
    <ul className={styles.list} role="list">
      {books.map((title) => (
        <li key={title}>{title}</li>
      ))}
    </ul>
  );
}
