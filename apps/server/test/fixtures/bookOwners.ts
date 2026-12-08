import type { BookCategory } from '@bupa/shared';

/**
 * Exact copy of a valid response from
 * `GET https://digitalcodingtest.bupa.com.au/api/v1/bookowners` (captured 2026-12-08).
 * Owner names are kept so the fixture stays identical to the upstream payload.
 */
export const bookOwnersPayload = [
  {
    name: 'Jane',
    age: 23,
    books: [
      { name: 'Hamlet', type: 'Hardcover' },
      { name: 'Wuthering Heights', type: 'Paperback' },
    ],
  },
  { name: 'Charlotte', age: 14, books: [{ name: 'Hamlet', type: 'Paperback' }] },
  {
    name: 'Max',
    age: 25,
    books: [
      { name: 'React: The Ultimate Guide', type: 'Hardcover' },
      { name: "Gulliver's Travels", type: 'Hardcover' },
      { name: 'Jane Eyre', type: 'Paperback' },
      { name: 'Great Expectations', type: 'Hardcover' },
    ],
  },
  { name: 'William', age: 15, books: [{ name: 'Great Expectations', type: 'Hardcover' }] },
  {
    name: 'Charles',
    age: 17,
    books: [
      { name: 'Little Red Riding Hood', type: 'Hardcover' },
      { name: 'The Hobbit', type: 'Ebook' },
    ],
  },
];

/** "Get Books": matches the desktop and mobile screenshots in the brief. */
export const expectedAllBooks: BookCategory[] = [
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

/** "Hardcover only". */
export const expectedHardcoverBooks: BookCategory[] = [
  {
    key: 'adults',
    label: 'Adults',
    books: ['Great Expectations', "Gulliver's Travels", 'Hamlet', 'React: The Ultimate Guide'],
  },
  {
    key: 'children',
    label: 'Children',
    books: ['Great Expectations', 'Little Red Riding Hood'],
  },
];
