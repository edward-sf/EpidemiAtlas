# EpidemiAtlas v0.2 (v1.0 Leg 2) — App Shell, Hub & Atlas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the static website's shell, search, Hub (`/`) and Atlas (`/atlas/**`, 51 state and 3,144 county Factbook pages) from the pipeline's output, and the workflow that deploys it to Cloudflare Workers.

**Architecture:** One Astro project at the repository root, fully static (no adapter, no Worker script). Pages read the pipeline's build-only JSON at build time through one loader; `DATA_ROOT` switches between real output (`.`) and the committed fixture (`fixtures/mini`). All interactivity on these pages is plain TypeScript in Astro `<script>` tags; the age-adjusted/crude switch is CSS only. Visual identity sits behind `tokens.css` and `color-scales.ts`, with values taken from the locked design direction (decision 3).

**Tech Stack:** Node ≥ 22.12 (CI: 24), Astro 7, TypeScript 6, `@astrojs/check`, `@astrojs/sitemap`, `topojson-client` (Hub only), Vitest 5, Playwright + `@axe-core/playwright`, Wrangler 4, GitHub Actions.

**Spec:** `docs/specs/2026-12-03-epidemiatlas-v1-design.md` — this plan implements Subsystem 2 (Sections 3, 5.1, 5.5 except Surface 1, 5.6, 5.7, 5.8, and the Subsystem 2 bullet of 5.9). The data contract is Section 5.4 plus the `description` fields in `schemas/*.schema.json`. Read those before starting any task.

## Decisions this plan makes (confirm with the Partner before Task 1)

1. **No React in this leg.** The spec asks for React islands and also caps Factbook island JS at 25 KB gzipped; React with `react-dom` alone is more than twice that. Hub and Atlas interactivity is plain TypeScript. React arrives with `/explore` in Subsystem 3. *Confirmed by the Partner, 2026-12-04.*
2. **`/explore` is a stub page** in this leg, so every "Map →" link resolves. Subsystem 3 replaces it.
3. **The design direction is locked: "The Statistical Abstract".** The Partner chose it in the `/impeccable` session on 2026-12-04. Three files carry it, and every task that writes markup or CSS reads them first:
   - `PRODUCT.md` — who the site is for and what it must never imply.
   - `.impeccable/surfaces/src-pages-atlas-state-county-astro.md` — the surface brief and its direction contract (palette, type, table grammar, first viewport).
   - `docs/design/county-factbook-direction.html` — the chosen sketch of the county page. The build matches its arrangement, palette, type and density, and may lift its markup and CSS.

   `DESIGN.md` does not exist yet. The skill writes it from the built pages, in Task 7's last step; Tasks 8 and 9 then read it as well. The token names, the exact UI labels, the markup the tests select on, and the AA checks in this plan stay fixed. The three choropleth ramps in Task 3 are fixed inputs: they change only if the Partner approves replacements that are still 5-class, ordered by lightness and colorblind-safe.
4. **The production URL is not chosen yet.** It comes from the `SITE_URL` variable at build time; local and fixture builds use `http://localhost:8787`.
5. **Deploy is manual** (`workflow_dispatch`). Nothing in this plan deploys; the Partner runs the workflow.

## Global Constraints

- All pages are prerendered. No adapter, no `main` in `wrangler.jsonc`, no Worker invocation on page views.
- URLs have no trailing slash: `/atlas/virginia`, `/atlas/virginia/fairfax-city`. Astro: `trailingSlash: 'never'`, default `build.format`. Wrangler: `assets.html_handling: "drop-trailing-slash"`, `assets.not_found_handling: "404-page"`.
- `astro.config.mjs` sets `publicDir` to `<DATA_ROOT>/public`, so **no file other than pipeline output lives in a `public/` folder**. Other static files are imported from `src/assets/` or served by an endpoint.
- `/` and `/atlas/**` never load `maplibre-gl`, React, or any UI framework. Script on a Factbook page totals under 25 KB gzipped.
- Deployed file count stays under 4,000.
- TypeScript is `^6` (`@astrojs/check` does not accept 7). `tsconfig.json` extends `astro/tsconfigs/strict`.
- Astro 7 specifics: set `compressHTML: true` (the new default drops whitespace between elements on separate lines); the compiler rejects invalid nesting such as `<div>` inside `<p>`; use `import.meta.env.SITE`, not `Astro.site`; `getStaticPaths` params are strings.
- A `missing` or `not_published` row, or an `ok` row whose value is `null` in one mode, never renders a number, `0`, a rank, a badge or a strip marker. It renders the exact text in Task 5.
- A bare rank number is never shown. Ranks read `Xth highest of N` (spec 5.3 overrides the `#X of N` wording in 5.5).
- Exact labels: `Modeled Estimate · CDC PLACES` (county figures), `Survey Estimate · BRFSS` (state figures), `US · CDC PLACES` (every US marker), `Earlier survey year (YYYY)` (backfilled rows), `Above US` / `Below US` / `Similar to US`. The word "significant" appears nowhere.
- Status and comparison are never carried by color alone: every badge, strip marker and missing state has text, and strip markers differ in shape.
- Every number in a table, strip or rank uses the `.num` class (`font-variant-numeric: tabular-nums`).
- WCAG 2.1 AA in light and dark themes; every control keyboard operable with a visible focus ring; motion only inside `@media (prefers-reduced-motion: no-preference)`.
- Tests never hard-code the fixture's `build_id`; they read it from `fixtures/mini/public/data/catalog.json`.
- The pipeline (`pipeline/`, `schemas/`, `fixtures/`, `tests/*.py`) is not modified. If a page needs data the files lack, stop and report to the Partner.
- Commit after every task with a conventional-commit message.

## Review Focus

Inputs the spec implies but does not spell out. Each has a test in the task named.

1. **Synthetic data mistaken for real.** A fixture build shows a "Synthetic test data" banner on every page, and the deploy workflow refuses to deploy when `catalog.synthetic` is true. → Task 3, Task 11.
2. **Half-updated or absent pipeline output.** If `data/processed` is missing, or a file's `build_id` differs from `catalog.json`, the site build fails with one sentence naming the files and the command to run, instead of rendering mixed figures. → Task 2.
3. **One adjustment mode withheld.** An `ok` row with `aa.value: null` (Nevada's age-adjusted stroke figure in the real data; absent from the fixture) shows "No age-adjusted estimate published" in that mode and the full figure in the other. → Task 5.
4. **Search input the index does not expect.** `Doña Ana`, `St. Louis`, `O'Brien`, `Cook, IL`, a lone `(` and a 5-digit FIPS all return sensible results or none, without throwing; if the index cannot be fetched, the Omnibox says so and links to `/atlas`. → Task 4.
5. **Clipboard refused.** When the browser denies clipboard access, "Copy Citation" selects the citation text and says how to copy it, rather than reporting success or doing nothing. → Task 6.

## File Structure

```
package.json  tsconfig.json  astro.config.mjs  wrangler.jsonc  vitest.config.ts  playwright.config.ts
.github/workflows/site.yml          typecheck, unit, fixture build, dist checks, e2e + axe
.github/workflows/deploy.yml        manual: pipeline build -> site build -> wrangler deploy
src/
  assets/favicon.svg
  styles/tokens.css                 semantic custom properties, light/dark
  styles/base.css                   reset, type, .num, focus ring, adj switch rules, shared table/card/badge styles
  lib/types.ts                      TypeScript shapes of the pipeline files
  lib/data.ts                       build-time loaders (node:fs); the only code that reads DATA_ROOT
  lib/format.ts                     number, CI, ordinal, year-list formatters; NCHS and region names
  lib/links.ts                      stateUrl, countyUrl, exploreUrl
  lib/indicators.ts                 row -> display text, badge tone, rank text, strip geometry
  lib/citation.ts                   citation text
  lib/color-scales.ts               ramps, missing fill, classIndex
  lib/search.ts                     pure search over search-index.json
  layouts/Base.astro                <html>, head, skip link, banner, Header, <main>, Footer, Omnibox
  components/shell/{Header,Footer}.astro
  components/omnibox/Omnibox.astro
  components/atlas/{AdjSwitch,IndicatorTables,BenchmarkStrip,LocatorState,LocatorCounty,NchsBar,FilterTable,PlaceCards,Provenance}.astro
  components/hub/{Pulse,DomainCards,StateMatrix,Methodology}.astro
  pages/index.astro  pages/explore.astro  pages/404.astro  pages/robots.txt.ts
  pages/atlas/index.astro  pages/atlas/[state]/index.astro  pages/atlas/[state]/[county].astro
tests/unit/*.test.ts                Vitest, DATA_ROOT=fixtures/mini
tests/dist/*.test.ts                Vitest, reads dist/ after a build
tests/e2e/*.spec.ts                 Playwright against `wrangler dev` serving the fixture build
```

`tests/*.py` and `tests/raw_mini/` belong to the pipeline and stay where they are.

---

### Task 1: Project scaffold and a served page

**Files:**
- Create: `package.json`, `tsconfig.json`, `astro.config.mjs`, `wrangler.jsonc`, `vitest.config.ts`, `playwright.config.ts`, `src/layouts/Base.astro`, `src/pages/index.astro`, `src/pages/404.astro`, `src/assets/favicon.svg`, `.github/workflows/site.yml`
- Modify: `.gitignore` (add `node_modules/`, `dist/`, `.astro/`, `.wrangler/`, `test-results/`, `playwright-report/`)
- Test: `tests/e2e/shell.spec.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build` (`astro build`), `build:fixture` (`DATA_ROOT=fixtures/mini astro build`), `check` (`astro check`), `test` (`vitest run tests/unit`), `test:dist` (`vitest run tests/dist`), `test:e2e` (`playwright test`). `Base.astro` props `{ title: string; description: string; density?: 'read' | 'operate' }` with a default slot rendered inside `<main id="main">`.
- Produces: `vitest.config.ts` sets `test.env.DATA_ROOT = 'fixtures/mini'`. `playwright.config.ts` sets `baseURL: 'http://localhost:8787'`, `webServer: { command: 'npx wrangler dev --port 8787', url: 'http://localhost:8787', reuseExistingServer: !process.env.CI }`, Chromium only.

- [ ] **Step 1: Write the failing test** in `tests/e2e/shell.spec.ts`

```ts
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
```

- [ ] **Step 2: Scaffold.** `npm init -y`, then `npm i astro @astrojs/check typescript@^6` and `npm i -D vitest @playwright/test @axe-core/playwright wrangler`; `npx playwright install chromium`. Set `"type": "module"`, `"private": true`, `"license": "GPL-3.0-only"`, `"engines": { "node": ">=22.12" }` and the scripts above.

- [ ] **Step 3: Write `astro.config.mjs`**

```js
import { defineConfig } from 'astro/config';
import { resolve } from 'node:path';

const dataRoot = process.env.DATA_ROOT ?? '.';

export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:8787',
  trailingSlash: 'never',
  compressHTML: true,
  publicDir: resolve(dataRoot, 'public'),
});
```

- [ ] **Step 4: Write `wrangler.jsonc`**

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "epidemiatlas",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",
    "html_handling": "drop-trailing-slash",
    "not_found_handling": "404-page"
  },
  "observability": { "enabled": true, "traces": { "enabled": true } }
}
```

Run `npx wrangler deploy --dry-run`. If it rejects the `traces` key, use the key the local `config-schema.json` gives for trace collection and note the change in the commit message.

- [ ] **Step 5: Write `Base.astro`, `index.astro` (an `<h1>EpidemiAtlas</h1>` placeholder) and `404.astro`** (h1 `Page not found`, links to `/` and `/atlas`). `Base.astro` imports the favicon with `?url` and sets `<title>{title} · EpidemiAtlas</title>` (the home page passes its full title).

- [ ] **Step 6: Run** `npm run build:fixture && npm run test:e2e` — Expected: 3 passed.

- [ ] **Step 7: Write `.github/workflows/site.yml`**: on `push` to `main` and `pull_request`; Node 24; `npm ci`, `npx playwright install --with-deps chromium`, `npm run check`, `npm test`, `npm run build:fixture`, `npm run test:dist`, `npm run test:e2e`. Use the same `actions/checkout` version as `pipeline.yml`. (`test` and `test:dist` have no files yet; pass `--passWithNoTests` in both scripts.)

- [ ] **Step 8: Commit** — `feat: scaffold the Astro site and serve it through wrangler`

---

### Task 2: Data loader, types, formatters, links

**Files:**
- Create: `src/lib/types.ts`, `src/lib/data.ts`, `src/lib/format.ts`, `src/lib/links.ts`
- Test: `tests/unit/data.test.ts`, `tests/unit/format.test.ts`, `tests/unit/links.test.ts`

**Interfaces:**
- Produces (`types.ts`), written by hand from `schemas/*.schema.json`:
  `Adj = 'aa' | 'cr'`; `Status = 'ok' | 'missing' | 'not_published'`; `VsUs = 'above' | 'below' | 'similar'`; `Polarity = 'adverse' | 'protective'`;
  `ModeStats { value, lo, hi: number | null; rank, n_ranked: number | null; pct?: number | null; vs_us: VsUs | null }`;
  `IndicatorRow { measure_id: string; status: Status; data_year: number | null; backfilled: boolean; aa: ModeStats | null; cr: ModeStats | null }`;
  `Measure`, `Domain`, `Catalog`, `StateFile`, `StateCountyRow`, `CountiesFile`, `County`, `Neighbor`, `Peer` (`basis: 'state' | 'division' | 'nation'`), `Summary { min, max, median: number; n_valid: number }`, `MetricHeader { breaks: { county: Record<Adj, { q5: number[]; q10: number[] } | null> | null; state: Record<Adj, { q5: number[] } | null> | null }; summary: { county: Record<Adj, Summary | null> | null; state: Record<Adj, Summary | null> | null } }` (a level or mode with no values is `null`, per `schemas/metrics.schema.json`), `SearchIndex`.
- Produces (`data.ts`): `loadCatalog(): Catalog`; `loadStates(): StateFile[]` (sorted by `fips`); `loadCounties(stateFips: string): CountiesFile`; `loadMetricHeaders(): Record<string, MetricHeader>` (the `breaks` and `summary` header of each `public/data/metrics/<id>.json`). All memoised; all read under `process.env.DATA_ROOT ?? '.'`.
- Produces (`format.ts`): `pct(14) → '14.0%'`; `ci(12.5, 15.5) → '95% CI 12.5–15.5'`; `int(8715698) → '8,715,698'`; `area(567.6) → '567.6 sq mi'`; `ordinal(n)`; `yearList(years: number[])`; `NCHS_NAMES` (`1` Large central metro, `2` Large fringe metro, `3` Medium metro, `4` Small metro, `5` Micropolitan, `6` Noncore); `REGIONS = ['northeast','midwest','south','west']` with display names.
- Produces (`links.ts`): `stateUrl(stateSlug)`, `countyUrl(stateSlug, countySlug)`, `exploreUrl(p: { metric?: string; state?: string; fips?: string })`.

- [ ] **Step 1: Write the failing tests**

```ts
// data.test.ts
test('loads the fixture', () => {
  const cat = loadCatalog();
  expect(cat.measures).toHaveLength(32);
  expect(loadStates().map((s) => s.fips)).toEqual(['09', '11', '21', '51']);
  expect(Object.keys(loadCounties('51').counties)).toEqual(['51013', '51059', '51600']);
  expect(loadMetricHeaders().diabetes.summary.county!.aa!.median).toBe(14.7);
});
test('every loaded file carries the catalog build_id', () => {
  const id = loadCatalog().build_id;
  for (const s of loadStates()) { expect(s.build_id).toBe(id); expect(loadCounties(s.fips).build_id).toBe(id); }
});
// Each of the next two copies fixtures/mini to a temp dir, changes it, points DATA_ROOT at it,
// calls vi.resetModules() and imports data.ts afresh.
test('missing output names the fix', async () => {
  // temp dir with no data/processed
  expect(() => mod.loadStates()).toThrow(/uv run pipeline build.*npm run build:fixture/s);
});
test('mixed builds are refused', async () => {
  // states/51.json rewritten with build_id "other"
  expect(() => mod.loadStates()).toThrow(/Mixed data builds.*states\/51\.json/s);
});

// format.test.ts
expect(pct(14)).toBe('14.0%');
expect(ci(12.5, 15.5)).toBe('95% CI 12.5–15.5');
expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal))
  .toEqual(['1st','2nd','3rd','4th','11th','12th','13th','21st','22nd','101st','111th']);
expect(yearList([2023])).toBe('2023');
expect(yearList([2023, 2021, 2022, 2022])).toBe('2021–2023');
expect(yearList([2021, 2023])).toBe('2021, 2023');

// links.test.ts
expect(countyUrl('virginia', 'fairfax-city')).toBe('/atlas/virginia/fairfax-city');
expect(exploreUrl({})).toBe('/explore');
expect(exploreUrl({ fips: '51600', state: 'VA', metric: 'diabetes' }))
  .toBe('/explore?metric=diabetes&state=VA&fips=51600');
```

- [ ] **Step 2: Run** `npm test` — Expected: FAIL, modules not found.
- [ ] **Step 3: Implement the four modules.** `data.ts` error messages: `No pipeline output under <root>. Run "uv run pipeline build", or use "npm run build:fixture".` and `Mixed data builds: catalog.json is <a> but <relative file> is <b>. Re-run "uv run pipeline build".`
- [ ] **Step 4: Run** `npm test && npm run check` — Expected: PASS, 0 errors.
- [ ] **Step 5: Commit** — `feat: add the build-time data loader, formatters and URL builders`

---

### Task 3: Tokens, color scales, shell, stub pages

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/base.css`, `src/lib/color-scales.ts`, `src/components/shell/Header.astro`, `src/components/shell/Footer.astro`, `src/pages/explore.astro`
- Modify: `src/layouts/Base.astro`
- Test: `tests/unit/color-scales.test.ts`, `tests/e2e/shell.spec.ts`, `tests/e2e/a11y.ts` (helper)

**Interfaces:**
- Produces (`tokens.css`): on `:root` with `color-scheme: light dark` and `light-dark()` values — `--bg-canvas`, `--bg-surface`, `--text-primary`, `--text-muted`, `--border-subtle`, `--accent-primary`, `--tone-favorable`, `--tone-unfavorable`, `--tone-neutral`, `--font-display`, `--font-sans`, `--font-mono`, `--space-1`…`--space-6`. `[data-density='read']` and `[data-density='operate']` set `--row-pad` and `--measure`. Light-scheme values come from the direction contract (paper `#ffffff`, ink `#1a1a1a`, spot `#0e5a6b`, rule `#8c8c8c`, favorable `#0868ac`, unfavorable `#c2410c`); the dark-scheme values are this task's to choose, and both schemes must meet AA. All three font tokens resolve to `"STIX Two Text", serif`, with `font-variant-numeric: tabular-nums lining-nums` on `body`. The font is self-hosted `woff2` (regular and italic, latin and latin-ext) imported from `src/assets/fonts/`, never `public/` (pipeline output) and never a third-party host; fetch it with `~/.claude/skills/impeccable/scripts/impeccable font-fetch "STIX Two Text" --italic --out src/assets/fonts`.
- Consumes: the three design files named in decision 3. **If any is missing, stop and tell the Partner; do not invent a look.** No cards, shadows or rounded corners: the direction contract's table grammar (heavy top rule, spanner heads, dot leaders, footnote marks) is the component language.
- Produces (`color-scales.ts`):

```ts
// 5-class ColorBrewer ramps (OrRd, GnBu, PuOr), all rated colorblind-safe. Apache-2.0, colorbrewer2.org.
export const sequentialAdverse = ['#fef0d9', '#fdcc8a', '#fc8d59', '#e34a33', '#b30000'] as const;
export const sequentialProtective = ['#f0f9e8', '#bae4bc', '#7bccc4', '#43a2ca', '#0868ac'] as const;
export const divergingBenchmark = ['#5e3c99', '#b2abd2', '#f7f7f7', '#fdb863', '#e66101'] as const;
export const missingDataFill = '#d9d9d9';
export function rampFor(polarity: Polarity): readonly string[];
export function classIndex(value: number, breaks: number[]): number; // count of breaks strictly below value
export function missingPattern(ctx: CanvasRenderingContext2D): CanvasPattern; // diagonal hatch over missingDataFill
```

- Produces (`a11y.ts`): `expectNoA11yViolations(page: Page): Promise<void>` — runs axe with tags `wcag2a, wcag2aa, wcag21a, wcag21aa` and fails on any `serious` or `critical` violation.
- Produces (shell): Header with brand link `/`, nav links `Data Explorer` (`/explore`) and `Jurisdiction Atlas` (`/atlas`) with `aria-current="page"` on the active one, and `<button id="omnibox-open">Search places and indicators</button>`. Footer shows `Data build <build_id>` and the source line `CDC PLACES <primary label> · BRFSS · US Census <popest label>`. A skip link to `#main` is the first focusable element. `<body data-build-id={build_id}>`.

- [ ] **Step 1: Write the failing tests**

```ts
// color-scales.test.ts
expect(classIndex(13.82, [13.82, 14.16, 15.92, 18.86])).toBe(0);
expect(classIndex(13.83, [13.82, 14.16, 15.92, 18.86])).toBe(1);
expect(classIndex(99, [13.82, 14.16, 15.92, 18.86])).toBe(4);
expect(rampFor('adverse')).toBe(sequentialAdverse);
expect(rampFor('protective')).toBe(sequentialProtective);
for (const r of [sequentialAdverse, sequentialProtective, divergingBenchmark]) expect(r).toHaveLength(5);

// shell.spec.ts (add)
test('shell: skip link, nav, build id, synthetic banner', async ({ page }) => {
  await page.goto('/explore');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Data Explorer' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('contentinfo')).toContainText(`Data build ${buildId}`); // read from the fixture catalog
  await expect(page.getByRole('status', { name: 'Data notice' })).toContainText('Synthetic test data');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Data Explorer');
});
for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: /explore and 404`, async ({ browser }) => {
    const page = await browser.newPage({ colorScheme });
    for (const path of ['/explore', '/no-such-page']) { await page.goto(path); await expectNoA11yViolations(page); }
  });
}
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** The banner is `<p role="status" aria-label="Data notice">Synthetic test data. These figures are made up and are not health statistics.</p>`, rendered only when `catalog.synthetic` is true. `explore.astro`: h1 `Data Explorer`, one paragraph saying the interactive map arrives in the next release, and a link to `/atlas`; it accepts any query string. `base.css` includes `.num`, a `:focus-visible` ring using `--accent-primary`, and `@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }`.
- [ ] **Step 4: Run** `npm test && npm run build:fixture && npm run test:e2e` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: add design tokens, color scales and the site shell`

---

### Task 4: Omnibox

**Files:**
- Create: `src/lib/search.ts`, `src/components/omnibox/Omnibox.astro`
- Modify: `src/layouts/Base.astro` (render `<Omnibox />` once, after the footer)
- Test: `tests/unit/search.test.ts`, `tests/e2e/omnibox.spec.ts`

**Interfaces:**
- Consumes: `SearchIndex` (Task 2), `stateUrl`, `countyUrl`, `exploreUrl` (Task 2), `#omnibox-open` (Task 3).
- Produces:

```ts
export interface PlaceHit { fips: string; label: string; sublabel: string; href: string }
export interface MeasureHit { id: string; label: string; href: string }
export function buildSearcher(index: SearchIndex): (query: string) => { places: PlaceHit[]; measures: MeasureHit[] };
```

Search rules (the test pins them):
- Normalise query and names: lower-case, strip diacritics (`normalize('NFD')`), turn every non-alphanumeric run into one space, trim. No regular expression is built from user input.
- Empty normalised query → no hits.
- All digits (1–5) → places whose `fips` starts with the query, in `fips` order (2-digit codes first); no measures.
- `A, B` (split at the last comma): `B` restricts places to the state whose `state_abbr` equals `B` or whose state name starts with `B`; `A` is matched as below.
- Place tiers: 0 = query equals `name`, `namelsad` or (2 letters) a state's `state_abbr`; 1 = `name` or `namelsad` starts with it; 2 = any word starts with it; 3 = substring. Order: tier, then states before counties, then `pop` descending. Max 8.
- Measure tiers over `name`, `short_name` and each synonym, same four tiers, catalog order within a tier. Max 5.
- Labels: state → `name`, sublabel `State · FIPS 51`; county → `<namelsad>, <state_abbr>`, sublabel `County · FIPS 51600`. A county's state slug is the `slug` of the 2-digit row with the same `state_abbr`. Measure `href` is `exploreUrl({ metric: id })`.

- [ ] **Step 1: Write the failing unit test** (index = `fixtures/mini/public/data/search-index.json`)

```ts
const s = buildSearcher(index);
expect(s('fairfax').places.map((p) => p.fips)).toEqual(['51059', '51600']);
expect(s('fairfax city').places[0]).toMatchObject({ fips: '51600', label: 'Fairfax city, VA', href: '/atlas/virginia/fairfax-city' });
expect(s('51600').places.map((p) => p.fips)).toEqual(['51600']);
expect(s('51').places.map((p) => p.fips)).toEqual(['51', '51013', '51059', '51600']);
expect(s('Jefferson, KY').places.map((p) => p.fips)).toEqual(['21111']);
expect(s('jefferson, virg').places).toEqual([]);
expect(s('district of columbia').places.map((p) => p.fips)).toEqual(['11', '11001']);
expect(s('va').places[0].fips).toBe('51');
expect(s('BMI').measures[0]).toMatchObject({ id: 'obesity', href: '/explore?metric=obesity' });
expect(s('blood sugar').measures[0].id).toBe('diabetes');
for (const q of ['', '   ', '(', '\\', 'Doña Ana', "O'Brien", 'St. Louis', 'x'.repeat(500)]) expect(() => s(q)).not.toThrow();
expect(s('(').places).toEqual([]);
// diacritics: an index with one extra place named "Doña Ana" is found by "dona ana"
```

- [ ] **Step 2: Run** `npm test` — Expected: FAIL. **Step 3: Implement `search.ts`.** **Step 4: Run** — Expected: PASS.

- [ ] **Step 5: Write the failing e2e test**

```ts
test('keyboard: open, search, go to a county', async ({ page }) => {
  await page.goto('/explore');
  await page.keyboard.press('ControlOrMeta+k');
  const box = page.getByRole('combobox', { name: 'Search places and indicators' });
  await expect(box).toBeFocused();
  await box.fill('fairfax');
  await expect(page.getByRole('option')).toHaveCount(2);
  await expect(page.getByRole('status', { name: 'Search results' })).toHaveText('2 places, 0 indicators');
  await page.keyboard.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', /.+/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/atlas/virginia/fairfax-city'); // 404 until Task 7; the URL is what is asserted
});
test('Escape closes and returns focus to the trigger', async ({ page }) => { /* open by click, Escape, trigger focused */ });
test('an indicator result goes to the Explorer', async ({ page }) => { /* "bmi" + ArrowDown + Enter -> /explore?metric=obesity */ });
test('index unavailable', async ({ page }) => {
  await page.route('**/data/search-index.json', (r) => r.abort());
  await page.goto('/explore');
  await page.getByRole('button', { name: 'Search places and indicators' }).click();
  await expect(page.getByText('Search is unavailable right now.')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Browse the Atlas' })).toHaveAttribute('href', '/atlas');
});
```

- [ ] **Step 6: Implement `Omnibox.astro`.** A native `<dialog>` opened with `showModal()` by `#omnibox-open`, by any `[data-omnibox-open]` element, and by `Ctrl/Cmd+K` (which also closes it). Inside: a labelled `<input role="combobox" aria-autocomplete="list" aria-controls aria-expanded aria-activedescendant>`, a `<div role="listbox">` with two `role="group"` sections labelled `Places` and `Indicators`, options as `<a role="option" id href>`, and `<p role="status" aria-label="Search results">`. The index is fetched once, on first open. Arrow keys wrap; Enter follows the active option; with none active Enter follows the first.
- [ ] **Step 7: Run** `npm run build:fixture && npm run test:e2e` — Expected: PASS. Add `/explore` with the dialog open to an a11y test in both color schemes.
- [ ] **Step 8: Commit** — `feat: add the place and indicator Omnibox`

---

### Task 5: Indicator display rules and citation text

**Files:**
- Create: `src/lib/indicators.ts`, `src/lib/citation.ts`
- Test: `tests/unit/indicators.test.ts`, `tests/unit/citation.test.ts`

**Interfaces:**
- Consumes: types and formatters from Task 2.
- Produces:

```ts
export type Tone = 'favorable' | 'unfavorable' | 'neutral';
export interface ModeView {
  empty: string | null;        // the sentence to show instead of figures, or null
  value: string | null;        // '9.8%'
  ci: string | null;           // '95% CI 8.3–11.3'
  rank: string | null;         // '2nd highest of 2'
  percentile: string | null;   // counties only: 'Higher than 0% of US counties'
  badge: { label: string; tone: Tone } | null;
}
export function modeView(row: IndicatorRow, adj: Adj, ctx: { level: 'state' | 'county'; polarity: Polarity; fips: string }): ModeView;
export function yearTag(row: IndicatorRow): { year: string; earlier: string | null } | null; // { year: '2022 survey', earlier: 'Earlier survey year (2022)' }
export function stripDomain(summary: Summary | null, markers: number[]): [number, number]; // [floor(min), ceil(max)] over summary.min/max and markers
export function stripX(value: number, domain: [number, number]): number; // 0–100, clamped, 1 decimal
export const ESTIMATE_LABEL = { county: 'Modeled Estimate · CDC PLACES', state: 'Survey Estimate · BRFSS', us: 'US · CDC PLACES' } as const;

export function citation(p: { kind: 'state' | 'county'; catalog: Catalog; rows: IndicatorRow[]; title: string; url: string }): string;
export const ACCESS_PLACEHOLDER = '[date copied]';
```

Rules:
- `empty`: `not_published` → `No state survey estimate published`; `missing` → `No estimate published`; `ok` with `value: null` → `No age-adjusted estimate published` / `No crude estimate published`. When `empty` is set, every other field is `null`.
- Rank: `${ordinal(rank)} highest of ${n_ranked}`; for `fips === '11001'`, `1 of 1 (District)`.
- Badge: `similar` → `Similar to US`, neutral. `above` → `Above US`; `below` → `Below US`. Tone is unfavorable when (above, adverse) or (below, protective), favorable otherwise.
- County citation: `Centers for Disease Control and Prevention. PLACES: Local Data for Better Health, County Data, <R> (BRFSS <years>). Retrieved from EpidemiAtlas, <title>, <url>, data build <build_id>, accessed [date copied].` where `<years>` is `yearList` of the `ok` rows' `data_year`, and `<R>` is `<primary label> release`, or `<primary label> and <backfill label> releases` when any row is backfilled.
- State citation: `Centers for Disease Control and Prevention. BRFSS Prevalence & Trends Data (BRFSS <years>). Retrieved from EpidemiAtlas, …` with the same tail.

- [ ] **Step 1: Write the failing tests** (rows come from the fixture through `loadStates()` / `loadCounties()`)

```ts
const fayette = loadCounties('21').counties['21067'].indicators[0];     // diabetes, backfilled
expect(modeView(fayette, 'aa', { level: 'county', polarity: 'adverse', fips: '21067' })).toEqual({
  empty: null, value: '9.8%', ci: '95% CI 8.3–11.3', rank: '2nd highest of 2',
  percentile: 'Higher than 0% of US counties', badge: { label: 'Below US', tone: 'favorable' },
});
expect(yearTag(fayette)).toEqual({ year: '2022 survey', earlier: 'Earlier survey year (2022)' });

const va = loadStates()[3].indicators[0];                                 // Virginia diabetes
const v = modeView(va, 'aa', { level: 'state', polarity: 'adverse', fips: '51' });
expect(v).toMatchObject({ value: '15.1%', rank: '1st highest of 4', percentile: null, badge: { label: 'Above US', tone: 'unfavorable' } });
expect(modeView(va, 'aa', { level: 'state', polarity: 'protective', fips: '51' }).badge!.tone).toBe('favorable');

const dc = loadCounties('11').counties['11001'].indicators[0];
expect(modeView(dc, 'aa', { level: 'county', polarity: 'adverse', fips: '11001' }))
  .toMatchObject({ rank: '1 of 1 (District)', badge: { label: 'Similar to US', tone: 'neutral' } });

const empty = { empty: expect.any(String), value: null, ci: null, rank: null, percentile: null, badge: null };
const sleep = loadStates()[3].indicators.find((r) => r.measure_id === 'short-sleep')!;
expect(modeView(sleep, 'aa', { level: 'state', polarity: 'adverse', fips: '51' })).toEqual({ ...empty, empty: 'No state survey estimate published' });
const stroke = loadCounties('09').counties['09170'].indicators.find((r) => r.measure_id === 'stroke')!;
expect(modeView(stroke, 'cr', { level: 'county', polarity: 'adverse', fips: '09170' })).toEqual({ ...empty, empty: 'No estimate published' });
expect(yearTag(stroke)).toBeNull();

// Review Focus 3: one mode withheld
const withheld = { ...va, aa: { value: null, lo: null, hi: null, rank: null, n_ranked: null, vs_us: null } };
expect(modeView(withheld, 'aa', { level: 'state', polarity: 'adverse', fips: '32' })).toEqual({ ...empty, empty: 'No age-adjusted estimate published' });
expect(modeView(withheld, 'cr', { level: 'state', polarity: 'adverse', fips: '32' }).value).toBe('16.1%');

expect(stripDomain({ min: 9.8, max: 19.3, median: 14.7, n_valid: 8 }, [14.0, 20.4])).toEqual([9, 21]);
expect(stripX(15, [9, 21])).toBe(50);
expect(stripX(30, [9, 21])).toBe(100);

// citation.test.ts
const ky = loadCounties('21').counties['21067'];
expect(citation({ kind: 'county', catalog, rows: ky.indicators, title: 'Fayette County, Kentucky', url: 'https://x.test/atlas/kentucky/fayette-county' }))
  .toBe(`Centers for Disease Control and Prevention. PLACES: Local Data for Better Health, County Data, fixture-a and fixture-b releases (BRFSS ${yearList(ky.indicators.map((r) => r.data_year!))}). Retrieved from EpidemiAtlas, Fayette County, Kentucky, https://x.test/atlas/kentucky/fayette-county, data build ${catalog.build_id}, accessed [date copied].`);
// Arlington (no backfill) contains "County Data, fixture-a release (BRFSS"
// state kind starts "Centers for Disease Control and Prevention. BRFSS Prevalence & Trends Data (BRFSS "
```

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement both modules.** **Step 4: Run** `npm test && npm run check` — PASS.
- [ ] **Step 5: Commit** — `feat: add indicator display rules and citation text`

---

### Task 6: State Factbook pages

**Files:**
- Create: `src/pages/atlas/[state]/index.astro`, `src/components/atlas/{AdjSwitch,IndicatorTables,BenchmarkStrip,LocatorState,NchsBar,FilterTable,Provenance}.astro`
- Modify: `src/styles/base.css` (adj switch rules, table, badge, strip styles)
- Test: `tests/e2e/state.spec.ts`

**Interfaces:**
- Consumes: Tasks 2, 3, 5.
- Produces, reused by Tasks 7 and 8:
  - `AdjSwitch.astro` — a `<fieldset>` with legend `Estimate type` and two radios `name="adj"`: `Age-adjusted` (value `aa`, checked) and `Crude` (`cr`). No script. `base.css`: `[data-adj='cr'] { display: none }`, and under `body:has(input[name='adj'][value='cr']:checked)` the two are swapped.
  - `IndicatorTables.astro` props `{ level: 'state' | 'county'; fips: string; stateAbbr: string; rows: IndicatorRow[]; stateRows?: IndicatorRow[] }` — one `<table>` per catalog domain, `<caption>` = domain name, in catalog order. Columns: `Measure` · `Estimate` · `Compared with US` · `Rank` · (county only) `National position` · `Survey year` · `Map`. Every figure cell renders both modes as `<span data-adj="aa">` and `<span data-adj="cr">` from `modeView`. The measure cell holds the name and `<details><summary>About this measure</summary>` with `description`, `methodology_note` and the polarity line `Higher values mean a greater health burden.` (adverse) or `Higher values mean more people received this care.` (protective). Map link text `Map →` with `aria-label="Map <measure name>"`: `exploreUrl({ metric, state })` on state pages, plus `fips` on county pages.
  - `BenchmarkStrip.astro` props `{ domain: [number, number]; focus: { label: string; value: number; lo: number; hi: number }; state?: { value: number }; us: { value: number } }` — an inline `<svg role="img">` whose `aria-label` lists every marker with its label and value; focus = circle with a CI bar, state = diamond, US = vertical tick; a visible text line under it repeats the labels (`ESTIMATE_LABEL`). Domain = `stripDomain(summary for this level and mode, [all marker values, lo, hi])`.
  - `FilterTable.astro` props `{ label: string }` — wraps a slotted `<table>` in a custom element `<ea-table>`; adds `<input type="search" aria-label="Filter <label>">` filtering rows on the first cell's text, a `<p role="status" aria-label="Table results">` line `Showing N of M`, and makes every `<th data-sort="text|num">` a button that sorts by each cell's `data-v` and sets `aria-sort`. Empty `data-v` sorts last in both directions.
  - `Provenance.astro` props `{ kind: 'state' | 'county'; rows: IndicatorRow[]; title: string; path: string }` — heading `Sources and citation`; release and vintage lines from `catalog.sources`; the US-row note `catalog.provenance.places_us_row_derivation`; when any row is backfilled the sentence `Figures marked "Earlier survey year" come from the previous survey cycle, because the primary year has no published estimate for this place.`; for counties the sentence `County figures are model-based estimates (multilevel regression and poststratification), not counts of diagnosed cases.`; the citation in `<p id="citation">` with the placeholder in `<span data-access-date>`; `<button>Copy Citation</button>`; `<p role="status" aria-label="Copy status">`. Script: on click, set the span to today's date (`YYYY-MM-DD`, local), `navigator.clipboard.writeText`, then status `Citation copied.`; on rejection or a missing clipboard API, select the paragraph's text and set status `Copy failed. The citation is selected: press Ctrl or Cmd + C.`

Page content, in order: breadcrumb (`Atlas / Virginia`); h1 = state name; facts list (`FIPS 51`, population, land area, county count); `NchsBar` (a stacked bar of `nchs_population` plus a text list of each class's share, classes with zero population omitted); `LocatorState` (`<svg viewBox={locator.viewBox} role="img" aria-label="Location of Virginia within the United States">`, backdrop path then focus path); link `Explore Virginia on Map →` to `exploreUrl({ state: 'VA' })`; `AdjSwitch`; `IndicatorTables`; h2 `Counties` with one callout per flagship measure (`Highest: <county> <value> · Lowest: <county> <value>`, age-adjusted, skipped when no county has a value) and a `FilterTable` (`label="counties"`, table `<caption>` `Counties`) of `counties[]` (County link, Population, Urban–rural class, the four flagship columns headed with `short_name` and a table note `Age-adjusted, modeled estimates · CDC PLACES`); `Provenance`. For `fips === '11'` add the note: `The District of Columbia also has a county-equivalent page. This page shows BRFSS survey estimates; that page shows CDC PLACES modeled estimates, so the figures can differ slightly.` with a link to it.

- [ ] **Step 1: Write the failing test**

```ts
test('Virginia: header, scorecard, counties', async ({ page }) => {
  expect((await page.goto('/atlas/virginia'))?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Virginia');
  await expect(page.getByRole('img', { name: 'Location of Virginia within the United States' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore Virginia on Map' })).toHaveAttribute('href', '/explore?state=VA');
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
});
test('trailing slash redirects', async ({ request }) => {
  const res = await request.get('/atlas/virginia/', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toMatch(/\/atlas\/virginia$/);
});
test('crude switch changes figures without a request', async ({ page }) => {
  await page.goto('/atlas/virginia');
  const requests: string[] = []; page.on('request', (r) => requests.push(r.url()));
  await page.getByRole('radio', { name: 'Crude' }).check();
  const row = page.getByRole('row', { name: /Diagnosed Diabetes/ });
  await expect(row).toContainText('16.1%');
  await expect(row.getByText('15.1%')).toBeHidden();
  expect(requests).toEqual([]);
});
test('not published row', async ({ page }) => {
  await page.goto('/atlas/virginia');
  const row = page.getByRole('row', { name: /Short Sleep/ });
  await expect(row.getByRole('cell').nth(1)).toHaveText('No state survey estimate published');
  await expect(row.getByRole('link', { name: /^Map/ })).toHaveAttribute('href', '/explore?metric=short-sleep&state=VA');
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
test('DC state page explains its two pages', async ({ page }) => { /* /atlas/district-of-columbia contains the note and links to /atlas/district-of-columbia/district-of-columbia */ });
// a11y, light and dark: /atlas/virginia and /atlas/kentucky
```

- [ ] **Step 2: Run** — Expected: FAIL (404).
- [ ] **Step 3: Implement the components and the page.** `getStaticPaths` returns one entry per `loadStates()` with `params: { state: slug }` and the state file as props.
- [ ] **Step 4: Run** `npm run check && npm run build:fixture && npm run test:e2e` — Expected: PASS. If the redirect test fails because `wrangler dev` answers differently from the documented table, stop and report; do not change the URL shape.
- [ ] **Step 5: Commit** — `feat: add the state Factbook pages`

---

### Task 7: County Factbook pages

**Files:**
- Create: `src/pages/atlas/[state]/[county].astro`, `src/components/atlas/LocatorCounty.astro`, `src/components/atlas/PlaceCards.astro`
- Test: `tests/e2e/county.spec.ts`

**Interfaces:**
- Consumes: everything Task 6 produced; `loadCounties`, `loadStates`.
- Produces: `LocatorCounty.astro` props `{ locator: CountiesFile['locator']; focus: County }`; `PlaceCards.astro` props `{ heading: string; places: (Neighbor | Peer)[]; note?: string }` rendering a list of links `countyUrl(state_slug, slug)` with text `<namelsad>, <state_abbr>`, population when present, and `Neighboring state` on cross-state neighbors.

Page content, in order: breadcrumb (`Atlas / Virginia / Fairfax city`); h1 = `<namelsad>, <state name>` (for `11001`: `District of Columbia (county equivalent)`); facts list (`FIPS 51600` badge, population, land area, NCHS class name); `LocatorCounty`; `AdjSwitch`; `IndicatorTables` with `level="county"` and `stateRows` = the state file's indicators, so each strip shows County (circle + CI) vs State (diamond, omitted with the line `No state survey estimate published` when the state row has no value in that mode) vs US; `PlaceCards` `Bordering counties`; `PlaceCards` `Comparable urban–rural peers` with note by `basis` — `state`: none; `division`: `From the same Census division, because fewer than three comparable counties exist in <state>.`; `nation`: `Large central metro counties nationwide.`; with no peers the section reads `No comparable counties.`; `Provenance` with `kind="county"`. For `11001` add: `The District of Columbia also has a state-level page. This page shows CDC PLACES modeled estimates; that page shows BRFSS survey estimates, so the figures can differ slightly.` with a link.

`LocatorCounty`: `<svg viewBox={locator.viewBox} role="group" aria-label="Map of <state> counties with <namelsad> highlighted">`. Draw every `locator.paths` entry; the focal one last with class `focus`; each in-state neighbor wrapped in `<a href>` containing `<title>`; each of the focal county's cross-state neighbors drawn from `locator.outside`, wrapped in `<a href>`, class `outside` (dashed outline), `<title>` = `<namelsad>, <state_abbr> (neighboring state)`. Other `outside` shapes are not drawn. Links show the focus ring.

- [ ] **Step 1: Write the failing test**

```ts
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
});
test('missing value is text, never a number', async ({ page }) => {
  await page.goto('/atlas/connecticut/south-central-connecticut-planning-region');
  const row = page.getByRole('row', { name: /Stroke/ });
  await expect(row.getByRole('cell').nth(1)).toHaveText('No estimate published');
  await expect(row.getByRole('img')).toHaveCount(0);
  await expect(page.getByText('No comparable counties.')).toBeVisible();
});
test('state marker is omitted when the state row is not published', async ({ page }) => {
  await page.goto('/atlas/virginia/arlington-county');
  const row = page.getByRole('row', { name: /Short Sleep/ });
  await expect(row).toContainText('No state survey estimate published');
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
test('DC county page', async ({ page }) => {
  await page.goto('/atlas/district-of-columbia/district-of-columbia');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('District of Columbia (county equivalent)');
  await expect(page.getByRole('row', { name: /Diagnosed Diabetes/ })).toContainText('1 of 1 (District)');
  await expect(page.getByText('Large central metro counties nationwide.')).toBeVisible();
  await expect(page.getByText('also has a state-level page')).toBeVisible();
});
test('same-named places have separate pages', async ({ request }) => {
  for (const p of ['/atlas/virginia/fairfax-county', '/atlas/virginia/fairfax-city']) expect((await request.get(p)).status()).toBe(200);
});
test('county citation names both releases when backfilled', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  await expect(page.locator('#citation')).toContainText('County Data, fixture-a and fixture-b releases (BRFSS');
});
test('no map library is requested', async ({ page }) => {
  const urls: string[] = []; page.on('request', (r) => urls.push(r.url()));
  await page.goto('/atlas/virginia/fairfax-city'); await page.waitForLoadState('networkidle');
  expect(urls.filter((u) => /maplibre|pmtiles|react/i.test(u))).toEqual([]);
});
// a11y, light and dark: fayette-county, south-central-connecticut-planning-region, DC county
```

- [ ] **Step 2: Run** — FAIL (404).
- [ ] **Step 3: Implement.** `getStaticPaths` loops `loadStates()` then `loadCounties(state.fips)`, passing the county, the counties file's `locator` and the state file as props.
- [ ] **Step 4: Run** `npm run check && npm run build:fixture && npm run test:e2e` — PASS (this also turns Task 4's county-navigation test from a 404 into a real page).
- [ ] **Step 5: Commit** — `feat: add the county Factbook pages`

- [ ] **Step 6: Design finish (the controller runs this, not the task's implementer)** — With the fixture site served, follow section 7 of `~/.claude/skills/impeccable/reference/new-work.md` for `/atlas/kentucky/fayette-county`: capture desktop and mobile, run the detector, spawn `impeccable-finish-reviewer` with the surface brief and the chosen sketch as the critique reference, and apply its fix batch. Then spawn `impeccable-documenter` to write `DESIGN.md` and `.impeccable/design.json`. Done when the reviewer's disposition is `ship` (or the Partner accepts what it leaves open), both files exist, and `npm run test:e2e` still passes. Commit — `docs: record the design system from the built Factbook pages`

---

### Task 8: Atlas directory

**Files:**
- Create: `src/pages/atlas/index.astro`
- Test: `tests/e2e/atlas.spec.ts`

**Interfaces:**
- Consumes: `loadStates`, `loadCatalog`, `REGIONS`, formatters, `stateUrl`.

Content: h1 `Jurisdiction Atlas`; one sentence of orientation and a `data-omnibox-open` button `Search any county or state`; one plain `<table>` per Census region in `REGIONS` order (at most 17 rows each, so no filter or sort; the search button covers finding a place) (regions with no states skipped), `<caption>` = region name, states alphabetical. Columns: State (link), Population, Counties, then the four flagship measures headed with `short_name`, each cell the state's age-adjusted value or `—` with visually hidden text `not published`. Table note: `Age-adjusted survey estimates · BRFSS`.

- [ ] **Step 1: Write the failing test**

```ts
test('directory lists every state by region', async ({ page }) => {
  expect((await page.goto('/atlas'))?.status()).toBe(200);
  await expect(page.getByRole('table', { name: 'Northeast' }).getByRole('link')).toHaveText(['Connecticut']);
  await expect(page.getByRole('table', { name: 'South' }).getByRole('link')).toHaveText(['District of Columbia', 'Kentucky', 'Virginia']);
  await expect(page.getByRole('table', { name: 'Midwest' })).toHaveCount(0);
  const va = page.getByRole('row', { name: /Virginia/ });
  for (const t of ['8,715,698', '15.1%']) await expect(va).toContainText(t);
  await va.getByRole('link').click();
  await expect(page).toHaveURL('/atlas/virginia');
});
// a11y light and dark: /atlas
```

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** build + e2e — PASS.
- [ ] **Step 5: Commit** — `feat: add the Atlas directory`

---

### Task 9: The Hub

**Files:**
- Create: `src/components/hub/{Pulse,DomainCards,StateMatrix,Methodology}.astro`
- Modify: `src/pages/index.astro`
- Test: `tests/e2e/hub.spec.ts`

**Interfaces:**
- Consumes: `loadCatalog`, `loadStates`, `loadMetricHeaders`, `color-scales.ts`, `exploreUrl`, `stateUrl`; `npm i topojson-client` and `npm i -D @types/topojson-client`.

Content, in order:
1. **Hero**: h1 `Public health data for every US county`; one sentence naming the counts from `catalog.counts` (`<measures> indicators · <states − 1> states and DC · <counties> counties`); a large `data-omnibox-open` button `Search a county, state or health topic`.
2. **Pulse** (`<ea-pulse data-build-id>`): h2 `National pulse`. Pre-rendered: one button per flagship measure (`aria-pressed`), and for the active one a text block — US value with `US · CDC PLACES`, `County range <min>–<max>, median <median> (age-adjusted, <n_valid> counties)` from `loadMetricHeaders()`, the 5-class legend from that measure's `breaks.county.aa.q5` using `rampFor(polarity)` plus a `No estimate` hatch swatch, and a link `Open <short_name> in the Data Explorer →` (`exploreUrl({ metric })`). All four blocks are pre-rendered; the script shows one. A `<canvas role="img">` with `aria-label="County map of <name>, age-adjusted"`.
   Script, started when the element first scrolls into view: fetch `/data/geo/us-albers.topo.json` once and `/data/metrics/<id>.json` per measure (cached). **Refuse to draw** unless `metrics.build_id === data-build-id` and `metrics.jurisdiction_count === states.length + counties.length` from the topology; on refusal or a failed fetch, hide the canvas and show `<p role="status">The map could not be loaded. The figures below are unaffected.</p>`. Row index of a county = number of state geometries + its position among county ids sorted ascending. Fit the topology `bbox` to the canvas (device-pixel-ratio aware), fill each county with `rampFor(polarity)[classIndex(aa_val, q5)]` when `status === 0` and `aa_val !== null`, else `missingPattern`, then stroke the `state_borders` mesh. Coordinates are already projected: draw rings directly, no `d3-geo`.
3. **Domains**: h2 `Explore by health domain`; five cards with the domain name, `<n> indicators`, and the US age-adjusted value of the domain's flagship measures (or its first measure when it has none), each labelled with `short_name`; the card links to `exploreUrl({ metric: <first shown measure> })`.
4. **States**: h2 `Browse the Jurisdiction Atlas`; states grouped by region, each a link whose text is the postal abbreviation with `aria-label` = full name; plus a link to `/atlas`.
5. **Methodology**: h2 `How to read these figures`; three short paragraphs — sources (CDC PLACES modeled county estimates, BRFSS state survey estimates, Census population), age-adjusted vs crude (age-adjusted for comparing places, crude for sizing local need), and the FIPS spine (51 state-level units, county equivalents, DC on both levels). Plain language; no marketing copy.

- [ ] **Step 1: Write the failing test**

```ts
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
  // the canvas is not blank
  expect(await pulse.locator('canvas').evaluate((c: HTMLCanvasElement) =>
    c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v) => v !== 0))).toBe(true);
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
test('no WebGL map library on the hub', async ({ page }) => { /* as in Task 7, on "/" */ });
// a11y light and dark: /
```

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npm run check && npm run build:fixture && npm run test:e2e` — PASS.
- [ ] **Step 5: Commit** — `feat: add the Hub`

---

### Task 10: Sitemap, robots and build acceptance checks

**Files:**
- Create: `src/pages/robots.txt.ts`, `tests/dist/acceptance.test.ts`
- Modify: `astro.config.mjs` (add `@astrojs/sitemap` to `integrations`), `package.json`
- Test: `tests/dist/acceptance.test.ts`

**Interfaces:**
- Consumes: `dist/` from any build, and `<DATA_ROOT>/public/data/catalog.json` for expected counts, so the same tests run on fixture and real builds.

- [ ] **Step 1: Write the failing tests**

```ts
const { states, counties } = catalog.counts;
test('one HTML page per jurisdiction plus four', () => {
  expect(htmlFiles).toHaveLength(states + counties + 4); // /, /atlas, /explore, 404
});
test('deployed file count is under 4,000', () => expect(allFiles.length).toBeLessThan(4000));
test('no map or UI framework in the build', () => {
  for (const f of jsFiles) expect(read(f)).not.toMatch(/maplibre|pmtiles|react-dom/i);
});
test('script on every Factbook page is under 25 KB gzipped', () => {
  // per page under dist/atlas/: gzip size of each distinct <script src> file plus inline <script> text, summed
  expect(Math.max(...factbookScriptBytes)).toBeLessThan(25 * 1024);
});
test('every internal link resolves', () => {
  // every href beginning with "/" in every HTML file, query and hash removed:
  // "/x" resolves to dist/x/index.html or dist/x
  expect(broken).toEqual([]);
});
test('every /atlas URL in the sitemap resolves', () => {
  // <loc> values from dist/sitemap-*.xml, origin removed
  expect(atlasLocs).toHaveLength(1 + states + counties);
  expect(atlasLocs.filter((p) => !resolves(p))).toEqual([]);
});
test('robots.txt points at the sitemap', () => expect(read('robots.txt')).toMatch(/^Sitemap: .+\/sitemap-index\.xml$/m));
```

- [ ] **Step 2: Run** `npm run build:fixture && npm run test:dist` — Expected: FAIL on the sitemap and robots tests.
- [ ] **Step 3: Implement.** `npm i @astrojs/sitemap`; `robots.txt.ts` returns `User-agent: *`, `Allow: /` and `Sitemap: ${import.meta.env.SITE}/sitemap-index.xml`. Remove `--passWithNoTests` from the `test` and `test:dist` scripts.
- [ ] **Step 4: Run** — PASS. Fix any broken link or budget overrun in the component that causes it, not in the test.
- [ ] **Step 5: Commit** — `test: add build acceptance checks, sitemap and robots.txt`

---

### Task 11: Real build, deploy workflow, documentation

**Files:**
- Create: `.github/workflows/deploy.yml`
- Modify: `README.md`

- [ ] **Step 1: Run the real build locally.** `uv sync && uv run pipeline fetch && uv run pipeline build`, then `npm run build && DATA_ROOT=. npm run test:dist`. Expected: 3,199 HTML pages, all acceptance tests pass. Record the build time and `dist/` file count in the commit message. If the build takes more than 5 minutes or a test fails only on real data, stop and report.
- [ ] **Step 2: Spot-check real pages** with `npx wrangler dev`: `/`, `/atlas`, `/atlas/texas` (254 counties), `/atlas/alaska/aleutians-west-census-area` (antimeridian locator), `/atlas/virginia/fairfax-city`, `/atlas/kentucky/fayette-county` (earlier survey year), `/atlas/texas/loving-county` (every row `No estimate published`), `/atlas/nevada` (one mode withheld on Stroke), both DC pages. Confirm no "Synthetic test data" banner.
- [ ] **Step 3: Manual accessibility pass** on those pages: keyboard only (skip link, Omnibox, estimate switch, table sort, locator links, Copy Citation), 200% zoom, and one screen reader (VoiceOver) reading a scorecard row and a benchmark strip. Fix what fails; list anything left open in the README.
- [ ] **Step 4: Write `deploy.yml`.** Trigger: `workflow_dispatch` only. `permissions: contents: read`. Steps: checkout; setup-uv and `uv sync --locked` as in `pipeline.yml`; restore `data/raw` from cache keyed on `hashFiles('pipeline/config/sources.yaml')`; `uv run pipeline fetch`; `uv run pipeline build`; setup Node 24; `npm ci`; a guard step `node -e "if (require('./public/data/catalog.json').synthetic) { console.error('Refusing to deploy synthetic data'); process.exit(1) }"`; `npm run build` with `SITE_URL: ${{ vars.SITE_URL }}` (fail the job with a clear message if the variable is empty); `npm run test:dist`; `npx wrangler deploy` with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from secrets. Do not run this workflow.
- [ ] **Step 5: Update `README.md`.** Replace "the website is not built yet"; add a `Website` section: prerequisites (Node ≥ 22.12), `npm ci`, `npm run dev` (real data) and `DATA_ROOT=fixtures/mini npm run dev` (fixture), the test commands and what each covers, the three deploy settings the Partner must create (`SITE_URL` variable, two Cloudflare secrets), and a link to this plan.
- [ ] **Step 6: Commit** — `ci: add the manual deploy workflow and document the site`

---

## Done When

Every Subsystem 2 bullet of spec Section 5.9 holds: the fixture build and the full build both succeed (Tasks 1–10 in CI; Task 11 Step 1); the deployed file count is under 4,000, no Read page requests `maplibre-gl`, and Factbook script is under 25 KB gzipped (Task 10 on both builds; Tasks 7 and 9 in the browser); the axe checks pass on every surface in light and dark and the manual pass is done (Tasks 3–9; Task 11 Step 3); every `/atlas` link in the sitemap resolves (Task 10).

## Not in this leg

The Data Explorer and everything it needs (React, canvas choropleth, MapLibre, tiles, R2, the Worker tile handler, `wrangler types`); a second action on Omnibox place results ("open in Explorer"); hover read-outs on the Hub map; print styles and exports (v1.1).
