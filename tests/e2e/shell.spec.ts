import { test, expect } from '@playwright/test';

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
