import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

test('hub content', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('County Health Facts');
  await expect(page.getByText('8 counties · 3 states and DC')).toBeVisible();
  await expect(page.getByText('32 indicators per county')).toBeVisible();
  await expect(page.getByText('Not a government source', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Virginia', exact: true })).toHaveAttribute('href', '/atlas/virginia');
  await expect(page.getByRole('link', { name: /Chronic Conditions/ })).toHaveAttribute('href', '/explore?metric=diabetes');
  await expect(page.getByRole('link', { name: /General Health Status/ })).toHaveAttribute('href', '/explore?metric=fair-poor-health');
});

test('each domain lists its headline measures under it, with a note on what the figures are', async ({ page }) => {
  await page.goto('/');
  const domains = page.getByRole('region', { name: 'Explore by health domain' });
  const chronic = domains.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Chronic Conditions' }) }).first();
  await expect(chronic).toContainText('12 indicators');
  await expect(chronic.getByRole('listitem')).toHaveText(['Diagnosed Diabetes 14.0%', 'Adult Obesity 14.5%']);
  await expect(domains.locator('.fn')).toHaveText('Under each domain: the US value of its headline measures, age-adjusted, 2023 survey. US · CDC PLACES.');
});

test('the label, down to its footnote, fits a 1440 by 900 screen', async ({ browser }) => {
  // The fixture's "synthetic data" strip takes 37px the real site does not: the screen here is that much taller.
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 937 } })).newPage();
  await page.goto('/');
  // a county whose name sets on one line, as most do; the fixture's opening county has a 41-letter name
  await page.locator('ea-facts').getByRole('combobox', { name: 'County' }).fill('arlington');
  await page.locator('ea-facts').getByRole('combobox', { name: 'County' }).press('Enter');
  await expect(page.locator('ea-facts').getByRole('columnheader').nth(1)).toHaveText('Arlington County');
  await expect(page.locator('ea-facts .fn')).toBeInViewport({ ratio: 1 });
});

test('the three ways in lead to search, the Explorer and the Atlas', async ({ page }) => {
  await page.goto('/');
  const ways = page.getByRole('navigation', { name: 'Ways in' });
  await expect(ways.getByRole('link', { name: 'Map a measure' })).toHaveAttribute('href', '/explore');
  await expect(ways.getByRole('link', { name: 'Browse the Atlas' })).toHaveAttribute('href', '/atlas');
  await ways.getByRole('button', { name: 'Find a place' }).click();
  await expect(page.getByRole('combobox', { name: 'Search places and indicators' })).toBeFocused();
});

const DEFAULT = 'South Central Connecticut Planning Region';

test('the label opens on the county of median population beside the United States', async ({ page }) => {
  await page.goto('/');
  const label = page.locator('ea-facts');
  await expect(label.getByRole('combobox', { name: 'County' })).toHaveValue(`${DEFAULT}, CT`);
  await expect(label.getByRole('columnheader').nth(1)).toHaveText(DEFAULT);
  await expect(label.getByRole('columnheader').nth(2)).toHaveText('United States');
  await expect(label.getByRole('row', { name: 'Diagnosed Diabetes 15.2% 14.0%', exact: true })).toBeVisible();
  await expect(label.getByRole('row', { name: 'Diagnosed Diabetes, 95% confidence interval 13.7–16.7 13.8–14.2', exact: true })).toBeVisible();
  await expect(label.getByRole('row', { name: 'Routine Annual Checkup 23.2% 22.0%', exact: true })).toBeVisible();
  await expect(label.locator('.fn')).toContainText('Age-adjusted, 2023 survey. County figures: Modeled Estimate · CDC PLACES. United States figures: US · CDC PLACES.');
  await expect(label.locator('.fn')).toContainText('The label opens on the county of median population. EpidemiAtlas is independent and not a government source.');
  await expect(label.locator('.fn')).not.toContainText('Earlier survey year');
  await expect(label.getByRole('link', { name: `Open the full label for ${DEFAULT}, CT` })).toHaveAttribute('href', '/atlas/connecticut/south-central-connecticut-planning-region');
});

test('choosing a county reprints the label', async ({ page }) => {
  await page.goto('/');
  const label = page.locator('ea-facts');
  const field = label.getByRole('combobox', { name: 'County' });
  await field.fill('arl');
  await expect(field).toHaveAttribute('aria-expanded', 'true');
  await label.getByRole('option', { name: 'Arlington County, VA' }).click();
  await expect(label.getByRole('columnheader').nth(1)).toHaveText('Arlington County');
  await expect(label.getByRole('row', { name: 'Diagnosed Diabetes 18.8% 14.0%', exact: true })).toBeVisible();
  await expect(label.getByRole('row', { name: 'Diagnosed Diabetes, 95% confidence interval 17.3–20.3 13.8–14.2', exact: true })).toBeVisible();
  await expect(label.getByRole('row', { name: 'Routine Annual Checkup 26.8% 22.0%', exact: true })).toBeVisible();
  await expect(field).toHaveValue('Arlington County, VA');
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(label.getByRole('status')).toHaveText('The label now shows Arlington County, VA.');
  await expect(label.getByRole('link', { name: 'Open the full label for Arlington County, VA' })).toHaveAttribute('href', '/atlas/virginia/arlington-county');
});

test('the county field works from the keyboard', async ({ page }) => {
  await page.goto('/');
  const label = page.locator('ea-facts');
  const field = label.getByRole('combobox', { name: 'County' });
  await field.fill('fairfax');
  await expect(label.getByRole('option')).toHaveText(['Fairfax County, VA', 'Fairfax city, VA']);
  await field.press('ArrowDown');
  await field.press('ArrowDown');
  await expect(label.getByRole('option', { name: 'Fairfax city, VA' })).toHaveAttribute('aria-selected', 'true');
  await field.press('Enter');
  await expect(label.getByRole('columnheader').nth(1)).toHaveText('Fairfax city');
  // Escape gives the field back the county on the label
  await field.fill('zzz');
  await expect(label.getByRole('status')).toHaveText('No county matches “zzz”. Try a county name, or a name and a state, for example “clay, ga”.');
  await field.press('Escape');
  await expect(field).toHaveValue('Fairfax city, VA');
  await expect(field).toHaveAttribute('aria-expanded', 'false');
});

test('the county field lists counties only', async ({ page }) => {
  await page.goto('/');
  const label = page.locator('ea-facts');
  await label.getByRole('combobox', { name: 'County' }).fill('virginia');
  await expect(label.getByRole('status')).toHaveText(/^No county matches “virginia”/);
  await expect(label.getByRole('option')).toHaveCount(0);
});

test('a figure from an earlier survey year is marked on the label', async ({ page }) => {
  await page.goto('/');
  const label = page.locator('ea-facts');
  const field = label.getByRole('combobox', { name: 'County' });
  await field.fill('fayette');
  await field.press('Enter');
  await expect(label.getByRole('row', { name: 'Diagnosed Diabetes 9.8%† 14.0%', exact: true })).toBeVisible();
  await expect(label.locator('.fn')).toContainText('† Earlier survey year (2022).');
  await field.fill('arlington');
  await field.press('Enter');
  await expect(label.getByRole('columnheader').nth(1)).toHaveText('Arlington County');
  await expect(label.locator('.fn')).not.toContainText('Earlier survey year');
});

test('a county with no estimate says so in words', async ({ page }) => {
  await page.route('**/data/metrics/obesity.json', async (route) => {
    const body = await (await route.fetch()).json();
    // Arlington County's row in the fixture: 4 state rows, then counties by FIPS
    const at = 4 + ['09110', '09170', '11001', '21067', '21111', '51013'].indexOf('51013');
    body.rows[at] = body.rows[at].map((_: unknown, i: number) => (i === 11 ? 1 : i === 10 ? 0 : null));
    await route.fulfill({ json: body });
  });
  await page.goto('/');
  const label = page.locator('ea-facts');
  await label.getByRole('combobox', { name: 'County' }).fill('arlington');
  await label.getByRole('combobox', { name: 'County' }).press('Enter');
  await expect(label.getByRole('row', { name: 'Adult Obesity No estimate published 14.5%', exact: true })).toBeVisible();
  await expect(label.getByRole('row', { name: 'Diagnosed Diabetes 18.8% 14.0%', exact: true })).toBeVisible();
  // the sentence fills the interval's place too: no blank cell under it
  await expect(label.getByRole('row', { name: 'Adult Obesity, 95% confidence interval 14.3–14.7', exact: true })).toBeVisible();
  await expect(label.getByRole('cell', { name: 'No estimate published' })).toHaveAttribute('rowspan', '2');
  // and the next county gets its interval cell back
  await label.getByRole('combobox', { name: 'County' }).fill('fairfax county');
  await label.getByRole('combobox', { name: 'County' }).press('Enter');
  await expect(label.getByRole('row', { name: 'Adult Obesity, 95% confidence interval 12.7–15.7 14.3–14.7', exact: true })).toBeVisible();
});

test('the label keeps its county when the figures cannot be loaded', async ({ page }) => {
  await page.route('**/data/metrics/smoking.json', (route) => route.fulfill({ status: 503 }));
  await page.goto('/');
  const label = page.locator('ea-facts');
  const field = label.getByRole('combobox', { name: 'County' });
  await field.fill('arlington');
  await field.press('Enter');
  await expect(label.getByRole('alert')).toHaveText(`The figures for Arlington County, VA could not be loaded. The label still shows ${DEFAULT}, CT.`);
  await expect(label.getByRole('columnheader').nth(1)).toHaveText(DEFAULT);
  await expect(field).toHaveValue(`${DEFAULT}, CT`);
});

test('the label refuses county figures from another data build', async ({ page }) => {
  await page.route('**/data/metrics/smoking.json', async (route) => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, build_id: 'other' } });
  });
  await page.goto('/');
  const label = page.locator('ea-facts');
  await label.getByRole('combobox', { name: 'County' }).fill('arlington');
  await label.getByRole('combobox', { name: 'County' }).press('Enter');
  await expect(label.getByRole('alert')).toContainText('could not be loaded');
  await expect(label.getByRole('columnheader').nth(1)).toHaveText(DEFAULT);
});

test('the county field says so when search cannot be loaded', async ({ page }) => {
  await page.route('**/data/search-index.json', (route) => route.fulfill({ status: 503 }));
  await page.goto('/');
  const label = page.locator('ea-facts');
  await label.getByRole('combobox', { name: 'County' }).fill('arl');
  await expect(label.getByRole('alert')).toHaveText('County search is unavailable right now. Browse the Atlas');
  await expect(label.getByRole('alert').getByRole('link', { name: 'Browse the Atlas' })).toHaveAttribute('href', '/atlas');
});

test('with reduced motion the label prints at once', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  const label = page.locator('ea-facts');
  await label.getByRole('combobox', { name: 'County' }).fill('arlington');
  await label.getByRole('combobox', { name: 'County' }).press('Enter');
  await expect(label.getByRole('columnheader').nth(1)).toHaveText('Arlington County');
  expect(await label.locator('tbody td').first().evaluate((td) => getComputedStyle(td).animationName)).toBe('none');
});

for (const [width, height] of [[375, 812], [768, 1024], [1280, 650], [1440, 790], [1920, 1000]]) {
  test(`nothing spills sideways at ${width}px`, async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await page.goto('/');
    await page.locator('ea-pulse').scrollIntoViewIfNeeded();
    await expect(page.locator('ea-pulse')).toHaveAttribute('data-state', 'drawn');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    // no label cell is wider than its box
    expect(await page.locator('ea-facts :is(th, td, h1)').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]);
  });
}

test('the county field and the first figures are in the first screen on a laptop', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 650 } })).newPage();
  await page.goto('/');
  await expect(page.locator('ea-facts').getByRole('combobox', { name: 'County' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('ea-facts').getByRole('row', { name: /^Diagnosed Diabetes 15\.2%/ })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('navigation', { name: 'Ways in' })).toBeInViewport({ ratio: 1 });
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
  await expect(pulse.locator('figcaption')).toHaveText('Diagnosed Diabetes by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.');
  await expect(pulse).toContainText('(age-adjusted, 8 counties) 2 counties use an earlier survey year.');
  await pulse.getByRole('button', { name: 'Obesity' }).click();
  await expect(pulse.locator('figcaption')).toHaveText('Adult Obesity by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.');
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
  // the label reads as printed; the county field needs script, so a link to the Atlas stands in for it
  const label = page.locator('ea-facts');
  await expect(label.getByRole('row', { name: 'Diagnosed Diabetes 15.2% 14.0%', exact: true })).toBeVisible();
  await expect(label.getByRole('combobox')).toBeHidden();
  await expect(label.getByRole('link', { name: 'Find your county in the Atlas' })).toHaveAttribute('href', '/atlas');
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
