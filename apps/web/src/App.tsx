import type { BookCategory as BookCategoryData } from '@bupa/shared';
import styles from './App.module.css';
import { Actions } from './components/Actions/Actions';
import { AppHeader } from './components/AppHeader/AppHeader';
import { BookCategory } from './components/BookCategory/BookCategory';

/** Static preview data for the layout. Step 10 replaces it with data fetched from the BFF. */
const PREVIEW_CATEGORIES: BookCategoryData[] = [
  {
    key: 'adults',
    label: 'Adults',
    books: [
      'Great Expectations',
      "Gulliver's Travels",
      'Hamlet',
      'Jane Eyre',
      'React: The Ultimate Guide',
      'Wuthering Heights',
    ],
  },
  {
    key: 'children',
    label: 'Children',
    books: ['Great Expectations', 'Hamlet', 'Little Red Riding Hood', 'The Hobbit'],
  },
];

const noop = () => undefined;

export function App() {
  return (
    <>
      <AppHeader />
      <main className={styles.main}>
        <div className={styles.content}>
          <div className={styles.categories}>
            {PREVIEW_CATEGORIES.map((category) => (
              <BookCategory key={category.key} category={category} hardcoverOnly={false} />
            ))}
          </div>
          <hr className={styles.rule} />
          <Actions onGetBooks={noop} onHardcoverOnly={noop} />
        </div>
      </main>
    </>
  );
}
