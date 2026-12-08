import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/ApiError';
import { allBooks } from '../../test/fixtures';
import { describeError, summarise } from './BooksResults';

describe('describeError', () => {
  it('falls back to a generic message for unexpected errors', () => {
    expect(describeError(new TypeError('x is undefined'))).toEqual({
      message: 'Something went wrong. Please try again.',
    });
  });

  it('shows generic copy, not raw status text, for an error without Problem Details', () => {
    const error = new ApiError('http', 'HTTP 502 Bad Gateway', { status: 502 });
    expect(describeError(error).message).toBe('The server had a problem. Please try again.');
  });

  it('never includes a reference for network failures (no request reached the server)', () => {
    expect(describeError(new ApiError('network', 'x')).reference).toBeUndefined();
  });
});

describe('summarise', () => {
  it('describes the view and the number of titles in each category', () => {
    expect(summarise(allBooks)).toBe('All books: 6 owned by adults, 4 owned by children.');
  });
});
