import { test, expect, type Page } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

const drawn = (page: Page) => expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');
const stateSelect = (page: Page) => page.getByLabel('State', { exact: true });
const rangeSelect = (page: Page) => page.getByLabel('Range', { exact: true });

test('bare address is rewritten and the default view shows', async ({ page }) => {
  await page.goto('/explore');
  const ex = page.locator('ea-explorer');
  await expect(ex).toHaveAttribute('data-state', 'drawn');
  await expect(page).toHaveURL('/explore?metric=diabetes');
  await expect(page).toHaveTitle('Diagnosed Diabetes · Data Explorer · EpidemiAtlas');
  await expect(ex.getByRole('status')).toHaveText('Showing 8 counties.');
  await expect(ex.getByRole('table')).toHaveAccessibleName('US counties');
  await expect(ex.locator('tbody tr').first()).toContainText('Fairfax city, VA');
  await expect(ex.locator('tbody tr').first()).toContainText('19.3%');
  await expect(ex.locator('tbody tr').first()).toContainText('95% CI 17.8–20.8');
  await expect(ex.locator('tbody tr').first()).toContainText('25,144');
  await expect(ex.locator('tbody tr').first()).toContainText('Large fringe metro');
  await expect(ex.locator('tbody tr').last()).toContainText('Earlier survey year (2022)');
  await expect(ex.getByRole('columnheader', { name: 'Diabetes' })).toHaveAttribute('aria-sort', 'descending');
  await expect(page.getByLabel('Measure')).toHaveValue('diabetes');
  await expect(page.getByRole('radio', { name: 'Age-adjusted' })).toBeChecked();
  // The speed measurement reads this mark: set once, after the first map has had a frame.
  const marks = () => page.evaluate(() => performance.getEntriesByName('explorer-drawn').length);
  await expect.poll(marks).toBe(1);
  await page.getByLabel('Crude').check();
  await expect(page).toHaveURL('/explore?metric=diabetes&adj=crude');
  await page.waitForTimeout(100);
  expect(await marks()).toBe(1);
  await expect(page.getByLabel('Counties', { exact: true })).toBeChecked();
});

test('a non-canonical address is rewritten', async ({ page }) => {
  await page.goto('/explore?fips=51600&state=va&view=context&metric=diabetes');
  await expect(page).toHaveURL('/explore?metric=diabetes&state=VA&fips=51600');
  await expect(stateSelect(page)).toHaveValue('VA');
  await drawn(page);
  // Rewriting replaces the entry: Back leaves the Explorer instead of returning to the typed address.
  expect(await page.evaluate(() => history.length)).toBe(2); // about:blank, then this page
});

test('each control changes the address, the status line and the table together', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await page.getByLabel('Measure').selectOption('obesity');
  await expect(page).toHaveURL('/explore?metric=obesity');
  await expect(page).toHaveTitle('Adult Obesity · Data Explorer · EpidemiAtlas');
  await expect(ex.getByRole('columnheader', { name: 'Obesity' })).toBeVisible();
  await page.getByLabel('Crude').check();
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude');
  await stateSelect(page).selectOption('VA');
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude&state=VA');
  await expect(ex.getByRole('status')).toHaveText('Showing 3 counties in Virginia.');
  await expect(ex.getByRole('table')).toHaveAccessibleName('Counties in Virginia');
  await expect(page).toHaveTitle('Adult Obesity · Virginia · Data Explorer · EpidemiAtlas');
  await page.getByLabel('Large central metro').check();
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude&state=VA&nchs=1');
  await expect(ex.getByRole('status')).toHaveText('Showing 1 of 3 counties in Virginia.');
  await expect(ex.locator('tbody tr')).toHaveCount(1);
  await expect(ex.locator('tbody tr')).toContainText('Arlington County, VA');
  await rangeSelect(page).selectOption({ label: 'Highest 20% of US counties' });
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude&state=VA&nchs=1&range=q80_100');
  await expect(ex.getByRole('status')).toHaveText('Showing 0 of 3 counties in Virginia.');
  await expect(ex.locator('tbody tr')).toHaveCount(0);
  await expect(ex.getByText('No place is inside this filter.')).toBeVisible();
});

test('Back and Forward restore earlier views', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  await page.getByLabel('Measure').selectOption('smoking');
  await expect(page).toHaveURL('/explore?metric=smoking');
  await stateSelect(page).selectOption('KY');
  await expect(page).toHaveURL('/explore?metric=smoking&state=KY');
  await expect(ex.getByRole('status')).toHaveText('Showing 2 counties in Kentucky.');

  await page.goBack();
  await expect(page).toHaveURL('/explore?metric=smoking');
  await expect(stateSelect(page)).toHaveValue('');
  await expect(page.getByLabel('Measure')).toHaveValue('smoking');
  await expect(ex.getByRole('status')).toHaveText('Showing 8 counties.');

  await page.goBack();
  await expect(page).toHaveURL('/explore?metric=diabetes');
  await expect(page.getByLabel('Measure')).toHaveValue('diabetes');
  await expect(page).toHaveTitle('Diagnosed Diabetes · Data Explorer · EpidemiAtlas');
  await expect(ex.locator('tbody tr').first()).toContainText('19.3%');

  await page.goForward();
  await page.goForward();
  await expect(page).toHaveURL('/explore?metric=smoking&state=KY');
  await expect(stateSelect(page)).toHaveValue('KY');
  await expect(ex.getByRole('status')).toHaveText('Showing 2 counties in Kentucky.');
});

test('state level hides the county-only controls, and a state choice returns to counties', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&nchs=1&range=q80_100');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  await page.getByLabel('States', { exact: true }).check();
  await expect(page).toHaveURL('/explore?metric=diabetes&level=state');
  await expect(ex.getByRole('status')).toHaveText('Showing 4 states (DC included).');
  await expect(ex.getByRole('table')).toHaveAccessibleName('States');
  await expect(ex.getByRole('group', { name: 'Urban–rural class' })).toBeHidden();
  await expect(ex.getByRole('columnheader', { name: 'Urban–rural class' })).toBeHidden();
  await expect(rangeSelect(page).locator('option:not([disabled])')).toHaveText(['All values', 'Value range']);
  await expect(ex.locator('tbody tr').first()).toContainText('Virginia');
  await expect(ex.locator('tbody tr').first()).toContainText('15.1%');

  await stateSelect(page).selectOption('KY');
  await expect(page).toHaveURL('/explore?metric=diabetes&state=KY');
  await expect(page.getByLabel('Counties', { exact: true })).toBeChecked();
  await expect(ex.getByRole('group', { name: 'Urban–rural class' })).toBeVisible();
});

test('choosing States from a state scope leaves the scope', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=VA&fips=51013');
  await drawn(page);
  await page.getByLabel('States', { exact: true }).check();
  await expect(page).toHaveURL('/explore?metric=diabetes&level=state');
  await expect(stateSelect(page)).toHaveValue('');
});

test('a measure with no state estimates disables States and says why', async ({ page }) => {
  await page.goto('/explore?metric=short-sleep&level=state');
  await expect(page).toHaveURL('/explore?metric=short-sleep');
  await drawn(page);
  await expect(page.getByLabel('States', { exact: true })).toBeDisabled();
  await expect(page.getByText('BRFSS Prevalence & Trends publishes no state table for short sleep duration.')).toBeVisible();
  await page.getByLabel('Measure').selectOption('diabetes');
  await expect(page.getByLabel('States', { exact: true })).toBeEnabled();
  await expect(page.getByText('BRFSS Prevalence & Trends publishes no state table')).toBeHidden();
});

test('value range', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  await expect(page.getByLabel('From')).toBeHidden();
  await rangeSelect(page).selectOption({ label: 'Value range' });
  // Choosing it starts from the whole range of the measure, so the address stays the only state.
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v9_20');
  await expect(page.getByLabel('From')).toHaveValue('9');
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('20');
  await page.getByLabel('From').fill('14');
  await page.getByLabel('From').press('Enter');
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v14_20');
  await page.getByLabel('To', { exact: true }).fill('18.8');
  await page.getByLabel('To', { exact: true }).press('Enter');
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v14_18.8');
  await expect(ex.getByRole('status')).toHaveText('Showing 4 of 8 counties.');
  await expect(ex.locator('tbody tr')).toHaveCount(4);
});

test('a value range that is not a range is refused in words, and the address stays', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&range=v14_18.8');
  await drawn(page);
  const from = page.getByLabel('From');
  await from.fill('30');
  await from.press('Enter');
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v14_18.8');
  await expect(page.locator('ea-explorer .range-err')).toHaveText('From must be lower than To, and both between 0 and 100.');
  await expect(from).toHaveAttribute('aria-invalid', 'true');
  await expect(rangeSelect(page)).toHaveValue('v');
  await from.fill('15');
  await from.press('Enter');
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v15_18.8');
  await expect(page.locator('ea-explorer .range-err')).toBeHidden();
  await expect(from).not.toHaveAttribute('aria-invalid', 'true');
});

test('both ends of a value range can be changed one after the other', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&range=v9_20');
  await drawn(page);
  // 25 is above the old To, so the pair is not a range until To is changed as well.
  await page.getByLabel('From').fill('25');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('To', { exact: true })).toBeFocused();
  await expect(page.locator('ea-explorer .range-err')).toBeHidden();
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v9_20');
  await page.getByLabel('To', { exact: true }).fill('30');
  await page.keyboard.press('Tab');
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v25_30');
  // Leaving the pair while it is not a range says so.
  await page.getByLabel('From').fill('40');
  await rangeSelect(page).focus();
  await expect(page.locator('ea-explorer .range-err')).toHaveText('From must be lower than To, and both between 0 and 100.');
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v25_30');
});

test('an unusual percentile range in the address shows as its own option', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&range=q35_60');
  await drawn(page);
  await expect(rangeSelect(page).locator('option:checked')).toHaveText('35th to 60th percentile of US counties');
  await expect(page.locator('ea-explorer').getByRole('status')).toHaveText('Showing 2 of 8 counties.');
  await rangeSelect(page).selectOption({ label: 'All values' });
  await expect(page).toHaveURL('/explore?metric=diabetes');
  await expect(rangeSelect(page).locator('option')).toHaveCount(6);
});

test('a place with no estimate is listed last in words', async ({ page }) => {
  await page.goto('/explore?metric=stroke');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  const last = ex.locator('tbody tr').last();
  await expect(last).toContainText('South Central Connecticut Planning Region, CT');
  await expect(last).toContainText('No estimate published');
  await expect(last.locator('td').first()).not.toContainText('%');
  await expect(ex.getByText('No estimate published: CDC PLACES has no estimate for this place and measure.')).toBeVisible();
});

test('sorting by place', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  await ex.getByRole('button', { name: 'Place', exact: true }).click();
  await expect(ex.locator('tbody tr').first()).toContainText('Arlington County, VA');
  await expect(ex.getByRole('columnheader', { name: 'Place' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(ex.getByRole('columnheader', { name: 'Diabetes' })).not.toHaveAttribute('aria-sort');
  await ex.getByRole('button', { name: 'Place', exact: true }).click();
  await expect(ex.getByRole('columnheader', { name: 'Place' })).toHaveAttribute('aria-sort', 'descending');
  await expect(ex.locator('tbody tr').first()).toContainText('South Central Connecticut Planning Region, CT');
  // Sort order is not part of the address.
  await expect(page).toHaveURL('/explore?metric=diabetes');
});

test('a place name selects the place and keeps the keyboard where it was', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  const button = ex.getByRole('button', { name: 'Fairfax city, VA' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/explore?metric=diabetes&fips=51600');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(button).toBeFocused();
  await expect(ex.locator('tbody button[aria-pressed="true"]')).toHaveCount(1);
});

test('a slow earlier measure does not draw over a newer one', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/data/metrics/obesity.json', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  await page.getByLabel('Measure').selectOption('obesity');
  await expect(ex).toHaveAttribute('data-state', 'loading');
  await expect(ex.locator('tbody tr')).toHaveCount(0);
  await page.getByLabel('Measure').selectOption('smoking');
  await expect(page).toHaveURL('/explore?metric=smoking');
  await drawn(page);
  const obesity = page.waitForResponse('**/data/metrics/obesity.json');
  release();
  await obesity;
  await expect(page).toHaveTitle('Current Cigarette Smoking · Data Explorer · EpidemiAtlas');
  await expect(ex.getByRole('columnheader', { name: 'Smoking' })).toBeVisible();
  await expect(ex).toHaveAttribute('data-state', 'drawn');
});

test('refuses data from another build', async ({ page }) => {
  await page.route('**/data/metrics/diabetes.json', async (route) => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, build_id: 'other' } });
  });
  await page.goto('/explore');
  const ex = page.locator('ea-explorer');
  await expect(ex).toHaveAttribute('data-state', 'refused');
  await expect(ex.getByRole('status')).toHaveText('The map could not be loaded. Every figure is in the Jurisdiction Atlas.');
  await expect(ex.getByRole('status').getByRole('link', { name: 'Jurisdiction Atlas' })).toHaveAttribute('href', '/atlas');
  await expect(ex.locator('tbody tr')).toHaveCount(0);
  expect(await ex.locator('.counties path').evaluateAll((ps) => ps.map((p) => getComputedStyle(p).fill))).toEqual(Array(8).fill('none'));
  await expect(ex.locator('.map svg')).not.toHaveAttribute('aria-busy', 'true');
});

test('refuses a file with the wrong jurisdiction count, and a file that fails to load', async ({ page }) => {
  await page.route('**/data/metrics/diabetes.json', async (route) => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, jurisdiction_count: body.jurisdiction_count + 1 } });
  });
  await page.route('**/data/metrics/obesity.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('/explore');
  const ex = page.locator('ea-explorer');
  await expect(ex).toHaveAttribute('data-state', 'refused');
  // A measure that does load recovers the page.
  await page.getByLabel('Measure').selectOption('smoking');
  await expect(ex).toHaveAttribute('data-state', 'drawn');
  await expect(ex.getByRole('status')).toHaveText('Showing 8 counties.');
  await page.getByLabel('Measure').selectOption('obesity');
  await expect(ex).toHaveAttribute('data-state', 'refused');
  // The page says what it could not load, and nothing still names Smoking.
  await expect(page).toHaveTitle('Adult Obesity · Data Explorer · EpidemiAtlas');
  await expect(ex.locator('.headnote')).toHaveText('');
  await expect(ex.getByRole('columnheader', { name: 'Smoking' })).toHaveCount(0);
  expect(await ex.locator('.counties path').evaluateAll((ps) => ps.map((p) => getComputedStyle(p).fill))).toEqual(Array(8).fill('none'));
});

test('the first load shows outlines and says it is loading', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/data/metrics/diabetes.json', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/explore');
  const ex = page.locator('ea-explorer');
  await expect(ex.locator('.counties path')).toHaveCount(8);
  await expect(ex).toHaveAttribute('data-state', 'loading');
  expect(await ex.locator('.map path[data-fips]').evaluateAll((ps) => ps.map((p) => getComputedStyle(p).fill))).toEqual(Array(12).fill('none'));
  await expect(ex.getByRole('status')).toHaveText('Loading the map and its figures.');
  release();
  await drawn(page);
  await expect(ex.getByRole('status')).toHaveText('Showing 8 counties.');
});

test('before the script runs the status line already says the page is loading', async ({ page }) => {
  await page.route('**/_astro/Explorer*.js', (route) => route.abort());
  await page.goto('/explore');
  await expect(page.locator('ea-explorer').getByRole('status')).toHaveText('Loading the map and its figures.');
});

test('without JavaScript the page points to the Atlas', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/explore');
  await expect(page.getByText('The Data Explorer needs JavaScript. Every figure it shows is also in the Jurisdiction Atlas.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Jurisdiction Atlas' })).toHaveAttribute('href', '/atlas');
  await expect(page.getByLabel('Measure')).toBeHidden();
  await expect(page.locator('ea-explorer table')).toBeHidden();
});

test('the controls cannot be used until the page can act on them', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/data/catalog.json', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/explore');
  // A choice made before the data arrives would be lost, so none can be made.
  await expect(page.getByLabel('Measure')).toBeDisabled();
  await expect(page.getByLabel('Crude')).toBeDisabled();
  release();
  await expect(page.getByLabel('Measure')).toBeEnabled();
  await page.getByLabel('Measure').selectOption('obesity');
  await expect(page).toHaveURL('/explore?metric=obesity');
});

// The map

const county = (page: Page, fips: string) => page.locator(`ea-explorer .counties path[data-fips="${fips}"]`);
const viewBox = async (page: Page) => (await page.locator('ea-explorer figure.map svg').getAttribute('viewBox'))!.split(' ').map(Number);

test('the map colours each county by its class', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const map = page.locator('ea-explorer figure.map');
  await expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');
  await expect(map.getByRole('img')).toHaveAccessibleName('County map of Diagnosed Diabetes, age-adjusted');
  for (const [fips, fill] of Object.entries({ '51600': '4', '51013': '3', '09170': '2', '11001': '1', '21067': '0' }))
    await expect(map.locator(`.counties path[data-fips="${fips}"]`)).toHaveAttribute('data-fill', fill);
  await expect(county(page, '51600')).toHaveAttribute('fill', '#b30000');
  await expect(county(page, '21067')).toHaveAttribute('fill', '#fef0d9');
  // The colour must be what is painted, not only what the attribute says.
  await expect(county(page, '51600')).toHaveCSS('fill', 'rgb(179, 0, 0)');
  await expect(map.locator('.counties path')).toHaveCount(8);
  await expect(map.locator('figcaption')).toHaveText('Diagnosed Diabetes by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.');
  await expect(map).toContainText('Classes: quintiles of US counties');
  await expect(map).toContainText('9.8%–13.8%');
  await expect(map.locator('.key li')).toHaveText(['9.8%–13.8%', '13.8%–14.2%', '14.2%–15.9%', '15.9%–18.9%', '18.9%–19.3%', 'No estimate published']);
});

test('a measure where higher is better uses the other ramp', async ({ page }) => {
  await page.goto('/explore?metric=routine-checkup');
  await drawn(page);
  const fills = await page.locator('ea-explorer .counties path').evaluateAll((ps) => ps.map((p) => p.getAttribute('fill')));
  expect(fills).toHaveLength(8);
  expect(fills.every((f) => ['#f0f9e8', '#bae4bc', '#7bccc4', '#43a2ca', '#0868ac'].includes(f!))).toBe(true);
  expect(fills).toContain('#0868ac');
});

test('a filter leaves outlines, and the legend explains them', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const map = page.locator('ea-explorer figure.map');
  await drawn(page);
  await expect(map.getByText('Not in this view')).toBeHidden();
  await page.getByLabel('Large central metro').check();
  await expect(page).toHaveURL('/explore?metric=diabetes&nchs=1');
  await expect(county(page, '51600')).toHaveAttribute('data-fill', 'out');
  await expect(county(page, '51600')).toHaveAttribute('fill', 'none');
  await expect(county(page, '51600')).toHaveCSS('fill', 'none');
  await expect(county(page, '51013')).toHaveAttribute('data-fill', '3'); // a filter never changes a class
  await expect(map.getByText('Not in this view')).toBeVisible();
});

test('no estimate is hatched, never a ramp colour', async ({ page }) => {
  await page.goto('/explore?metric=stroke');
  await drawn(page);
  await expect(county(page, '09170')).toHaveAttribute('data-fill', 'none');
  await expect(county(page, '09170')).toHaveAttribute('fill', 'url(#ea-hatch)');
  await expect(county(page, '09170')).toHaveCSS('fill', /ea-hatch/);
  await expect(page.locator('ea-explorer #ea-hatch')).toHaveCount(1);
  // With a range, a place with no value is outside it: an outline, not a hatch.
  await page.goto('/explore?metric=stroke&range=v0_100');
  await drawn(page);
  await expect(county(page, '09170')).toHaveAttribute('data-fill', 'out');
});

test('a state scope frames the state', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const whole = await viewBox(page);
  await stateSelect(page).selectOption('KY');
  await expect(page).toHaveURL('/explore?metric=diabetes&state=KY');
  await expect(county(page, '51600')).toHaveAttribute('data-fill', 'out');
  const ky = await viewBox(page);
  expect(ky).not.toEqual(whole);
  // The frame is far smaller than the whole map and holds Kentucky's own box, [675.5, 301.5, 29.4, 10.1], with a margin.
  expect(ky[2]).toBeLessThan(whole[2] / 4);
  expect(ky[3]).toBeLessThan(whole[3] / 4);
  expect(ky[0]).toBeLessThan(675.5);
  expect(ky[1]).toBeLessThan(301.5);
  expect(ky[0] + ky[2]).toBeGreaterThan(675.5 + 29.4);
  expect(ky[1] + ky[3]).toBeGreaterThan(301.5 + 10.1);
  await expect(county(page, '21067')).toHaveAttribute('data-fill', '0');
  await expect(county(page, '21111')).toHaveAttribute('data-fill', '2');
  await expect(page.locator('ea-explorer figure.map figcaption')).toContainText('by county in Kentucky');
  await stateSelect(page).selectOption('');
  expect(await viewBox(page)).toEqual(whole);
});

test('state level draws states, not counties', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&level=state');
  const map = page.locator('ea-explorer figure.map');
  await drawn(page);
  await expect(map.locator('.states')).toBeVisible();
  await expect(map.locator('.counties')).toBeHidden();
  expect(await map.locator('.states path').evaluateAll((ps) => ps.map((p) => `${p.getAttribute('data-fips')}:${p.getAttribute('data-fill')}`)))
    .toEqual(['09:1', '11:3', '21:0', '51:4']);
  await expect(map.getByRole('img')).toHaveAccessibleName('State map of Diagnosed Diabetes, age-adjusted');
  await expect(map.locator('figcaption')).toHaveText(/Survey Estimate · BRFSS\.$/);
  await expect(map).toContainText('Classes: quintiles of states');
});

test('clicking a county selects it, including the two whose outlines touch themselves', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=VA');
  await drawn(page);
  await expect(page.locator('path.sel')).not.toHaveAttribute('d', /^M/);
  await page.locator('.counties path[data-fips="51013"]').click({ force: true });
  await expect(page).toHaveURL('/explore?metric=diabetes&state=VA&fips=51013');
  await page.goto('/explore?metric=diabetes&state=DC');
  await drawn(page);
  await page.locator('.counties path[data-fips="11001"]').click({ force: true });
  await expect(page).toHaveURL('/explore?metric=diabetes&state=DC&fips=11001');
  await expect(page.locator('path.sel')).toHaveAttribute('d', /^M/);
  expect(await page.locator('path.sel').getAttribute('d')).toBe(await county(page, '11001').getAttribute('d'));
});

test('a county left as an outline can still be clicked', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&nchs=3');
  await drawn(page);
  await expect(county(page, '51059')).toHaveAttribute('data-fill', 'out');
  await county(page, '51059').click({ force: true });
  await expect(page).toHaveURL('/explore?metric=diabetes&nchs=3&fips=51059');
});

test('a click on a county outside the state in scope changes nothing', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=VA&fips=51013');
  await drawn(page);
  const entries = await page.evaluate(() => history.length);
  await county(page, '11001').click({ force: true }); // the District, an outline inside Virginia's frame
  await expect(page).toHaveURL('/explore?metric=diabetes&state=VA&fips=51013');
  await expect(panelOf(page).getByRole('heading')).toHaveText('Arlington County, Virginia');
  expect(await page.evaluate(() => history.length)).toBe(entries);
  await expect(county(page, '11001')).toHaveCSS('cursor', 'default');
  await expect(county(page, '51059')).toHaveCSS('cursor', 'pointer');
});

test('clicking a state selects it at state level', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&level=state');
  await drawn(page);
  await page.locator('.states path[data-fips="51"]').click({ force: true });
  await expect(page).toHaveURL('/explore?metric=diabetes&level=state&fips=51');
});

test('the readout names the place under the pointer', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=VA');
  await drawn(page);
  const readout = page.locator('ea-explorer .readout');
  await expect(readout).toHaveText('');
  await county(page, '51600').hover({ force: true });
  await expect(readout).toHaveText('Fairfax city, VA · 19.3% · population 25,144');
  await expect(readout).toHaveAttribute('aria-hidden', 'true');
  await page.getByRole('heading', { level: 1 }).hover();
  await expect(readout).toHaveText('');
});

test('the map is cleared while another measure loads', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/data/metrics/obesity.json', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  await page.getByLabel('Measure').selectOption('obesity');
  await expect(ex).toHaveAttribute('data-state', 'loading');
  expect(await ex.locator('.counties path').evaluateAll((ps) => ps.map((p) => p.getAttribute('data-fill')))).toEqual(Array(8).fill('out'));
  // Cleared means outlines: a path with no fill at all paints black.
  expect(await ex.locator('.counties path').evaluateAll((ps) => ps.map((p) => getComputedStyle(p).fill))).toEqual(Array(8).fill('none'));
  await expect(ex.getByRole('status')).toHaveText('Loading the map and its figures.');
  // Nothing still names the measure that was showing.
  await expect(page).toHaveTitle('Adult Obesity · Data Explorer · EpidemiAtlas');
  await expect(ex.getByRole('img')).toHaveAccessibleName('County map of Adult Obesity, age-adjusted');
  await expect(ex.locator('.map svg')).toHaveAttribute('aria-busy', 'true');
  await expect(ex.getByRole('columnheader', { name: 'Obesity' })).toBeVisible();
  await expect(ex.locator('.headnote')).toHaveText('');
  await expect(ex.locator('figcaption')).toHaveText('');
  await expect(ex.locator('.key li')).toHaveCount(0);
  release();
  await drawn(page);
  await expect(ex.locator('.map svg')).not.toHaveAttribute('aria-busy', 'true');
  await expect(ex.locator('.headnote')).toContainText('Adult Obesity');
  await expect(ex.locator('figcaption')).toContainText('Adult Obesity');
  expect(await ex.locator('.counties path[data-fill="out"]').count()).toBe(0);
});

test('refuses when the map file fails to load', async ({ page }) => {
  await page.route('**/data/geo/us-albers.topo.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('/explore');
  const ex = page.locator('ea-explorer');
  await expect(ex).toHaveAttribute('data-state', 'refused');
  await expect(ex.getByRole('status')).toHaveText('The map could not be loaded. Every figure is in the Jurisdiction Atlas.');
});

// The place panel

const panelOf = (page: Page) => page.getByRole('region', { name: 'Selected place' });

test('a link from a county Factbook opens the Explorer on that county', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  await page.getByRole('row', { name: /Diagnosed Diabetes/ }).getByRole('link', { name: 'Map Diagnosed Diabetes' }).click();
  await expect(page).toHaveURL('/explore?metric=diabetes&state=KY&fips=21067');
  const panel = page.getByRole('region', { name: 'Selected place' });
  await expect(panel.getByRole('heading')).toHaveText('Fayette County, Kentucky');
  await expect(panel).toContainText('FIPS 21067.');
  await expect(panel).toContainText('Population 320,154.');
  await expect(panel).toContainText('Urban–rural class: Medium metro.');
  await expect(panel).toContainText('9.8%');
  await expect(panel).toContainText('95% CI 8.3–11.3');
  await expect(panel).toContainText('2nd highest of 2');
  await expect(panel).toContainText('Higher than 0% of US counties');
  await expect(panel).toContainText('Below US');
  await expect(panel).toContainText('US · CDC PLACES 14.0%');
  await expect(panel).toContainText('Earlier survey year (2022)');
  await expect(panel).toContainText('Modeled Estimate · CDC PLACES');
  await expect(panel).toContainText('Survey Estimate · BRFSS');
  await expect(panel).toContainText('10.1%'); // Kentucky's own figure, age-adjusted
  await expect(panel).not.toContainText('Outside the current filter.');
  await expect(panel.getByRole('link', { name: 'View full Factbook' })).toHaveAttribute('href', '/atlas/kentucky/fayette-county');
  // The state is framed and the county outlined.
  await expect(page.locator('path.sel')).toHaveAttribute('d', /^M/);
  await expect(page.locator('ea-explorer figcaption')).toContainText('by county in Kentucky');
});

test('the panel leads with the active estimate type and shows the other', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=KY&fips=21067');
  await drawn(page);
  const terms = panelOf(page).locator('.est dt');
  await expect(terms).toHaveText(['Age-adjusted', 'Crude']);
  await expect(panelOf(page).locator('.est dd').first()).toContainText('9.8%');
  await page.getByLabel('Crude').check();
  await expect(page).toHaveURL('/explore?metric=diabetes&adj=crude&state=KY&fips=21067');
  await expect(terms).toHaveText(['Crude', 'Age-adjusted']);
  await expect(panelOf(page).locator('.est dd').first()).toContainText('10.8%');
  await expect(panelOf(page).locator('.est dd').first()).toContainText('95% CI 9.3–12.3');
  await expect(panelOf(page)).toContainText('US · CDC PLACES 15.0%');
  await expect(panelOf(page)).toContainText('11.1%'); // Kentucky, crude
});

test('picking another state drops a county selected in the first', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=KY&fips=21067');
  await drawn(page);
  await page.getByLabel('State', { exact: true }).selectOption('VA');
  await expect(page).toHaveURL('/explore?metric=diabetes&state=VA');
  await expect(page.locator('path.sel')).not.toHaveAttribute('d', /^M/);
  await expect(panelOf(page).getByRole('heading')).toHaveText('Diagnosed Diabetes');
});

test('a selected place outside the filter stays selected and says so', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&nchs=3&fips=51013');
  await drawn(page);
  await expect(page).toHaveURL('/explore?metric=diabetes&nchs=3&fips=51013');
  await expect(panelOf(page).getByRole('heading')).toHaveText('Arlington County, Virginia');
  await expect(panelOf(page)).toContainText('Outside the current filter.');
  await expect(panelOf(page)).toContainText('18.8%');
  await expect(page.locator('ea-explorer tbody').getByRole('button', { name: 'Arlington County, VA' })).toHaveCount(0);
  await expect(page.locator('path.sel')).toHaveAttribute('d', /^M/);
});

test('selecting from the table, then clearing', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await drawn(page);
  await expect(panelOf(page).getByRole('button', { name: 'Clear selection' })).toHaveCount(0);
  await ex.locator('tbody').getByRole('button', { name: 'Fairfax city, VA' }).click();
  await expect(page).toHaveURL('/explore?metric=diabetes&fips=51600');
  await expect(ex.locator('tbody').getByRole('button', { name: 'Fairfax city, VA' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panelOf(page).getByRole('heading')).toHaveText('Fairfax city, Virginia');
  await expect(panelOf(page)).toContainText('1st highest of 3');
  await panelOf(page).getByRole('button', { name: 'Clear selection' }).click();
  await expect(page).toHaveURL('/explore?metric=diabetes');
  await expect(panelOf(page).getByRole('heading')).toHaveText('Diagnosed Diabetes');
  // The button is gone, so the keyboard lands on the panel's heading, not at the top of the page.
  await expect(panelOf(page).getByRole('heading')).toBeFocused();
  await expect(ex.locator('tbody button[aria-pressed="true"]')).toHaveCount(0);
});

test('a state panel offers its counties', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&level=state&fips=21');
  await drawn(page);
  const panel = panelOf(page);
  await expect(panel.getByRole('heading')).toHaveText('Kentucky');
  await expect(panel).toContainText('FIPS 21.');
  await expect(panel).toContainText('10.1%');
  await expect(panel).toContainText('4th highest of 4');
  await expect(panel).toContainText('Survey Estimate · BRFSS');
  await expect(panel).toContainText('Earlier survey year (2022)');
  await expect(panel).not.toContainText('US counties');
  await expect(panel).not.toContainText('Urban–rural class');
  await expect(panel.getByRole('link', { name: 'View full Factbook' })).toHaveAttribute('href', '/atlas/kentucky');
  await panel.getByRole('button', { name: 'Show counties' }).click();
  await expect(page).toHaveURL('/explore?metric=diabetes&state=KY');
  await expect(page.locator('ea-explorer').getByRole('status')).toHaveText('Showing 2 counties in Kentucky.');
});

test('a county panel has no Show counties button', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&fips=51013');
  await drawn(page);
  await expect(panelOf(page).getByRole('button', { name: 'Clear selection' })).toBeVisible();
  await expect(panelOf(page).getByRole('button', { name: 'Show counties' })).toHaveCount(0);
});

test('the District keeps its rank wording', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=DC&fips=11001');
  await drawn(page);
  await expect(panelOf(page).getByRole('heading')).toHaveText('District of Columbia');
  await expect(panelOf(page)).toContainText('1 of 1 (District)');
  await expect(panelOf(page)).not.toContainText('highest of');
});

test('a place with no estimate shows the sentence, no number', async ({ page }) => {
  await page.goto('/explore?metric=stroke&fips=09170');
  await drawn(page);
  const panel = panelOf(page);
  await expect(panel.getByRole('heading')).toHaveText('South Central Connecticut Planning Region, Connecticut');
  await expect(panel.locator('.est')).toContainText('No estimate published');
  await expect(panel.locator('.est')).not.toContainText('%');
  await expect(panel).not.toContainText('highest of');
  await expect(panel).not.toContainText('US counties');
  await expect(panel).not.toContainText('Above US');
  await expect(panel).not.toContainText('Below US');
  await expect(panel).not.toContainText('Similar to US');
  await expect(panel.getByRole('link', { name: 'View full Factbook' })).toBeVisible();
});

test('a county whose state survey has no figure says so', async ({ page }) => {
  await page.goto('/explore?metric=short-sleep&fips=51013');
  await drawn(page);
  await expect(panelOf(page)).toContainText('No state survey estimate published');
});

test('with nothing selected the panel describes the measure', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const panel = panelOf(page);
  await expect(panel.getByRole('heading')).toHaveText('Diagnosed Diabetes');
  await expect(panel).toContainText('Adults who have ever been told by a health professional that they have diabetes');
  await expect(panel).toContainText('Self-reported diagnosis from the BRFSS survey.');
  await expect(panel).toContainText('US · CDC PLACES 14.0%');
  await expect(panel).toContainText('County range 9.8%–19.3%, median 14.7% (age-adjusted, 8 counties)');
  await page.getByLabel('States', { exact: true }).check();
  await expect(panel).toContainText('State range 10.1%–15.1%, median 11.0% (age-adjusted, 4 states)');
  await page.getByLabel('Crude').check();
  await expect(panel).toContainText('US · CDC PLACES 15.0%');
  await expect(panel).toContainText('State range 11.1%–16.1%, median 12.0% (crude, 4 states)');
});

// The Facts Panel

test('the Explorer is one boxed label, with no numbered table or figure', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=KY&fips=21067');
  await drawn(page);
  const label = page.locator('ea-explorer');
  await expect(label).toHaveCSS('border-top-width', '4px');
  await expect(label).toHaveCSS('border-bottom-width', '4px');
  // The title, the count, the controls, the map, the panel and the table are all inside the one box.
  await expect(label.getByRole('heading', { level: 1 })).toHaveText('Data Explorer');
  await expect(label.getByRole('heading', { level: 1 })).toHaveCSS('font-weight', '900');
  for (const part of ['.status', '.controls', 'figure.map', '.panel', '.lt table']) await expect(label.locator(part), part).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(/Table \d|Figure \d/);
  await expect(label.locator('figcaption')).toHaveText('Diagnosed Diabetes by county in Kentucky, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.');
  await expect(label.locator('.headnote')).toHaveText('Diagnosed Diabetes, percent, age-adjusted, with its 95% confidence interval under each figure. Modeled Estimate · CDC PLACES, 2023 survey.');
});

test('the place panel is set as label rows: the name on the left, the figure in bold on the right', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=KY&fips=21067');
  await drawn(page);
  const row = panelOf(page).locator('.est > div').first();
  const [term, figure, sub] = [await row.locator('dt').boundingBox(), await row.locator('dd .v').boundingBox(), await row.locator('dd .sub').boundingBox()];
  const box = (await row.boundingBox())!;
  expect(term!.x).toBeLessThanOrEqual(box.x + 1);
  expect(figure!.x + figure!.width).toBeGreaterThanOrEqual(box.x + box.width - 1);
  // Its interval and source sit on a line of their own under it.
  expect(sub!.y).toBeGreaterThanOrEqual(figure!.y + figure!.height - 4);
  await expect(row.locator('dd .v')).toHaveText('9.8%');
  await expect(row.locator('dd .v')).toHaveCSS('font-weight', '900');
  await expect(row.locator('dd .sub')).toHaveText('95% CI 8.3–11.3. Modeled Estimate · CDC PLACES, 2022 survey. Earlier survey year (2022).');
  await expect(panelOf(page).getByRole('link', { name: 'View full Factbook' })).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});

test('the label keeps its measure on a wide screen, and the table fits its column on a laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  expect((await page.locator('ea-explorer').boundingBox())!.width).toBe(1296);
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    expect(await page.locator('ea-explorer .scroll').evaluate((r) => r.scrollWidth - r.clientWidth), JSON.stringify(size)).toBeLessThanOrEqual(0);
    // The whole map is on the first screen.
    const map = (await page.locator('ea-explorer .map svg').boundingBox())!;
    expect(map.y + map.height, JSON.stringify(size)).toBeLessThanOrEqual(size.height);
  }
});

test('on a phone the table fits its width, with each county\'s class under its name', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const ex = page.locator('ea-explorer');
  const first = ex.locator('tbody tr').first();
  // On a wide screen the class is a column, and is not said twice.
  await expect(ex.getByRole('columnheader', { name: 'Urban–rural class' })).toBeVisible();
  await expect(first.locator('th .cls')).toBeHidden();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await ex.locator('.scroll').evaluate((r) => r.scrollWidth - r.clientWidth)).toBeLessThanOrEqual(0);
  await expect(ex.getByRole('columnheader', { name: 'Urban–rural class' })).toBeHidden();
  await expect(first.locator('th .cls')).toHaveText('Large fringe metro');
  await expect(first.locator('th .cls')).toBeVisible();
  await expect(first.locator('td.txt')).toBeHidden();
});

test('on a phone the longest real texts fit their columns, with room for wider text rendering', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  // The fixture has none of these: California's population, the longest one-word measure, the longest county name.
  const spills = await page.locator('ea-explorer .lt table').evaluate((table) => {
    const row = table.querySelector('tbody tr')!;
    row.querySelector('th button')!.textContent = 'Northumberland County,\u00a0PA';
    row.querySelector('td.num')!.textContent = '38,965,193';
    table.querySelector('[data-sort="value"]')!.textContent = 'Mammography';
    // Text is a little wider where glyphs are not placed at fractions of a pixel, as on CI's Linux.
    (table as HTMLElement).style.letterSpacing = '0.4px';
    return [...table.querySelectorAll<HTMLElement>('thead th, tbody tr:first-child > *')]
      .filter((c) => c.offsetWidth && c.scrollWidth > c.clientWidth)
      .map((c) => `${c.textContent}: ${c.scrollWidth} in ${c.clientWidth}`);
  });
  expect(spills).toEqual([]);
  expect(await page.locator('ea-explorer .scroll').evaluate((r) => r.scrollWidth - r.clientWidth)).toBeLessThanOrEqual(0);
});

test('the table\'s columns keep their places when a filter leaves no rows', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const heads = () => page.locator('ea-explorer thead th').evaluateAll((ths) => ths.map((th) => Math.round(th.getBoundingClientRect().left)));
  const before = await heads();
  await page.goto('/explore?metric=diabetes&range=v50_60');
  await drawn(page);
  await expect(page.locator('ea-explorer tbody tr')).toHaveCount(0);
  expect(await heads()).toEqual(before);
});

test('a place name keeps its state with the word before it', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const name = page.locator('ea-explorer tbody').getByRole('button', { name: 'Fairfax city, VA' });
  expect(await name.evaluate((b) => b.textContent)).toBe('Fairfax city,\u00a0VA');
});

test('a disabled States keeps its row, with the reason beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/explore?metric=short-sleep');
  await drawn(page);
  const top = async (l: ReturnType<Page['locator']>) => Math.round((await l.boundingBox())!.y);
  const [adj, level] = [page.getByRole('radiogroup', { name: 'Estimate type' }), page.getByRole('radiogroup', { name: 'Level' })];
  expect(await top(level)).toBe(await top(adj));
  await expect(page.getByLabel('States', { exact: true })).toHaveAccessibleDescription('BRFSS Prevalence & Trends publishes no state table for short sleep duration.');
});

test('when a measure cannot be loaded, the empty map and table are not shown', async ({ page }) => {
  await page.route('**/data/metrics/diabetes.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('/explore');
  const ex = page.locator('ea-explorer');
  await expect(ex).toHaveAttribute('data-state', 'refused');
  await expect(ex.getByRole('status')).toContainText('The map could not be loaded.');
  await expect(ex.locator('figure.map')).toBeHidden();
  await expect(ex.locator('table')).toBeHidden();
  // Another measure can still be chosen, and brings them back.
  await page.getByLabel('Measure').selectOption('obesity');
  await drawn(page);
  await expect(ex.locator('figure.map')).toBeVisible();
  await expect(ex.locator('table')).toBeVisible();
});

test('a framed state is closed by a hairline, and the whole country is not', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const svg = page.locator('ea-explorer .map svg');
  await expect(svg).toHaveCSS('outline-style', 'none');
  await stateSelect(page).selectOption('VA');
  await expect(svg).toHaveCSS('outline-style', 'solid');
  await expect(svg).toHaveCSS('outline-width', '1px');
});

test('on a phone the six classes sit in two columns', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const tops = await page.locator('ea-explorer .checks label').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(3);
});

test('the Explorer has no italic in any state', async ({ page }) => {
  const slanted = () => page.locator('main *').evaluateAll((els) => [...new Set(els.filter((e) => getComputedStyle(e).fontStyle !== 'normal').map((e) => e.tagName + '.' + e.className))]);
  // States disabled with its reason, a place with no estimate, and a selection outside the filter.
  for (const path of ['/explore?metric=short-sleep&fips=09170', '/explore?metric=diabetes&nchs=3&fips=51013', '/explore?metric=diabetes&level=state&fips=21']) {
    await page.goto(path);
    await drawn(page);
    expect(await slanted(), path).toEqual([]);
  }
  // A value range that is refused in words.
  await page.goto('/explore?metric=diabetes&range=v9_20');
  await drawn(page);
  await page.getByLabel('From').fill('30');
  await page.getByLabel('From').press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await slanted()).toEqual([]);
});

// Accessibility

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: the Explorer in four views`, async ({ browser }) => {
    const page = await (await browser.newContext({ colorScheme })).newPage();
    for (const path of ['/explore?metric=diabetes', '/explore?metric=diabetes&state=KY&nchs=1&fips=21111', '/explore?metric=routine-checkup&level=state&fips=51', '/explore?metric=stroke&range=v0_100']) {
      await page.goto(path);
      await expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');
      await expectNoA11yViolations(page);
    }
  });

  test(`a11y ${colorScheme}: the Explorer with States disabled, with no rows, and refused`, async ({ browser }) => {
    const page = await (await browser.newContext({ colorScheme })).newPage();
    for (const path of ['/explore?metric=short-sleep&fips=09170', '/explore?metric=diabetes&range=v50_60']) {
      await page.goto(path);
      await expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');
      await expectNoA11yViolations(page);
    }
    await page.route('**/data/metrics/diabetes.json', (route) => route.fulfill({ status: 404 }));
    await page.goto('/explore');
    await expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'refused');
    await expectNoA11yViolations(page);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: the Explorer in a short window`, async ({ browser }) => {
    const page = await (await browser.newContext({ colorScheme, viewport: { width: 1000, height: 420 } })).newPage();
    for (const path of ['/explore?metric=diabetes', '/explore?metric=diabetes&state=KY&fips=21111']) {
      await page.goto(path);
      await expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');
      await expectNoA11yViolations(page);
    }
  });
}

test('the map figure never becomes a scroller of its own', async ({ page }) => {
  for (const size of [{ width: 1000, height: 420 }, { width: 1280, height: 600 }, { width: 1600, height: 900 }]) {
    await page.setViewportSize(size);
    await page.goto('/explore?metric=diabetes&state=VA');
    await drawn(page);
    const figure = page.locator('ea-explorer figure.map');
    expect(await figure.evaluate((f) => f.scrollHeight - f.clientHeight), JSON.stringify(size)).toBeLessThanOrEqual(0);
    await expect(figure).toHaveCSS('overflow-y', 'visible');
    // When it stays in view beside the table, all of it fits in the window.
    if (await figure.evaluate((f) => getComputedStyle(f).position === 'sticky')) {
      expect((await figure.boundingBox())!.height, JSON.stringify(size)).toBeLessThanOrEqual(size.height);
    }
  }
});

test('the whole flow works from the keyboard', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  // The outline of whatever carries the focus ring: a hidden radio shows it on its label text.
  const ring = () => page.evaluate(() => {
    const active = document.activeElement as HTMLElement;
    const carrier = active.matches('.seg input') ? (active.nextElementSibling as HTMLElement) : active;
    const style = getComputedStyle(carrier);
    return `${style.outlineStyle} ${style.outlineWidth}`;
  });
  const tabTo = async (target: ReturnType<Page['locator']>, limit = 12) => {
    for (let i = 0; i < limit; i++) {
      await page.keyboard.press('Tab');
      expect(await ring(), `focus ring at stop ${i}`).toBe('solid 3px');
      if (await target.evaluate((node) => node === document.activeElement)) return;
    }
    throw new Error('Tab never reached the target');
  };

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();

  await tabTo(page.getByLabel('Measure'));
  await page.keyboard.type('Stroke');
  await expect(page).toHaveURL('/explore?metric=stroke');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Age-adjusted' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL('/explore?metric=stroke&adj=crude');
  expect(await ring()).toBe('solid 3px');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Counties' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(stateSelect(page)).toBeFocused();
  await page.keyboard.type('Virginia');
  await expect(page).toHaveURL('/explore?metric=stroke&adj=crude&state=VA');

  await page.keyboard.press('Tab');
  await expect(rangeSelect(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Large central metro')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL('/explore?metric=stroke&adj=crude&state=VA&nchs=1');
  await expect(page.getByLabel('Large central metro')).toBeFocused();

  // Past the controls: the other five classes, the table region, its three sortable heads, then the first place.
  const place = page.locator('ea-explorer tbody').getByRole('button', { name: 'Arlington County, VA' });
  await tabTo(place);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/explore?metric=stroke&adj=crude&state=VA&nchs=1&fips=51013');
  await expect(panelOf(page).getByRole('heading')).toHaveText('Arlington County, Virginia');
  await expect(place).toBeFocused();

  // Back from the table into the panel, and out of the selection.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(panelOf(page).getByRole('button', { name: 'Clear selection' })).toBeFocused();
  expect(await ring()).toBe('solid 3px');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/explore?metric=stroke&adj=crude&state=VA&nchs=1');
  // The button is gone; the keyboard is on the panel's heading, and it shows.
  await expect(panelOf(page).getByRole('heading')).toBeFocused();
  expect(await ring()).toBe('solid 3px');
});

test('at phone width the page is one column and nothing overflows sideways except the table wrapper', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ['/explore?metric=diabetes', '/explore?metric=diabetes&range=v9_20&fips=09170', '/explore?metric=short-sleep&state=VA']) {
    await page.goto(path);
    await drawn(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
    const box = async (selector: string) => (await page.locator(`ea-explorer ${selector}`).boundingBox())!;
    const [map, panel, table] = [await box('figure.map'), await box('.panel'), await box('.lt')];
    expect(map.y + map.height).toBeLessThanOrEqual(panel.y);
    expect(panel.y + panel.height).toBeLessThanOrEqual(table.y);
    for (const b of [map, panel, table]) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(375);
    }
  }
});
