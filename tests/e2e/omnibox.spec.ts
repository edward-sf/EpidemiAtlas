import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';

const NAME = 'Search places and indicators';

test('keyboard: open, search, go to a county', async ({ page }) => {
  await page.goto('/explore');
  await page.keyboard.press('ControlOrMeta+k');
  const box = page.getByRole('combobox', { name: NAME });
  await expect(box).toBeFocused();
  await box.fill('fairfax');
  await expect(page.getByRole('dialog').getByRole('option')).toHaveCount(2);
  await expect(page.getByRole('status', { name: 'Search results' })).toHaveText('2 places, 0 indicators');
  await page.keyboard.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', /.+/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/atlas/virginia/fairfax-city'); // 404 until Task 7; the URL is what is asserted
});

test('more matches than fit: the status says how many and how to narrow them', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: NAME }).click();
  const box = page.getByRole('combobox', { name: NAME });
  await box.fill('a');
  await expect(page.getByRole('dialog').getByRole('option', { name: /FIPS/ })).toHaveCount(8);
  await expect(page.getByRole('status', { name: 'Search results' })).toHaveText(/^8 of \d+ places, \d+ indicators\. Add a state to narrow the list, for example “a,\s[a-z]{2}”\.$/);
  await box.fill('fairfax');
  await expect(page.getByRole('status', { name: 'Search results' })).toHaveText('2 places, 0 indicators');
});

test('Escape closes and returns focus to the trigger', async ({ page }) => {
  await page.goto('/explore');
  const trigger = page.getByRole('button', { name: NAME });
  await trigger.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('an indicator result goes to the Explorer', async ({ page }) => {
  await page.goto('/explore');
  await page.getByRole('button', { name: NAME }).click();
  await page.getByRole('combobox', { name: NAME }).fill('bmi');
  await expect(page.getByRole('dialog').getByRole('option')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/explore?metric=obesity');
});

test('Enter typed before the index arrives follows the first result once it loads', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/data/search-index.json', async (r) => {
    await gate;
    await r.continue();
  });
  await page.goto('/explore');
  await page.getByRole('button', { name: NAME }).click();
  await page.getByRole('combobox', { name: NAME }).fill('fairfax');
  await expect(page.getByRole('status', { name: 'Search results' })).toHaveText('Loading search…');
  await page.keyboard.press('Enter');
  release();
  await expect(page).toHaveURL('/atlas/virginia/fairfax-county');
});

test('index unavailable', async ({ page }) => {
  await page.route('**/data/search-index.json', (r) => r.abort());
  await page.goto('/explore');
  await page.getByRole('button', { name: NAME }).click();
  await expect(page.getByText('Search is unavailable right now.')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Browse the Atlas' })).toHaveAttribute('href', '/atlas');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: /explore with the dialog open`, async ({ browser }) => {
    const page = await (await browser.newContext({ colorScheme })).newPage();
    await page.goto('/explore');
    await page.getByRole('button', { name: NAME }).click();
    await page.getByRole('combobox', { name: NAME }).fill('fairfax');
    await expect(page.getByRole('dialog').getByRole('option')).toHaveCount(2);
    await expectNoA11yViolations(page);
  });
}
