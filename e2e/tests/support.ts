import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';

export const ALL_BOOKS = {
  adults: [
    'Great Expectations',
    "Gulliver's Travels",
    'Hamlet',
    'Jane Eyre',
    'React: The Ultimate Guide',
    'Wuthering Heights',
  ],
  children: ['Great Expectations', 'Hamlet', 'Little Red Riding Hood', 'The Hobbit'],
};

export const HARDCOVER_BOOKS = {
  adults: ['Great Expectations', "Gulliver's Travels", 'Hamlet', 'React: The Ultimate Guide'],
  children: ['Great Expectations', 'Little Red Riding Hood'],
};

export type UpstreamMode = '500' | 'empty' | 'partial' | 'flaky';

/**
 * Makes the stub upstream misbehave for this page's book requests. The browser sends an
 * `x-request-id` that the BFF forwards upstream, so the whole real stack handles the failure.
 * Returns the request ID, which the UI should show as the error reference.
 */
export async function upstreamWill(page: Page, mode: UpstreamMode): Promise<string> {
  const requestId = `e2e-upstream-${mode}-${randomUUID()}`;
  await page.route('**/api/v1/books**', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-request-id': requestId } }),
  );
  return requestId;
}

/** The book titles shown under a heading. */
export function titlesUnder(page: Page, heading: string) {
  return page.getByRole('region', { name: heading }).getByRole('listitem');
}
