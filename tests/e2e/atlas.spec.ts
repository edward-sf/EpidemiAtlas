import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

test('directory lists every state by region', async ({ page }) => {
  expect((await page.goto('/atlas'))?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jurisdiction Atlas');
  await expect(page.getByRole('table', { name: 'Northeast' }).getByRole('link')).toHaveText(['Connecticut']);
  await expect(page.getByRole('table', { name: 'South' }).getByRole('link')).toHaveText(['District of Columbia', 'Kentucky', 'Virginia']);
  await expect(page.getByRole('table', { name: 'Midwest' })).toHaveCount(0);
  await expect(page.locator('main').getByText(/\bTable \d/)).toHaveCount(0);
  await expect(page.getByText('Age-adjusted survey estimates · BRFSS').first()).toBeVisible();
  const va = page.getByRole('row', { name: /Virginia/ });
  for (const t of ['8,715,698', '15.1%']) await expect(va).toContainText(t);
  await va.getByRole('link').click();
  await expect(page).toHaveURL('/atlas/virginia');
});

test('directory: notes, search button', async ({ page }) => {
  await page.goto('/atlas');
  // The fixture's flagship measures are all published, so the not-published note appears only where a cell needs it.
  for (const tbl of await page.locator('.lt').all()) {
    await expect(tbl.locator('.notes')).toContainText('Source: BRFSS, state survey estimates; US Census Bureau, population.');
    const gaps = await tbl.locator('td.none').count();
    await expect(tbl.getByText('No estimate published: BRFSS has no age-adjusted estimate for this state and measure.')).toHaveCount(gaps ? 1 : 0);
    // A missing value is a sentence, never a dash.
    await expect(tbl).not.toContainText('—');
  }
  expect(await page.content()).not.toContain('aria-hidden="true">—<');
  await page.getByRole('button', { name: 'Search any county or state' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('directory marks earlier survey years', async ({ page }) => {
  await page.goto('/atlas');
  // Population, Counties, then the flagship measures; Diagnosed Diabetes is the first.
  const cell = page.getByRole('table', { name: 'South' }).getByRole('row', { name: /Kentucky/ }).getByRole('cell').nth(2);
  await expect(cell.locator('sup')).toHaveText(' note 1');
  await expect(page.locator('.lt').filter({ has: page.getByRole('table', { name: 'South' }) }).locator('.notes')).toContainText('Earlier survey year (2022).');
  await expect(page.locator('.lt').filter({ has: page.getByRole('table', { name: 'Northeast' }) }).locator('.notes')).not.toContainText('Earlier survey year');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: atlas directory`, async ({ browser }) => {
    const page = await (await browser.newContext({ colorScheme })).newPage();
    await page.goto('/atlas');
    await expectNoA11yViolations(page);
  });
}
