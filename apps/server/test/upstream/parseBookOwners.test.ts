import { describe, expect, it } from 'vitest';
import { UpstreamError } from '../../src/errors.js';
import { parseBookOwners } from '../../src/upstream/parseBookOwners.js';
import { bookOwnersPayload } from '../fixtures/bookOwners.js';
import {
  partialPayloadEmptyBooksKey,
  partialPayloadUpperCaseKeys,
} from '../fixtures/upstreamResponses.js';

/** Parses and returns the UpstreamError thrown (fails the test if none is thrown). */
function rejectionFor(payload: unknown): UpstreamError {
  try {
    parseBookOwners(payload);
  } catch (error) {
    if (error instanceof UpstreamError) return error;
    throw error;
  }
  throw new Error('Expected parseBookOwners to throw an UpstreamError');
}

describe('parseBookOwners', () => {
  it('maps a valid payload to owners with ages and books, dropping owner names', () => {
    const owners = parseBookOwners(bookOwnersPayload);
    expect(owners).toHaveLength(5);
    expect(owners[0]).toEqual({
      age: 23,
      books: [
        { name: 'Hamlet', type: 'Hardcover' },
        { name: 'Wuthering Heights', type: 'Paperback' },
      ],
    });
    expect(JSON.stringify(owners)).not.toContain('Jane"');
    expect(owners.every((owner) => !('name' in owner))).toBe(true);
  });

  it('accepts an empty list of owners', () => {
    expect(parseBookOwners([])).toEqual([]);
  });

  it('treats books: null as an owner with no books', () => {
    expect(parseBookOwners([{ name: 'A', age: 30, books: null }])).toEqual([
      { age: 30, books: [] },
    ]);
  });

  it('trims book names and types', () => {
    expect(
      parseBookOwners([{ age: 30, books: [{ name: ' Emma ', type: ' Hardcover ' }] }]),
    ).toEqual([{ age: 30, books: [{ name: 'Emma', type: 'Hardcover' }] }]);
  });

  it('ignores unknown extra fields', () => {
    const payload = [
      { age: 30, isbn: 'x', books: [{ name: 'Emma', type: 'Hardcover', pages: 3 }] },
    ];
    expect(parseBookOwners(payload)).toEqual([
      { age: 30, books: [{ name: 'Emma', type: 'Hardcover' }] },
    ]);
  });

  describe('rejects the captured partial payloads as retryable failures', () => {
    it.each([
      ['books under an empty key', partialPayloadEmptyBooksKey],
      ['upper-case owner keys', partialPayloadUpperCaseKeys],
    ])('%s', (_case, body) => {
      const error = rejectionFor(JSON.parse(body));
      expect(error.retryable).toBe(true);
      expect(error.statusCode).toBe(502);
    });
  });

  it.each([
    ['an object', { owners: [] }],
    ['a string', 'Too many requests'],
    ['null', null],
    ['a missing books key', [{ age: 30 }]],
    ['a missing age', [{ books: [] }]],
    ['a negative age', [{ age: -1, books: [] }]],
    ['a non-integer age', [{ age: 17.5, books: [] }]],
    ['an age as a string', [{ age: '23', books: [] }]],
    ['a book with an empty name', [{ age: 30, books: [{ name: '  ', type: 'Hardcover' }] }]],
    ['a book without a type', [{ age: 30, books: [{ name: 'Emma' }] }]],
  ])('rejects %s', (_case, payload) => {
    expect(rejectionFor(payload).retryable).toBe(true);
  });

  it('rejects the whole payload when only one record is invalid', () => {
    const payload = [...bookOwnersPayload, { name: 'Bad', AGE: 40, books: [] }];
    expect(rejectionFor(payload).details).toEqual([
      '5.age: Invalid input: expected number, received undefined',
    ]);
  });

  it('reports issue paths without values or owner names, capped at five', () => {
    const payload = Array.from({ length: 8 }, () => ({ name: 'Secret Name', age: 'Secret Age' }));
    const error = rejectionFor(payload);
    expect(error.message).toContain('16 issue(s)');
    expect(error.details).toHaveLength(5);
    expect(error.details[0]).toMatch(/^0\.age: /);
    expect(JSON.stringify(error.details) + error.message).not.toMatch(/Secret/);
  });

  it('labels root-level issues', () => {
    expect(rejectionFor({}).details[0]).toMatch(/^\(root\): /);
  });
});
