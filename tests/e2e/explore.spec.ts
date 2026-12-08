import { test, expect, type Page } from '@playwright/test';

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
  await expect(ex.getByRole('table')).toHaveAccessibleName('Table 1. US counties');
  await expect(ex.locator('tbody tr').first()).toContainText('Fairfax city, VA');
  await expect(ex.locator('tbody tr').first()).toContainText('19.3%');
  await expect(ex.locator('tbody tr').first()).toContainText('95% CI 17.8–20.8');
  await expect(ex.locator('tbody tr').first()).toContainText('25,144');
  await expect(ex.locator('tbody tr').first()).toContainText('Large fringe metro');
  await expect(ex.locator('tbody tr').last()).toContainText('Earlier survey year (2022)');
  await expect(ex.getByRole('columnheader', { name: 'Diabetes' })).toHaveAttribute('aria-sort', 'descending');
  await expect(page.getByLabel('Measure')).toHaveValue('diabetes');
  await expect(page.getByLabel('Age-adjusted')).toBeChecked();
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
  await expect(ex.getByRole('table')).toHaveAccessibleName('Table 1. Counties in Virginia');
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
  await expect(ex.getByRole('table')).toHaveAccessibleName('Table 1. States');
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

test('a value range that is not a range is refused in place, and the address stays', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&range=v14_18.8');
  await drawn(page);
  const from = page.getByLabel('From');
  await from.fill('30');
  await from.press('Enter');
  await expect(page).toHaveURL('/explore?metric=diabetes&range=v14_18.8');
  expect(await from.evaluate((el: HTMLInputElement) => el.validationMessage)).toBe('From must be lower than To, and both between 0 and 100.');
  await expect(rangeSelect(page)).toHaveValue('v');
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
