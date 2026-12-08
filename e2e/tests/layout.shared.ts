import { expect, type Page } from '@playwright/test';
import { titlesUnder } from './support';

/** Opens the page with every book shown, and returns the elements the layout tests measure. */
export async function showAllBooks(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Get Books' }).click();
  await expect(titlesUnder(page, 'Books owned by Children')).toHaveCount(4);

  const adults = page.getByRole('region', { name: 'Books owned by Adults' });
  const children = page.getByRole('region', { name: 'Books owned by Children' });
  const getBooks = page.getByRole('button', { name: 'Get Books' });
  const hardcoverOnly = page.getByRole('button', { name: 'Hardcover only' });
  return { adults, children, getBooks, hardcoverOnly };
}

/** The bounding box of a visible element (throws if it is not rendered). */
export async function box(locator: ReturnType<Page['getByRole']>) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Element is not visible');
  return rect;
}
