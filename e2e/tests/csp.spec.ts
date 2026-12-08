import { expect, test } from '@playwright/test';
import { titlesUnder } from './support';

test('runs the whole flow under the production CSP without violations', async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction('reportCspViolation', (violation: string) =>
    violations.push(violation),
  );
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as unknown as { reportCspViolation: (v: string) => void })
        .reportCspViolation;
      report(
        `${event.violatedDirective} blocked ${event.blockedURI || 'inline'} (${event.sourceFile})`,
      );
    });
  });

  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("script-src 'self'");

  await page.getByRole('button', { name: 'Get Books' }).click();
  await expect(titlesUnder(page, 'Books owned by Adults')).toHaveCount(6);
  await page.getByRole('button', { name: 'Hardcover only' }).click();
  await expect(titlesUnder(page, 'Hardcover Books owned by Adults')).toHaveCount(4);

  expect(violations).toEqual([]);
});
