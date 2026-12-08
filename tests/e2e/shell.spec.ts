import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

test('home page is served', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle(/EpidemiAtlas/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('pipeline public data is served from the fixture', async ({ request }) => {
  const res = await request.get('/data/catalog.json');
  expect((await res.json()).synthetic).toBe(true);
});

test('unknown path returns the 404 page with a 404 status', async ({ page }) => {
  const res = await page.goto('/no-such-page');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});

const { build_id: buildId } = JSON.parse(readFileSync('fixtures/mini/public/data/catalog.json', 'utf8'));

test('shell: skip link, nav, build id, synthetic banner', async ({ page }) => {
  await page.goto('/explore');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Data Explorer' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('contentinfo')).toContainText(`Data build ${buildId}`);
  await expect(page.getByRole('status', { name: 'Data notice' })).toContainText('Synthetic test data');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Data Explorer');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: /explore and 404`, async ({ browser }) => {
    // axe needs a page from an explicit context, not browser.newPage().
    const page = await (await browser.newContext({ colorScheme })).newPage();
    for (const path of ['/explore', '/no-such-page']) {
      await page.goto(path);
      await expectNoA11yViolations(page);
    }
  });
}
