import { expect, test } from '@playwright/test';
import { ALL_BOOKS, HARDCOVER_BOOKS, titlesUnder, upstreamWill } from './support';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test.describe('Get Books and Hardcover only', () => {
  test('asks the user to choose a view before loading anything', async ({ page }) => {
    await expect(page.getByRole('banner')).toHaveText('Owners and Books');
    await expect(page.getByRole('status')).toHaveText('Select Get Books to see the list.');
    await expect(page.getByRole('region')).toHaveCount(0);
  });

  test('lists every book, then hardcover books only, then every book again', async ({ page }) => {
    await page.getByRole('button', { name: 'Get Books' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Books owned by Adults',
      'Books owned by Children',
    ]);
    await expect(titlesUnder(page, 'Books owned by Adults')).toHaveText(ALL_BOOKS.adults);
    await expect(titlesUnder(page, 'Books owned by Children')).toHaveText(ALL_BOOKS.children);

    await page.getByRole('button', { name: 'Hardcover only' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Hardcover Books owned by Adults',
      'Hardcover Books owned by Children',
    ]);
    await expect(titlesUnder(page, 'Hardcover Books owned by Adults')).toHaveText(
      HARDCOVER_BOOKS.adults,
    );
    await expect(titlesUnder(page, 'Hardcover Books owned by Children')).toHaveText(
      HARDCOVER_BOOKS.children,
    );

    await page.getByRole('button', { name: 'Get Books' }).click();
    await expect(titlesUnder(page, 'Books owned by Adults')).toHaveText(ALL_BOOKS.adults);
  });

  test('works with the keyboard alone', async ({ page }) => {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Get Books' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(titlesUnder(page, 'Books owned by Adults')).toHaveText(ALL_BOOKS.adults);

    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Hardcover only' })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(titlesUnder(page, 'Hardcover Books owned by Adults')).toHaveText(
      HARDCOVER_BOOKS.adults,
    );
  });
});

test.describe('when the upstream misbehaves', () => {
  test('explains a failure with its reference, and recovers with Try again', async ({ page }) => {
    const requestId = await upstreamWill(page, '500');
    await page.getByRole('button', { name: 'Get Books' }).click();

    const alert = page.getByRole('alert');
    await expect(alert).toContainText('We couldn’t load the books');
    await expect(alert).toContainText('Book data is temporarily unavailable. Please try again.');
    await expect(alert).toContainText(`Reference: ${requestId}`);

    await page.unrouteAll();
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect(titlesUnder(page, 'Books owned by Adults')).toHaveText(ALL_BOOKS.adults);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('never shows a partial upstream payload as if it were complete', async ({ page }) => {
    await upstreamWill(page, 'partial');
    await page.getByRole('button', { name: 'Get Books' }).click();

    await expect(page.getByRole('alert')).toContainText('Book data is temporarily unavailable');
    await expect(page.getByRole('region')).toHaveCount(0);
  });

  test('hides a transient upstream failure by retrying', async ({ page }) => {
    await upstreamWill(page, 'flaky');
    await page.getByRole('button', { name: 'Get Books' }).click();

    await expect(titlesUnder(page, 'Books owned by Adults')).toHaveText(ALL_BOOKS.adults);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test('shows the live upstream data @live', async ({ page }) => {
  await page.getByRole('button', { name: 'Get Books' }).click();
  await expect(titlesUnder(page, 'Books owned by Adults')).toHaveText(ALL_BOOKS.adults, {
    timeout: 20_000,
  });
  await page.getByRole('button', { name: 'Hardcover only' }).click();
  await expect(titlesUnder(page, 'Hardcover Books owned by Children')).toHaveText(
    HARDCOVER_BOOKS.children,
    { timeout: 20_000 },
  );
});
