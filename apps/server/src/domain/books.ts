/**
 * Core business rules: which age category an owner is in, and how their books are listed.
 * Pure functions with no I/O, so they are easy to test and reason about.
 */
import {
  ADULT_MIN_AGE,
  CATEGORY_KEYS,
  CATEGORY_LABELS,
  type BookCategory,
  type CategoryKey,
  type FilterBookType,
} from '@bupa/shared';

/** A book as reported by the upstream API, after validation. */
export interface OwnedBook {
  readonly name: string;
  readonly type: string;
}

/**
 * A book owner, after validation. Owner names are deliberately not part of the domain model:
 * nothing needs them, so they never leave the upstream client (see ADR 0005).
 */
export interface BookOwner {
  readonly age: number;
  readonly books: readonly OwnedBook[];
}

export interface GroupBooksOptions {
  /** Only include books of this type. `null` or omitted means all books. */
  readonly type?: FilterBookType | null;
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

/** Owners aged 18 and above are Adults; owners aged 17 and below are Children. */
export function categoriseOwner(age: number): CategoryKey {
  if (!Number.isInteger(age) || age < 0) {
    throw new RangeError(`Owner age must be a non-negative integer, received ${age}`);
  }
  return age >= ADULT_MIN_AGE ? 'adults' : 'children';
}

/**
 * Alphabetical order: case-insensitive, natural number order ("Book 2" before "Book 10"),
 * leading articles kept ("The Hobbit" sorts under T). Titles that collate as equal
 * ("Eclair" / "Éclair") fall back to code-point order so the result is deterministic.
 */
export function compareTitles(a: string, b: string): number {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

/** Identity of a title: "Hamlet", " hamlet " and "HAMLET" are the same book. */
function titleKey(title: string): string {
  return title.trim().toLocaleLowerCase('en');
}

function normaliseType(type: string): string {
  return type.trim().toLowerCase();
}

/**
 * Lists every owner's books under their age category, optionally filtered by book type.
 *
 * - Each category lists a title once (trimmed, case-insensitive), keeping the first spelling
 *   seen. A title owned by both an adult and a child appears in both categories.
 * - The type filter is case-insensitive and ignores surrounding whitespace.
 * - Titles are sorted with {@link compareTitles}.
 * - Both categories are always returned, in {@link CATEGORY_KEYS} order, even when empty.
 *
 * @throws RangeError if an owner's age is not a non-negative integer. Callers are expected
 *   to pass validated data, so this signals a bug rather than bad upstream input.
 */
export function groupBooksByOwnerCategory(
  owners: readonly BookOwner[],
  { type = null }: GroupBooksOptions = {},
): BookCategory[] {
  const typeFilter = type === null ? null : normaliseType(type);

  // A Record (not a Map) so TypeScript guarantees a bucket for every category key.
  const titlesByCategory: Record<CategoryKey, Map<string, string>> = {
    adults: new Map(),
    children: new Map(),
  };

  for (const owner of owners) {
    const titles = titlesByCategory[categoriseOwner(owner.age)];
    for (const book of owner.books) {
      if (typeFilter !== null && normaliseType(book.type) !== typeFilter) continue;

      const key = titleKey(book.name);
      if (!titles.has(key)) titles.set(key, book.name.trim());
    }
  }

  return CATEGORY_KEYS.map((key) => ({
    key,
    label: CATEGORY_LABELS[key],
    books: [...titlesByCategory[key].values()].sort(compareTitles),
  }));
}
