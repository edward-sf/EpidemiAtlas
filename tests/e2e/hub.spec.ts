import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

test('hub content', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Public health data for every US county');
  await expect(page.getByText('32 indicators · 3 states and DC · 8 counties')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Virginia', exact: true })).toHaveAttribute('href', '/atlas/virginia');
  await expect(page.getByRole('link', { name: /Chronic Conditions/ })).toHaveAttribute('href', '/explore?metric=diabetes');
  await expect(page.getByRole('link', { name: /General Health Status/ })).toHaveAttribute('href', '/explore?metric=fair-poor-health');
  await page.getByRole('button', { name: 'Search a county, state or health topic' }).click();
  await expect(page.getByRole('combobox')).toBeFocused();
});

test('pulse draws and switches measure', async ({ page }) => {
  await page.goto('/');
  const pulse = page.locator('ea-pulse');
  await pulse.scrollIntoViewIfNeeded();
  await expect(pulse).toHaveAttribute('data-state', 'drawn');
  await expect(pulse).toContainText('County range 9.8%–19.3%, median 14.7% (age-adjusted, 8 counties)');
  await pulse.getByRole('button', { name: 'Obesity' }).click();
  await expect(pulse.getByRole('button', { name: 'Obesity' })).toHaveAttribute('aria-pressed', 'true');
  await expect(pulse.getByRole('link', { name: /Open Obesity in the Data Explorer/ })).toHaveAttribute('href', '/explore?metric=obesity');
  await expect(pulse.getByRole('img')).toHaveAccessibleName('County map of Adult Obesity, age-adjusted');
  // the canvas is blank while a measure loads, so wait for the new map
  await expect(pulse).toHaveAttribute('data-state', 'drawn');
  // the canvas is not blank
  expect(await pulse.locator('canvas').evaluate((c: HTMLCanvasElement) =>
    c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v) => v !== 0))).toBe(true);
});

test('pulse says how many counties use an earlier survey year', async ({ page }) => {
  await page.goto('/');
  const pulse = page.locator('ea-pulse');
  await expect(pulse.locator('figcaption')).toHaveText('Figure 1. Diagnosed Diabetes by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.');
  await expect(pulse).toContainText('(age-adjusted, 8 counties) 2 counties use an earlier survey year.');
  await pulse.getByRole('button', { name: 'Obesity' }).click();
  await expect(pulse.locator('figcaption')).toHaveText('Figure 1. Adult Obesity by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.');
});

test('pulse clears the map while another measure loads', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/data/metrics/obesity.json', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/');
  const pulse = page.locator('ea-pulse');
  const canvas = pulse.locator('canvas');
  const painted = () => canvas.evaluate((c: HTMLCanvasElement) =>
    c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v !== 0));
  await pulse.scrollIntoViewIfNeeded();
  await expect(pulse).toHaveAttribute('data-state', 'drawn');
  await pulse.getByRole('button', { name: 'Obesity' }).click();
  await expect(pulse).toHaveAttribute('data-state', 'loading');
  await expect(canvas).toHaveAttribute('aria-busy', 'true');
  expect(await painted()).toBe(false);
  release();
  await expect(pulse).toHaveAttribute('data-state', 'drawn');
  await expect(canvas).not.toHaveAttribute('aria-busy');
  expect(await painted()).toBe(true);
});

test('pulse refuses data from another build', async ({ page }) => {
  await page.route('**/data/metrics/diabetes.json', async (route) => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, build_id: 'other' } });
  });
  await page.goto('/');
  const pulse = page.locator('ea-pulse');
  await pulse.scrollIntoViewIfNeeded();
  await expect(pulse).toHaveAttribute('data-state', 'refused');
  await expect(pulse.getByRole('status')).toHaveText('The map could not be loaded. The figures below are unaffected.');
  await expect(pulse.locator('canvas')).toBeHidden();
});

test('pulse refuses a file with the wrong jurisdiction count', async ({ page }) => {
  await page.route('**/data/metrics/diabetes.json', async (route) => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, jurisdiction_count: body.jurisdiction_count + 1 } });
  });
  await page.goto('/');
  const pulse = page.locator('ea-pulse');
  await pulse.scrollIntoViewIfNeeded();
  await expect(pulse).toHaveAttribute('data-state', 'refused');
});

test('pulse refuses when the map file fails to load', async ({ page }) => {
  await page.route('**/data/geo/us-albers.topo.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('/');
  const pulse = page.locator('ea-pulse');
  await pulse.scrollIntoViewIfNeeded();
  await expect(pulse).toHaveAttribute('data-state', 'refused');
  await expect(pulse.getByRole('status')).toHaveText('The map could not be loaded. The figures below are unaffected.');
});

test('without JavaScript every flagship figure is readable and the map is absent', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/');
  const pulse = page.locator('ea-pulse');
  for (const name of ['Diagnosed Diabetes', 'Adult Obesity', 'Current Cigarette Smoking', 'Routine Annual Checkup'])
    await expect(pulse.getByRole('heading', { name })).toBeVisible();
  await expect(pulse.getByText('County range 9.8%–19.3%, median 14.7% (age-adjusted, 8 counties)')).toBeVisible();
  await expect(pulse.locator('canvas')).toBeHidden();
  await expect(pulse.getByRole('button')).toHaveCount(0);
});

test('no WebGL map library on the hub', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await page.locator('ea-pulse').scrollIntoViewIfNeeded();
  await expect(page.locator('ea-pulse')).toHaveAttribute('data-state', 'drawn');
  expect(urls.filter((u) => /maplibre|pmtiles|react/i.test(u))).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: hub`, async ({ browser }) => {
    // axe needs a page from an explicit context, not browser.newPage().
    const page = await (await browser.newContext({ colorScheme })).newPage();
    expect((await page.goto('/'))?.status()).toBe(200);
    await page.locator('ea-pulse').scrollIntoViewIfNeeded();
    await expect(page.locator('ea-pulse')).toHaveAttribute('data-state', 'drawn');
    await expectNoA11yViolations(page);
  });
}
