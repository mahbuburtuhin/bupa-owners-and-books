import { expect, test } from '@playwright/test';
import { box, showAllBooks } from './layout.shared';

test.describe('desktop layout (wider than 600px)', () => {
  test('uses the brand blue', async ({ page }) => {
    const { adults, getBooks } = await showAllBooks(page);
    // Move the pointer off "Get Books" (just clicked), or its :hover colour would be measured.
    await page.mouse.move(0, 0);
    const brand = 'rgb(0, 121, 200)';
    await expect(page.getByRole('banner')).toHaveCSS('background-color', brand);
    await expect(adults.getByRole('heading')).toHaveCSS('background-color', brand);
    await expect(getBooks).toHaveCSS('background-color', brand);
  });

  test('shows the categories side by side, as plain columns', async ({ page }) => {
    const { adults, children } = await showAllBooks(page);
    const [a, c] = [await box(adults), await box(children)];

    expect(c.y).toBeCloseTo(a.y, 0);
    expect(c.x).toBeGreaterThan(a.x + a.width);
    await expect(adults).toHaveCSS('border-top-width', '0px');
  });

  test('puts "Hardcover only" to the left of "Get Books", on one row', async ({ page }) => {
    const { getBooks, hardcoverOnly } = await showAllBooks(page);
    const [g, h] = [await box(getBooks), await box(hardcoverOnly)];

    expect(h.x + h.width).toBeLessThan(g.x);
    expect(h.y + h.height / 2).toBeCloseTo(g.y + g.height / 2, 0);
  });

  test('switches to the mobile layout at exactly 600px', async ({ page }) => {
    const { adults, children } = await showAllBooks(page);
    const sideBySide = async () => (await box(children)).y === (await box(adults)).y;

    await page.setViewportSize({ width: 600, height: 900 });
    await expect.poll(sideBySide).toBe(false);
    await page.setViewportSize({ width: 601, height: 900 });
    await expect.poll(sideBySide).toBe(true);
  });
});
