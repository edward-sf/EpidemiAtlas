import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

test('Virginia: header, scorecard, counties', async ({ page }) => {
  expect((await page.goto('/atlas/virginia'))?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Virginia');
  await expect(page.getByRole('img', { name: 'Location of Virginia within the United States' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore Virginia on Map' })).toHaveAttribute('href', '/explore?metric=diabetes&state=VA');
  const row = page.getByRole('row', { name: /Diagnosed Diabetes/ });
  await expect(row).toContainText('15.1%');
  await expect(row).toContainText('95% CI 14.1–16.1');
  await expect(row).toContainText('Above US');
  await expect(row).toContainText('1st highest of 4');
  await expect(row).toContainText('2023 survey');
  await expect(row.getByRole('link', { name: 'Map Diagnosed Diabetes' })).toHaveAttribute('href', '/explore?metric=diabetes&state=VA');
  await expect(page.getByText('Survey Estimate · BRFSS').first()).toBeVisible();
  await expect(page.getByText('US · CDC PLACES').first()).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(6); // 5 domains + counties
  // The nation's figure is a column of the label, under its own source.
  await expect(row.getByRole('cell').nth(1).locator('[data-adj="aa"]')).toHaveText(/^\d+\.\d%\s*95% CI \d/);
  const first = page.getByRole('table', { name: 'Chronic Conditions' });
  await expect(first.getByRole('columnheader', { name: 'Virginia Survey Estimate · BRFSS' })).toBeVisible();
  await expect(first.getByRole('columnheader', { name: 'United States US · CDC PLACES' })).toBeVisible();
  await expect(page.locator('.label').getByRole('table')).toHaveCount(5);
  await expect(page.locator('main').getByText(/\b(Table|Figure) \d/)).toHaveCount(0);
});

test('title comes before the rail in reading and focus order', async ({ page }) => {
  await page.goto('/atlas/virginia');
  await expect(page.getByRole('heading').first()).toHaveText('Virginia');
  const focusable = page.locator('main').locator('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])');
  await expect(focusable.first()).toHaveText('Atlas');
});

test('trailing slash redirects', async ({ request }) => {
  const res = await request.get('/atlas/virginia/', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toMatch(/\/atlas\/virginia$/);
});

test('crude switch changes figures without a request', async ({ page }) => {
  await page.goto('/atlas/virginia');
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByRole('radio', { name: 'Crude' }).check();
  const row = page.getByRole('row', { name: /Diagnosed Diabetes/ });
  await expect(row).toContainText('16.1%');
  await expect(row.getByText('15.1%')).toBeHidden();
  expect(requests).toEqual([]);
});

test('not published row', async ({ page }) => {
  await page.goto('/atlas/virginia');
  const row = page.getByRole('row', { name: /Short Sleep/ });
  await expect(row.getByRole('cell').nth(0)).toHaveText('No state survey estimate published');
  await expect(row.getByRole('link', { name: /^Map/ })).toHaveAttribute('href', '/explore?metric=short-sleep&state=VA');
  await expect(page.locator('#table-health-behaviors .notes')).toContainText('No state survey estimate published: BRFSS Prevalence & Trends publishes no state table for short sleep duration.');
});

test('Kentucky shows the earlier survey year', async ({ page }) => {
  await page.goto('/atlas/kentucky');
  await expect(page.getByRole('row', { name: /Diagnosed Diabetes/ })).toContainText('Earlier survey year (2022)');
});

test('county table filters and sorts', async ({ page }) => {
  await page.goto('/atlas/virginia');
  const counties = page.getByRole('table', { name: 'Counties' });
  await page.getByRole('searchbox', { name: 'Filter counties' }).fill('city');
  await expect(counties.getByRole('row')).toHaveCount(2); // header + Fairfax city
  await expect(page.getByRole('status', { name: 'Table results' })).toHaveText('Showing 1 of 3');
  await page.getByRole('searchbox', { name: 'Filter counties' }).fill('');
  await counties.getByRole('button', { name: 'Population' }).click();
  await expect(counties.getByRole('columnheader', { name: 'Population' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(counties.getByRole('row').nth(1)).toContainText('Fairfax city');
});

test('copy citation', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/atlas/virginia');
  await page.getByRole('button', { name: 'Copy Citation' }).click();
  await expect(page.getByRole('status', { name: 'Copy status' })).toHaveText('Citation copied.');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Centers for Disease Control and Prevention\. BRFSS Prevalence & Trends Data \(BRFSS .+, http:\/\/localhost:8787\/atlas\/virginia, data build .+, accessed \d{4}-\d{2}-\d{2}\.$/);
});

test('copy citation when the clipboard is refused', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }));
  await page.goto('/atlas/virginia');
  await page.getByRole('button', { name: 'Copy Citation' }).click();
  await expect(page.getByRole('status', { name: 'Copy status' })).toHaveText('Copy failed. The citation is selected: press Ctrl or Cmd + C.');
  expect(await page.evaluate(() => getSelection()!.toString())).toContain('BRFSS Prevalence & Trends Data');
});

test('DC state page explains its two pages', async ({ page }) => {
  expect((await page.goto('/atlas/district-of-columbia'))?.status()).toBe(200);
  await expect(page.getByText('The District of Columbia also has a county-equivalent page. This page shows BRFSS survey estimates; that page shows CDC PLACES modeled estimates, so the figures can differ slightly.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the county-equivalent page' })).toHaveAttribute('href', '/atlas/district-of-columbia/district-of-columbia');
});

test('Virginia: table notes and the contents list', async ({ page }) => {
  await page.goto('/atlas/virginia');
  await expect(page.locator('.lt').first().locator('.notes')).toContainText('Source: BRFSS, state survey estimates; CDC PLACES, US benchmark.');
  await expect(page.getByRole('navigation', { name: 'On this page' }).getByRole('link')).toHaveText(['Chronic Conditions', 'Health Behaviors', 'Preventive Care', 'General Health Status', 'Disability', 'Counties', 'Sources and citation']);
});

test('headnotes name the population exception and the counties table its year', async ({ page }) => {
  await page.goto('/atlas/virginia');
  await expect(page.locator('.lt.ind').first().locator('.headnote')).toContainText('except where “About this measure” names another group');
  await page.goto('/atlas/kentucky');
  const head = page.getByRole('table', { name: 'Counties' }).locator('.headnote');
  await expect(head).toContainText('2022');
  await expect(head).toContainText('Not affected by the estimate switch above.');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: state pages`, async ({ browser }) => {
    // axe needs a page from an explicit context, not browser.newPage().
    const page = await (await browser.newContext({ colorScheme })).newPage();
    for (const path of ['/atlas/virginia', '/atlas/kentucky']) {
      await page.goto(path);
      await expectNoA11yViolations(page);
    }
  });
}

test('laptop 1280px: every column of a state\'s tables is on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/atlas/virginia');
  const regions = page.locator('.lt.ind .scroll');
  expect(await regions.count()).toBe(5);
  expect(await regions.evaluateAll((rs) => rs.filter((r) => r.scrollWidth > r.clientWidth).length)).toBe(0);
  const box = (await page.getByRole('columnheader', { name: 'Map' }).first().boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(1280);
  await expect(page.getByText('This table continues sideways').first()).toBeHidden();
});
