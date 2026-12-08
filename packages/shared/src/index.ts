/**
 * Public API contract between the BFF (`@bupa/server`) and the React client (`@bupa/web`).
 *
 * These zod schemas are the single source of truth: the server uses them to validate and
 * document (OpenAPI) its responses, and the client uses them to parse what it receives, so
 * a contract drift fails loudly instead of rendering incorrect data.
 */
import { z } from 'zod';

/**
 * Book types the API can filter by. The brief only requires "Hardcover only"; add a value here
 * to support another filter. Books of any type are still returned when no filter is applied.
 */
export const FILTER_BOOK_TYPES = ['Hardcover'] as const;
export type FilterBookType = (typeof FILTER_BOOK_TYPES)[number];

/** Owners aged 18 and above are Adults; owners aged 17 and below are Children. */
export const ADULT_MIN_AGE = 18;

/** Category order is part of the contract: the response always lists categories in this order. */
export const CATEGORY_KEYS = ['adults', 'children'] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export const CATEGORY_LABELS: Readonly<Record<CategoryKey, string>> = {
  adults: 'Adults',
  children: 'Children',
};

/** Maps any casing/padding of a filterable type onto its canonical spelling (' hardcover ' -> 'Hardcover'). */
function canonicaliseFilterType(value: string): string {
  const lower = value.trim().toLowerCase();
  return FILTER_BOOK_TYPES.find((type) => type.toLowerCase() === lower) ?? value;
}

/**
 * The `type` query filter, accepted in any letter case and returned in canonical form.
 * The input side is a plain string, so OpenAPI documents it as `type: string`.
 */
export const BookTypeFilterSchema = z
  .string()
  .transform(canonicaliseFilterType)
  .pipe(z.enum(FILTER_BOOK_TYPES))
  .meta({
    description: `Only include books of this type (case-insensitive). One of: ${FILTER_BOOK_TYPES.join(', ')}`,
    examples: ['Hardcover'],
  });

export const BookCategorySchema = z
  .object({
    key: z.enum(CATEGORY_KEYS),
    label: z
      .string()
      .min(1)
      .meta({ examples: ['Adults'] }),
    books: z.array(z.string().min(1)).meta({
      description: 'Unique book titles, sorted alphabetically',
      examples: [['Great Expectations', 'Hamlet']],
    }),
  })
  .meta({ id: 'BookCategory' });
export type BookCategory = z.infer<typeof BookCategorySchema>;

export const BooksResponseSchema = z
  .object({
    categories: z
      .array(BookCategorySchema)
      .meta({ description: 'Every category, always in the order: adults, children' }),
    filter: z.object({
      type: z
        .enum(FILTER_BOOK_TYPES)
        .nullable()
        .meta({ description: 'Applied type filter, if any' }),
    }),
  })
  .meta({ id: 'BooksResponse' });
export type BooksResponse = z.infer<typeof BooksResponseSchema>;

/** RFC 9457 (formerly RFC 7807) Problem Details, returned for every error response. */
export const ProblemDetailsSchema = z
  .object({
    type: z.string().meta({ description: 'URI identifying the problem type' }),
    title: z.string().meta({ description: 'Short, human-readable summary' }),
    status: z.number().int().min(100).max(599),
    detail: z.string().optional(),
    instance: z.string().optional(),
    requestId: z.string().optional().meta({ description: 'Correlates with server logs' }),
  })
  .meta({ id: 'ProblemDetails' });
export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;
