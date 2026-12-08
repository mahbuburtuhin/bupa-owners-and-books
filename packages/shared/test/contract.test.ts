import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  BookTypeFilterSchema,
  BooksResponseSchema,
  CATEGORY_KEYS,
  CATEGORY_LABELS,
  FILTER_BOOK_TYPES,
  ProblemDetailsSchema,
  type BooksResponse,
} from '../src/index.js';

describe('BookTypeFilterSchema', () => {
  it.each(['Hardcover', 'hardcover', 'HARDCOVER', '  hardCover '])(
    'accepts %j and outputs the canonical value',
    (input) => {
      expect(BookTypeFilterSchema.parse(input)).toBe('Hardcover');
    },
  );

  // Only "Hardcover only" is required by the brief, so other types are not valid filters.
  it.each(['', 'Paperback', 'Ebook', 'hard cover'])('rejects %j', (input) => {
    expect(BookTypeFilterSchema.safeParse(input).success).toBe(false);
  });

  it('documents the input as a plain string for OpenAPI', () => {
    const schema = z.toJSONSchema(BookTypeFilterSchema, { io: 'input' });
    expect(schema).toMatchObject({ type: 'string' });
    expect(schema.description).toContain(FILTER_BOOK_TYPES.join(', '));
  });
});

describe('BooksResponseSchema', () => {
  const valid: BooksResponse = {
    categories: [
      { key: 'adults', label: 'Adults', books: ['Great Expectations', 'Hamlet'] },
      { key: 'children', label: 'Children', books: [] },
    ],
    filter: { type: null },
  };

  it('accepts a valid response', () => {
    expect(BooksResponseSchema.parse(valid)).toEqual(valid);
  });

  it('accepts a hardcover-filtered response', () => {
    const filtered = { ...valid, filter: { type: 'Hardcover' } };
    expect(BooksResponseSchema.safeParse(filtered).success).toBe(true);
  });

  it.each([
    ['an unknown category key', { key: 'seniors', label: 'Seniors', books: [] }],
    ['an empty title', { key: 'adults', label: 'Adults', books: [''] }],
    ['a non-string title', { key: 'adults', label: 'Adults', books: [{ name: 'Hamlet' }] }],
  ])('rejects %s', (_case, category) => {
    const result = BooksResponseSchema.safeParse({ ...valid, categories: [category] });
    expect(result.success).toBe(false);
  });

  it('rejects an unsupported filter type', () => {
    const result = BooksResponseSchema.safeParse({ ...valid, filter: { type: 'Paperback' } });
    expect(result.success).toBe(false);
  });
});

describe('ProblemDetailsSchema', () => {
  it('accepts a minimal problem', () => {
    const problem = { type: 'about:blank', title: 'Bad Request', status: 400 };
    expect(ProblemDetailsSchema.parse(problem)).toEqual(problem);
  });

  it('rejects a non-HTTP status', () => {
    const result = ProblemDetailsSchema.safeParse({ type: 'x', title: 'x', status: 42 });
    expect(result.success).toBe(false);
  });
});

describe('categories', () => {
  it('has a label for every category key, in contract order', () => {
    expect(CATEGORY_KEYS).toEqual(['adults', 'children']);
    expect(CATEGORY_KEYS.map((key) => CATEGORY_LABELS[key])).toEqual(['Adults', 'Children']);
  });
});
