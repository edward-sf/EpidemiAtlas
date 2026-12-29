import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

test('Fayette County, Kentucky: backfilled profile', async ({ page }) => {
  expect((await page.goto('/atlas/kentucky/fayette-county'))?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fayette County, Kentucky');
  await expect(page.getByText('FIPS 21067')).toBeVisible();
  await expect(page.getByText('Medium metro')).toBeVisible();
  const row = page.getByRole('row', { name: /Diagnosed Diabetes/ });
  for (const t of ['9.8%', '95% CI 8.3–11.3', 'Below US', '2nd highest of 2', 'Higher than 0% of US counties', '2022 survey', 'Earlier survey year (2022)'])
    await expect(row).toContainText(t);
  await expect(row.getByRole('img')).toHaveAccessibleName(/County · CDC PLACES 9\.8%.*State · BRFSS 10\.1%.*US · CDC PLACES 14\.0%/);
  await expect(row.getByRole('link', { name: 'Map Diagnosed Diabetes' })).toHaveAttribute('href', '/explore?metric=diabetes&state=KY&fips=21067');
  await expect(page.getByText('Modeled Estimate · CDC PLACES').first()).toBeVisible();
  // The state's and the nation's figures are columns of the label, each under its own source.
  await expect(row.getByRole('cell').nth(1)).toContainText('10.1%');
  await expect(row.getByRole('cell').nth(2)).toContainText('14.0%');
  const first = page.getByRole('table', { name: 'Chronic Conditions' });
  await expect(first.getByRole('columnheader', { name: 'Fayette County Modeled Estimate · CDC PLACES' })).toBeVisible();
  await expect(first.getByRole('columnheader', { name: 'Kentucky Survey Estimate · BRFSS' })).toBeVisible();
  await expect(first.getByRole('columnheader', { name: 'United States US · CDC PLACES' })).toBeVisible();
});

test('title comes before the rail in reading and focus order', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  await expect(page.getByRole('heading').first()).toHaveText('Fayette County, Kentucky');
  const focusable = page.locator('main').locator('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])');
  await expect(focusable.first()).toHaveText('Atlas');
});

test('missing value is text, never a number', async ({ page }) => {
  await page.goto('/atlas/connecticut/south-central-connecticut-planning-region');
  const row = page.getByRole('row', { name: /Stroke/ });
  // The measure is a row header, so cell 0 is the first figure cell.
  await expect(row.getByRole('cell').nth(0)).toHaveText('No estimate published');
  await expect(row.getByRole('img')).toHaveCount(0);
  await expect(page.getByText('No comparable counties.')).toBeVisible();
});

test('state marker is omitted when the state row is not published', async ({ page }) => {
  await page.goto('/atlas/virginia/arlington-county');
  const row = page.getByRole('row', { name: /Short Sleep/ });
  await expect(row.getByRole('cell').nth(1).locator('[data-adj="aa"]')).toHaveText('No state survey estimate published');
  await expect(row.getByRole('img')).not.toHaveAccessibleName(/State · BRFSS/);
});

test('locator links to bordering counties, including another state', async ({ page }) => {
  await page.goto('/atlas/virginia/arlington-county');
  const map = page.getByRole('group', { name: 'Map of Virginia counties with Arlington County highlighted' });
  await expect(map.getByRole('link', { name: 'District of Columbia, DC (neighboring state)' }))
    .toHaveAttribute('href', '/atlas/district-of-columbia/district-of-columbia');
  await map.getByRole('link').first().focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/atlas\/.+\/.+/);
});

test('locator clips neighboring-state outlines to its frame', async ({ page }) => {
  // Real DC and Rhode Island neighbors reach far past the state's frame and drew over the rail text.
  await page.goto('/atlas/virginia/arlington-county');
  const map = page.getByRole('group', { name: /^Map of Virginia counties/ });
  await expect(map).toHaveCSS('overflow', 'hidden');
});

test('bordering and peer lists', async ({ page }) => {
  await page.goto('/atlas/virginia/arlington-county');
  const border = page.getByRole('region', { name: 'Bordering counties' });
  await expect(border.getByRole('link', { name: 'District of Columbia, DC' })).toHaveAttribute('href', '/atlas/district-of-columbia/district-of-columbia');
  await expect(border.getByRole('listitem').filter({ hasText: 'District of Columbia, DC' })).toContainText('Neighboring state');
  await expect(border.getByRole('listitem').filter({ hasText: 'Fairfax County, VA' })).not.toContainText('Neighboring state');
  const peers = page.getByRole('region', { name: 'Comparable urban–rural peers' });
  await expect(peers).toContainText('From the same Census division, because fewer than three comparable counties exist in Virginia.');
  await expect(peers).toContainText('678,972');
  await page.goto('/atlas/virginia/fairfax-county');
  const statePeers = page.getByRole('region', { name: 'Comparable urban–rural peers' });
  await expect(statePeers.getByRole('link', { name: 'Fairfax city, VA' })).toHaveAttribute('href', '/atlas/virginia/fairfax-city');
  await expect(statePeers.locator('.note')).toHaveCount(0);
});

test('DC county page', async ({ page }) => {
  await page.goto('/atlas/district-of-columbia/district-of-columbia');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('District of Columbia (county equivalent)');
  await expect(page.getByRole('row', { name: /Diagnosed Diabetes/ })).toContainText('1 of 1 (District)');
  await expect(page.getByText('Large central metro counties nationwide.')).toBeVisible();
  await expect(page.getByText('also has a state-level page')).toBeVisible();
  await expect(page.getByText('The District of Columbia also has a state-level page. This page shows CDC PLACES modeled estimates; that page shows BRFSS survey estimates, so the figures can differ slightly.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the state-level page' })).toHaveAttribute('href', '/atlas/district-of-columbia');
});

test('other counties carry no District note', async ({ page }) => {
  await page.goto('/atlas/virginia/arlington-county');
  await expect(page.getByText('also has a state-level page')).toHaveCount(0);
});

test('same-named places have separate pages', async ({ request }) => {
  for (const p of ['/atlas/virginia/fairfax-county', '/atlas/virginia/fairfax-city']) expect((await request.get(p)).status()).toBe(200);
});

test('county citation names both releases when backfilled', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  await expect(page.locator('#citation')).toContainText('County Data, fixture-a and fixture-b releases (BRFSS');
});

test('no map library is requested', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.goto('/atlas/virginia/fairfax-city');
  await page.waitForLoadState('networkidle');
  expect(urls.filter((u) => /maplibre|pmtiles|react/i.test(u))).toEqual([]);
});

test('table notes, the contents list and the lists under the label', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  const notes = page.locator('.lt').first().locator('.notes');
  await expect(notes).toContainText('Source: CDC PLACES, county modeled estimates; BRFSS, state survey estimates.');
  await expect(notes).toContainText('Earlier survey year: the primary survey year has no published estimate');
  const contents = page.getByRole('navigation', { name: 'On this page' });
  await expect(contents.getByRole('link')).toHaveText(['Chronic Conditions', 'Health Behaviors', 'Preventive Care', 'General Health Status', 'Disability', 'Bordering counties', 'Comparable urban–rural peers', 'Sources and citation']);
  await contents.getByRole('link', { name: 'Health Behaviors' }).click();
  await expect(page.getByRole('table', { name: 'Health Behaviors' })).toBeInViewport();
  await expect(page.getByRole('region', { name: 'Bordering counties' }).getByRole('link', { name: 'Jefferson County, KY' })).toBeVisible();
});

test('the whole Factbook is one boxed label, with no numbered tables or figures', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/atlas/kentucky/fayette-county');
  const label = page.locator('.label');
  await expect(label).toHaveCSS('border-top-width', '4px');
  for (const inside of [page.getByRole('heading', { level: 1 }), page.getByRole('group', { name: /^Map of Kentucky counties/ }), page.getByRole('radio', { name: 'Crude' }), page.getByRole('table', { name: 'Disability' })])
    await expect(label.locator(inside)).toHaveCount(1);
  await expect(page.locator('main').getByText(/\b(Table|Figure) \d/)).toHaveCount(0);
  // The first screen names the place and reaches the first figures.
  await expect(page.getByRole('row', { name: /Diagnosed Diabetes/ })).toBeInViewport();
});

test('the label keeps its measure on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/atlas/kentucky/fayette-county');
  expect((await page.locator('.label').boundingBox())!.width).toBeCloseTo(1296, 0);
});

test('phone: Measure and Estimate fit at rest, and the table says it continues', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/atlas/kentucky/fayette-county');
  const cell = page.getByRole('row', { name: /Diagnosed Diabetes/ }).getByRole('cell').nth(0);
  const box = (await cell.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(page.getByText('This table continues sideways').first()).toBeVisible();
});

test('headnote names the population exception', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  await expect(page.locator('.lt.ind').first().locator('.headnote')).toContainText('except where “About this measure” names another group');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: county pages`, async ({ browser }) => {
    // axe needs a page from an explicit context, not browser.newPage().
    const page = await (await browser.newContext({ colorScheme })).newPage();
    for (const path of [
      '/atlas/kentucky/fayette-county',
      '/atlas/connecticut/south-central-connecticut-planning-region',
      '/atlas/district-of-columbia/district-of-columbia',
    ]) {
      expect((await page.goto(path))?.status()).toBe(200);
      await expectNoA11yViolations(page);
    }
  });
}

// Laptop widths: a county's seven-column table must fit, because "Survey year" is a caveat and "Map" is the way to the Explorer.
const overflowing = (page: import('@playwright/test').Page) =>
  page.locator('.lt.ind .scroll').evaluateAll((regions) => regions.filter((r) => r.scrollWidth > r.clientWidth).length);
// Text that pokes out of its own cell would run under the next column.
const spilling = (page: import('@playwright/test').Page) =>
  page.locator('.lt.ind tbody td').evaluateAll((cells) =>
    cells.filter((td) => {
      const edge = td.getBoundingClientRect().right + 0.5;
      return [...td.querySelectorAll('span, a, svg')].some((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > edge; });
    }).length);

for (const width of [1280, 1366]) {
  test(`laptop ${width}px: every column of a county's tables is on screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/atlas/kentucky/fayette-county');
    expect(await page.locator('.lt.ind .scroll').count()).toBe(5);
    expect(await overflowing(page)).toBe(0);
    for (const name of ['Survey year', 'Map']) {
      const box = (await page.getByRole('columnheader', { name }).first().boundingBox())!;
      expect(box.x + box.width, name).toBeLessThanOrEqual(width);
    }
    await expect(page.getByText('This table continues sideways').first()).toBeHidden();
    expect(await spilling(page)).toBe(0);
    for (const adj of ['Crude', 'Age-adjusted']) {
      await page.getByLabel(adj).check();
      expect(await spilling(page), adj).toBe(0);
    }
  });
}

test('narrower than the table: the notice sits above the columns, where it is read first', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/atlas/kentucky/fayette-county');
  expect(await overflowing(page)).toBe(5);
  const first = page.locator('.lt.ind').first();
  const notice = first.getByText('This table continues sideways: Kentucky, United States, Compared with US, Rank, National position, Survey year, Map.');
  await expect(notice).toBeVisible();
  const [noticeBox, headBox, capBox] = [await notice.boundingBox(), await first.getByRole('columnheader', { name: 'Measure' }).boundingBox(), await first.locator('.cap').boundingBox()];
  expect(noticeBox!.y).toBeGreaterThan(capBox!.y);
  expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(headBox!.y);
  // It stays put while the table scrolls sideways, as the caption does.
  await first.locator('.scroll').evaluate((r) => { r.scrollLeft = 200; });
  expect((await notice.boundingBox())!.x).toBeCloseTo(noticeBox!.x, 0);
});

test('the state and US intervals do not repeat "95% CI" on screen, and still carry it', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  const row = page.getByRole('row', { name: /Diagnosed Diabetes/ });
  const own = row.locator('td.fig.est [data-adj="aa"] .ci');
  await expect(own).toHaveText(/^95% CI \d/);
  await expect(own.locator('.vh')).toHaveCount(0);
  for (const cell of await row.locator('td.fig:not(.est)').all()) {
    const ci = cell.locator('[data-adj="aa"] .ci');
    await expect(ci).toHaveText(/^95% CI \d/);
    await expect(ci.locator('.vh')).toHaveText('95% CI ');
    expect((await ci.locator('.vh').boundingBox())!.width).toBeLessThanOrEqual(1);
  }
});

test('on a phone the measure stays in view while the other columns scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/atlas/kentucky/fayette-county');
  const region = page.getByRole('region', { name: 'Chronic Conditions' });
  const name = region.getByRole('rowheader').first();
  const before = (await name.boundingBox())!.x;
  await region.evaluate((r) => (r.scrollLeft = 400));
  expect(await region.evaluate((r) => r.scrollLeft)).toBe(400);
  expect((await name.boundingBox())!.x).toBe(before);
  // What scrolls passes under it, not over it.
  const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await expect(name).toHaveCSS('background-color', canvas);
});

test('the two lists under the label line up, and each ends with a footnote', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/atlas/virginia/arlington-county');
  const [border, peers] = [page.getByRole('region', { name: 'Bordering counties' }), page.getByRole('region', { name: 'Comparable urban–rural peers' })];
  const y = async (l: ReturnType<typeof border.locator>) => Math.round((await l.boundingBox())!.y);
  expect(await y(peers.getByRole('heading'))).toBe(await y(border.getByRole('heading')));
  expect(await y(peers.getByRole('list'))).toBe(await y(border.getByRole('list')));
  await expect(border.locator('.foot')).toHaveText('Source: US Census Bureau county adjacency file, fixture.');
  await expect(peers.locator('.foot')).toHaveText('Up to six counties in the same urban–rural class (NCHS), closest in population; from the same state where at least three exist. From the same Census division, because fewer than three comparable counties exist in Virginia.');
  // What used to sit over the list is under it, so the two lists start level.
  await expect(peers.locator('.note')).toHaveCount(0);
});
