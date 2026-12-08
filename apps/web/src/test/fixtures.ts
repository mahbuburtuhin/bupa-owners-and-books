import type { BooksResponse, ProblemDetails } from '@bupa/shared';

/** What the BFF returns for "Get Books" with the live upstream data (see the screenshots). */
export const allBooks: BooksResponse = {
  categories: [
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
  ],
  filter: { type: null },
};

/** What the BFF returns for "Hardcover only". */
export const hardcoverBooks: BooksResponse = {
  categories: [
    {
      key: 'adults',
      label: 'Adults',
      books: ['Great Expectations', "Gulliver's Travels", 'Hamlet', 'React: The Ultimate Guide'],
    },
    { key: 'children', label: 'Children', books: ['Great Expectations', 'Little Red Riding Hood'] },
  ],
  filter: { type: 'Hardcover' },
};

export const upstreamUnavailable: ProblemDetails = {
  type: '/problems/upstream-unavailable',
  title: 'Book data is temporarily unavailable',
  status: 502,
  instance: '/api/v1/books',
  requestId: 'req-502-abc',
};
