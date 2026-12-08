import type { BookCategory as BookCategoryData } from '@bupa/shared';
import { useId } from 'react';
import { BookList } from '../BookList/BookList';
import styles from './BookCategory.module.css';

/** "Books owned by Adults", or "Hardcover Books owned by Adults" when filtered (the brief). */
export function categoryHeading(label: string, hardcoverOnly: boolean): string {
  return `${hardcoverOnly ? 'Hardcover ' : ''}Books owned by ${label}`;
}

interface BookCategoryProps {
  category: BookCategoryData;
  hardcoverOnly: boolean;
}

export function BookCategory({ category, hardcoverOnly }: BookCategoryProps) {
  const headingId = useId();
  return (
    <section className={styles.category} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {categoryHeading(category.label, hardcoverOnly)}
      </h2>
      <BookList books={category.books} />
    </section>
  );
}
