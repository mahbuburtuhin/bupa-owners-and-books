import { describe, expect, it } from 'vitest';
import {
  categoriseOwner,
  compareTitles,
  groupBooksByOwnerCategory,
  type BookOwner,
} from '../../src/domain/books.js';
import {
  bookOwnersPayload,
  expectedAllBooks,
  expectedHardcoverBooks,
} from '../fixtures/bookOwners.js';

const adult = (...books: [name: string, type: string][]): BookOwner => ({
  age: 30,
  books: books.map(([name, type]) => ({ name, type })),
});
const child = (...books: [name: string, type: string][]): BookOwner => ({
  age: 10,
  books: books.map(([name, type]) => ({ name, type })),
});

/** Titles per category, in category order. */
const titles = (
  owners: readonly BookOwner[],
  options?: Parameters<typeof groupBooksByOwnerCategory>[1],
) => groupBooksByOwnerCategory(owners, options).map((category) => category.books);

describe('categoriseOwner', () => {
  it.each([
    [0, 'children'],
    [17, 'children'],
    [18, 'adults'],
    [25, 'adults'],
  ])('categorises age %i as %s', (age, expected) => {
    expect(categoriseOwner(age)).toBe(expected);
  });

  it.each([-1, 17.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid age %d', (age) => {
    expect(() => categoriseOwner(age)).toThrow(RangeError);
  });
});

describe('compareTitles', () => {
  const sorted = (...values: string[]) => [...values].sort(compareTitles);

  it('sorts alphabetically, ignoring letter case', () => {
    expect(sorted('cherry', 'Banana', 'apple')).toEqual(['apple', 'Banana', 'cherry']);
  });

  it('sorts numbers naturally', () => {
    expect(sorted('Book 10', 'Book 2', 'Book 1')).toEqual(['Book 1', 'Book 2', 'Book 10']);
  });

  it('does not ignore leading articles ("The Hobbit" sorts under T, as in the screenshot)', () => {
    expect(sorted('The Hobbit', 'Little Red Riding Hood')).toEqual([
      'Little Red Riding Hood',
      'The Hobbit',
    ]);
  });

  it('orders titles that collate as equal deterministically', () => {
    expect(sorted('Éclair', 'Eclair')).toEqual(['Eclair', 'Éclair']);
    expect(sorted('Eclair', 'Éclair')).toEqual(['Eclair', 'Éclair']);
    expect(compareTitles('Same', 'Same')).toBe(0);
  });
});

describe('groupBooksByOwnerCategory', () => {
  describe('with the live upstream payload', () => {
    it('groups and sorts all books (Get Books)', () => {
      expect(groupBooksByOwnerCategory(bookOwnersPayload)).toEqual(expectedAllBooks);
    });

    it('returns only hardcover books (Hardcover only)', () => {
      expect(groupBooksByOwnerCategory(bookOwnersPayload, { type: 'Hardcover' })).toEqual(
        expectedHardcoverBooks,
      );
    });

    it('treats a null filter as no filter', () => {
      expect(groupBooksByOwnerCategory(bookOwnersPayload, { type: null })).toEqual(
        expectedAllBooks,
      );
    });
  });

  it('always returns both categories, adults first, even when empty', () => {
    expect(groupBooksByOwnerCategory([])).toEqual([
      { key: 'adults', label: 'Adults', books: [] },
      { key: 'children', label: 'Children', books: [] },
    ]);
  });

  it('ignores owners with no books', () => {
    expect(titles([adult(), child(['Matilda', 'Paperback'])])).toEqual([[], ['Matilda']]);
  });

  it('lists a title once per category, whoever owns it and in whatever format', () => {
    const owners = [adult(['Hamlet', 'Hardcover']), adult([' hamlet ', 'Paperback'])];
    expect(titles(owners)).toEqual([['Hamlet'], []]);
  });

  it('keeps the first spelling seen, trimmed', () => {
    const owners = [adult(['  The Hobbit ', 'Ebook']), adult(['THE HOBBIT', 'Hardcover'])];
    expect(titles(owners)).toEqual([['The Hobbit'], []]);
  });

  it('lists a title in both categories when adults and children own it', () => {
    const owners = [adult(['Hamlet', 'Hardcover']), child(['Hamlet', 'Paperback'])];
    expect(titles(owners)).toEqual([['Hamlet'], ['Hamlet']]);
  });

  it('includes books of any type when unfiltered, including unknown types', () => {
    expect(titles([adult(['Dune', 'Audiobook'])])).toEqual([['Dune'], []]);
  });

  it('matches the type filter regardless of the stored type casing and padding', () => {
    const owners = [
      adult(['Emma', ' hardcover '], ['Persuasion', 'HARDCOVER'], ['Sanditon', 'Paperback']),
    ];
    expect(titles(owners, { type: 'Hardcover' })).toEqual([['Emma', 'Persuasion'], []]);
  });

  it('includes a title under a filter if any copy matches it', () => {
    const owners = [adult(['Hamlet', 'Paperback']), adult(['Hamlet', 'Hardcover'])];
    expect(titles(owners, { type: 'Hardcover' })).toEqual([['Hamlet'], []]);
  });

  it('does not mutate its input', () => {
    const owners = structuredClone(bookOwnersPayload);
    groupBooksByOwnerCategory(owners, { type: 'Hardcover' });
    expect(owners).toEqual(bookOwnersPayload);
  });

  it('rejects an owner with an invalid age instead of guessing a category', () => {
    expect(() => groupBooksByOwnerCategory([{ age: -5, books: [] }])).toThrow(RangeError);
  });
});
