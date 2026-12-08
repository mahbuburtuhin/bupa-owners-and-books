import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { titlesUnder, upstreamWill } from './support';

/** Readable violations, including colour contrast (which jsdom can't measure). */
async function violations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations.map(
    ({ id, help, nodes }) =>
      `${id}: ${help} → ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
  );
}

test.describe('accessibility in a real browser (WCAG 2.2 AA, axe)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('before anything is requested', async ({ page }) => {
    expect(await violations(page)).toEqual([]);
  });

  test('showing every book', async ({ page }) => {
    await page.getByRole('button', { name: 'Get Books' }).click();
    await expect(titlesUnder(page, 'Books owned by Adults')).toHaveCount(6);
    expect(await violations(page)).toEqual([]);
  });

  test('showing hardcover books', async ({ page }) => {
    await page.getByRole('button', { name: 'Hardcover only' }).click();
    await expect(titlesUnder(page, 'Hardcover Books owned by Adults')).toHaveCount(4);
    expect(await violations(page)).toEqual([]);
  });

  test('showing an error', async ({ page }) => {
    await upstreamWill(page, '500');
    await page.getByRole('button', { name: 'Get Books' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
});
