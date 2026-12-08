import { expect, test } from '@playwright/test';
import { box, showAllBooks } from './layout.shared';

test.describe('mobile layout (600px or less)', () => {
  test('stacks the categories as cards', async ({ page }) => {
    const { adults, children } = await showAllBooks(page);
    const [a, c] = [await box(adults), await box(children)];

    expect(c.y).toBeGreaterThanOrEqual(a.y + a.height);
    await expect(adults).toHaveCSS('border-top-width', '2px');
    await expect(adults).toHaveCSS('box-shadow', /5px 5px 0px/);
  });

  test('puts "Get Books" above "Hardcover only"', async ({ page }) => {
    const { getBooks, hardcoverOnly } = await showAllBooks(page);
    const [g, h] = [await box(getBooks), await box(hardcoverOnly)];

    expect(h.y).toBeGreaterThan(g.y + g.height);
  });
});
