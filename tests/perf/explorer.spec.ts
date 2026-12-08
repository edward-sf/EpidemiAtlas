// The Data Explorer's speed budgets (design section 8), measured on a real build in Chromium at 4x CPU throttle.
// The deploy workflow runs this before it deploys. It refuses the fixture: eight counties prove nothing about 3,144.
import { appendFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const RUNS = 10;
const FIRST_MAP_MS = 1500;
const REPAINT_MS = 100;
/** Event Timing reports nothing under 16 ms, so a click with no entry took at most that. */
const FLOOR_MS = 16;

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const drawn = (page: Page) => expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');

/** Real clicks, each timed by the browser from the input to the next painted frame. */
async function timeClicks(page: Page, click: (i: number) => Promise<void>): Promise<number[]> {
  await page.evaluate(() => { (window as unknown as { clicks: number[] }).clicks.length = 0; });
  for (let i = 0; i < RUNS; i++) {
    await click(i);
    await page.waitForTimeout(300);
  }
  const seen = await page.evaluate(() => (window as unknown as { clicks: number[] }).clicks);
  expect(seen.length).toBeLessThanOrEqual(RUNS);
  return [...seen, ...Array<number>(RUNS - seen.length).fill(FLOOR_MS)];
}

test('the Explorer meets its speed budgets on a real build', async ({ page, request }) => {
  const catalog = await (await request.get('/data/catalog.json')).json();
  expect(catalog.counts.counties, 'Run this on a real build: DATA_ROOT=. npm run build').toBeGreaterThanOrEqual(3000);
  expect(catalog.synthetic).toBe(false);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  // First map: navigation start to the frame that shows it, with the files already in the browser's cache.
  await page.goto('/explore?metric=diabetes');
  await drawn(page);
  const first: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    await page.goto('/explore?metric=diabetes');
    await page.waitForFunction(() => performance.getEntriesByName('explorer-drawn').length > 0);
    first.push(await page.evaluate(() => performance.getEntriesByName('explorer-drawn')[0].startTime));
  }

  // Repaint: a full recolour (the estimate-type switch) and a filter (an urban–rural class).
  await drawn(page);
  await expect(page.locator('ea-explorer .counties path')).toHaveCount(catalog.counts.counties);
  await page.evaluate(() => {
    const clicks: number[] = [];
    (window as unknown as { clicks: number[] }).clicks = clicks;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (entry.name === 'click') clicks.push(entry.duration);
    }).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit);
  });
  // Prove the timing is observed at all before trusting a small number: a click that blocks for 60 ms must be reported as one.
  expect(await page.evaluate(() => PerformanceObserver.supportedEntryTypes.includes('event'))).toBe(true);
  await page.evaluate(() => {
    const probe = document.createElement('button');
    probe.id = 'perf-probe';
    probe.textContent = 'probe';
    probe.style.cssText = 'position:fixed;top:0;left:0;z-index:9';
    probe.addEventListener('click', () => { const t = performance.now(); while (performance.now() - t < 60); });
    document.body.append(probe);
  });
  await page.locator('#perf-probe').click();
  await page.waitForTimeout(300);
  const probe = await page.evaluate(() => (window as unknown as { clicks: number[] }).clicks);
  expect(probe, 'a 60 ms click was observed once').toHaveLength(1);
  expect(probe[0]).toBeGreaterThanOrEqual(56);
  await page.evaluate(() => document.getElementById('perf-probe')!.remove());

  const recolour = await timeClicks(page, (i) => page.getByLabel(i % 2 === 0 ? 'Crude' : 'Age-adjusted').click());
  await expect(page).toHaveURL('/explore?metric=diabetes');
  const filter = await timeClicks(page, () => page.getByLabel('Micropolitan').click());
  await expect(page).toHaveURL('/explore?metric=diabetes');

  const lines = [
    `Explorer first map: ${Math.round(median(first))} ms (budget ${FIRST_MAP_MS})`,
    `Explorer estimate-type repaint: ${Math.round(median(recolour))} ms (budget ${REPAINT_MS})`,
    `Explorer filter repaint: ${Math.round(median(filter))} ms (budget ${REPAINT_MS})`,
  ];
  for (const line of lines) console.log(line);
  console.log(`all runs: first map ${first.map(Math.round).join(' ')}; estimate type ${recolour.join(' ')}; filter ${filter.join(' ')}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.map((l) => `- ${l}`).join('\n')}\n`);

  // The long table, which the eight-county fixture cannot show.
  const rows = page.locator('ea-explorer tbody tr');
  await expect(rows).toHaveCount(50);
  await page.getByRole('button', { name: `Show all ${catalog.counts.counties.toLocaleString('en-US')}` }).click();
  await expect(rows).toHaveCount(catalog.counts.counties);
  // "Show all" is for that list only: the next change of view is back to 50 rows, so it stays inside the repaint budget.
  await page.getByLabel('Crude').click();
  await expect(page).toHaveURL('/explore?metric=diabetes&adj=crude');
  await expect(rows).toHaveCount(50);
  await expect(page.getByRole('button', { name: `Show all ${catalog.counts.counties.toLocaleString('en-US')}` })).toBeVisible();

  expect(median(first), lines[0]).toBeLessThan(FIRST_MAP_MS);
  expect(median(recolour), lines[1]).toBeLessThan(REPAINT_MS);
  expect(median(filter), lines[2]).toBeLessThan(REPAINT_MS);
});
