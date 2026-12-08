import { useState } from 'react';
import styles from './App.module.css';
import type { BooksFilter } from './api/booksApi';
import { Actions } from './components/Actions/Actions';
import { AppHeader } from './components/AppHeader/AppHeader';
import { BooksResults } from './components/BooksResults/BooksResults';
import { useBooks } from './hooks/useBooks';

export function App() {
  // `null` until the user picks a view: nothing is fetched before the first click.
  const [filter, setFilter] = useState<BooksFilter | null>(null);
  const books = useBooks(filter);

  // Choosing the view already shown fetches it again, so "Get Books" always gets books.
  const show = (next: BooksFilter) => {
    if (next === filter) void books.refetch();
    else setFilter(next);
  };

  return (
    <>
      <AppHeader />
      <main className={styles.main}>
        <div className={styles.content}>
          <BooksResults filter={filter} query={books} />
          <hr className={styles.rule} />
          <Actions onGetBooks={() => show('all')} onHardcoverOnly={() => show('hardcover')} />
        </div>
      </main>
    </>
  );
}
