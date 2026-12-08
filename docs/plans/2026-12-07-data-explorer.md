# Data Explorer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/explore` placeholder with the first Data Explorer: one measure on an SVG county or state map, a state scope, an urban–rural filter and a range filter, a table of the same figures, a panel for a selected place, and one canonical address for every view.

**Architecture:** A static Astro page holds pre-rendered native controls and one custom element, `ea-explorer`. The address is the only state: every control change builds a new address, the address is canonicalized, and the page redraws from it. Three pure TypeScript modules do the thinking (the address grammar, what is shown, how it reads) and are tested without a browser. The element fetches the pipeline's existing public files and applies a view to an inline SVG, a table and a panel.

**Tech Stack:** Astro 7, TypeScript 6, `topojson-client` (already installed), Vitest 5, Playwright with `@axe-core/playwright`, Wrangler 4, GitHub Actions. No new dependency.

**Spec:** `docs/specs/2026-12-07-data-explorer-design.md`. Read it before any task. The data contract is Section 5.4 B of `docs/specs/2026-12-03-epidemiatlas-v1-design.md` plus `schemas/*.schema.json`.

## Global Constraints

- No new dependency. No UI framework. The build must not contain `maplibre`, `pmtiles` or `react-dom`.
- The pipeline is not modified: nothing under `pipeline/`, `schemas/`, `fixtures/` or `tests/*.py` changes. If the page needs data the files lack, stop and report to the partner.
- The address is the only state. No view state lives outside it except the table's sort order, the "Show all" choice and the pointer readout.
- Every change a reader makes goes through one path: build an `ExploreState`, serialize it with `exploreHref`, parse it back with `parseExplore`, draw from the result. Nothing draws from a state that was not parsed.
- Query strings are written by hand, never with `URLSearchParams.toString()`, which would encode the comma in `nchs=1,2`.
- Wording, rounding and labels come from `src/lib/format.ts` and `src/lib/indicators.ts`. Exact labels: `Modeled Estimate · CDC PLACES`, `Survey Estimate · BRFSS`, `US · CDC PLACES`, `Earlier survey year (YYYY)`, `Above US` / `Below US` / `Similar to US`, `No estimate published`, `Age-adjusted`, `Crude`, `Estimate type`. A rank reads `Xth highest of N`. The word "significant" appears nowhere.
- A place with no value in the active estimate type never shows a number, a zero, a ramp colour or a rank.
- Every task that writes markup or CSS reads `DESIGN.md` and `PRODUCT.md` first: one typeface, square corners, petrol as the only interface colour, the fixed map ramps, flat, rules not boxes. Numbers carry the `.num` class.
- WCAG 2.1 AA in light and dark. Every control is keyboard operable with the existing focus ring. Motion only inside `@media (prefers-reduced-motion: no-preference)`.
- Script on `/explore` totals under 25 KB gzipped.
- Tests never hard-code the fixture's `build_id`; they read it from `fixtures/mini/public/data/catalog.json`.
- The Hub's map (`src/components/hub/Pulse.astro`, `src/lib/pulse.ts`) is not changed, apart from imports if a shared helper moves.
- Commit after every task with a conventional-commit message and no attribution lines. Do not push, open a pull request or deploy; those are the partner's to ask for.

## Review Focus

Each line names an input the tasks' own happy paths would miss. Each has a test in the task named.

1. **A scoped state with fewer than five valued counties** (the District of Columbia has one, Delaware three): the map uses the national classes and the legend says so. Task 3.
2. **An `ok` row whose value is null in one estimate type** (one such row exists in the real data): it is hatched and unranked in that type only, and no range includes it. Task 3 and Task 4.
3. **An address typed or pasted by hand**: `nchs=1%2C2`, `state=va`, `Metric=diabetes`, an empty value, a repeated key. It is rewritten, never an error page. Task 1.
4. **A slow measure file that arrives after a newer choice**: the older file must not draw under the newer caption. Task 5.
5. **A selected county when the reader picks a different state**: the selection is dropped by the grammar, not left pointing at a county outside the frame. Task 7.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/explore/url.ts` (new) | The address grammar: parse, canonicalize, serialize. No DOM, no Node. |
| `src/lib/explore/view.ts` (new) | What is shown: places, scope, filters, breaks, each place's fill. |
| `src/lib/explore/text.ts` (new) | How it reads: table rows, panel figures, status line, caption, legend, title. |
| `src/lib/types.ts` | Gains `JurisdictionsFile`, `JurisdictionRow`, `MetricFile`. |
| `src/lib/links.ts` | `exploreUrl` rebuilt on `exploreHref`. |
| `src/components/explorer/Explorer.astro` (new) | Pre-rendered controls and containers, and the `ea-explorer` element. |
| `src/pages/explore.astro` | The page. |
| `tests/explore-url/cases.json`, `tests/explore-url/README.md` (new) | The conformance cases and what they are evaluated against. |
| `tests/unit/explore-url.test.ts`, `explore-view.test.ts`, `explore-text.test.ts` (new) | Unit tests. |
| `tests/e2e/explore.spec.ts` (new) | Browser tests on the fixture. |
| `tests/perf/explorer.spec.ts`, `playwright.perf.config.ts` (new) | The speed measurement on a real build. |
| `tests/dist/acceptance.test.ts` | Gains the canonical-link and script-size checks. |
| `.github/workflows/deploy.yml` | Gains the speed step. |
| `DESIGN.md`, `BRIEF.md`, `README.md` | Updated in Task 8. |

Fixture facts the tests rely on (`fixtures/mini`): states CT `09`, DC `11`, KY `21`, VA `51`; counties `09110` (class 2), `09170` (3), `11001` (1), `21067` (3), `21111` (1), `51013` (1), `51059` (2), `51600` (2). The default measure is `diabetes`. `short-sleep`, `bp-medication` and `any-disability` have no state estimates. `stroke` is missing for `09170`. Diabetes, age-adjusted, by county: `51600` 19.3, `09110` 18.9, `51013` 18.8, `09170` 15.2, `21111` 14.2, `11001` 14.0, `51059` 13.7, `21067` 9.8; national percentiles 87, 75, 62, 50, 37, 25, 12, 0; breaks `[13.82, 14.16, 15.92, 18.86]`. Both Kentucky counties and the Kentucky state row are on an earlier survey year (2022).

---

### Task 1: The address grammar

**Files:**
- Create: `src/lib/explore/url.ts`, `tests/explore-url/cases.json`, `tests/explore-url/README.md`, `tests/unit/explore-url.test.ts`
- Modify: `src/lib/types.ts`

**Interfaces:**
- Produces, in `types.ts`:

```ts
/** Positional: [fips, level, name, namelsad, state_abbr, slug, state_slug, pop, nchs, census_region, bbox, albers]. */
export type JurisdictionRow = [string, 'state' | 'county', string, string, string, string, string, number, number | null, Region, number[], [number, number, number, number]];
export interface JurisdictionsFile { build_id: string; jurisdiction_count: number; columns: string[]; rows: JurisdictionRow[] }
```

- Produces, in `url.ts`:

```ts
export type AdjParam = 'age' | 'crude';
export type Level = 'county' | 'state';
export interface Range { kind: 'q' | 'v'; lo: number; hi: number }
export interface ExploreState { metric: string; adj: AdjParam; level: Level; state: string | null; nchs: number[]; range: Range | null; fips: string | null }
export interface UrlContext { defaultMetric: string; statePublished: Map<string, boolean>; stateOf: Map<string, string> }

/** The first measure flagged default_flagship, else the first measure. */
export function defaultMetric(measures: Pick<Measure, 'id' | 'default_flagship'>[]): string;
/** stateOf maps every state and county FIPS to its 2-letter state code. */
export function urlContext(measures: Pick<Measure, 'id' | 'default_flagship' | 'state_published'>[], jurisdictions: JurisdictionsFile): UrlContext;
/** Accepts "/explore?a=b", "?a=b" or "a=b". Never throws. Applies design sections 4.2 and 4.3. */
export function parseExplore(href: string, ctx: UrlContext): ExploreState;
/** The canonical address. Order: metric, adj, level, state, nchs, range, fips. Defaults are omitted, metric never is. */
export function exploreHref(s: ExploreState): string;
```

`nchs: []` means no filter. `exploreHref` trusts its input and does no validation; `parseExplore` is the only validator.

- [ ] **Step 1: Write `tests/explore-url/cases.json`** with exactly these cases (each `{ "name", "in", "out" }`; `out` values below omit the `/explore` prefix only where the row says "same"):

| name | in | out |
| --- | --- | --- |
| bare | `/explore` | `/explore?metric=diabetes` |
| canonical is unchanged | `/explore?metric=obesity&adj=crude&state=VA&nchs=1,2&range=q50_100&fips=51013` | same |
| query only | `?metric=obesity` | `/explore?metric=obesity` |
| unknown measure | `/explore?metric=nope` | `/explore?metric=diabetes` |
| unknown keys dropped | `/explore?metric=obesity&view=context&region=south&scale=div&utm_source=x` | `/explore?metric=obesity` |
| key case matters | `/explore?Metric=obesity` | `/explore?metric=diabetes` |
| canonical order | `/explore?fips=51600&state=VA&metric=diabetes` | `/explore?metric=diabetes&state=VA&fips=51600` |
| defaults not written | `/explore?metric=diabetes&adj=age&level=county` | `/explore?metric=diabetes` |
| first of a repeated key | `/explore?metric=obesity&metric=diabetes` | `/explore?metric=obesity` |
| bad adj | `/explore?metric=diabetes&adj=raw` | `/explore?metric=diabetes` |
| empty value | `/explore?metric=diabetes&state=&nchs=` | `/explore?metric=diabetes` |
| state lower case | `/explore?metric=diabetes&state=va` | `/explore?metric=diabetes&state=VA` |
| state not in the data | `/explore?metric=diabetes&state=ZZ` | `/explore?metric=diabetes` |
| state level | `/explore?metric=diabetes&level=state` | same |
| scope wins over level | `/explore?metric=diabetes&level=state&state=KY` | `/explore?metric=diabetes&state=KY` |
| no state estimates | `/explore?metric=short-sleep&level=state` | `/explore?metric=short-sleep` |
| state level drops nchs and q | `/explore?metric=diabetes&level=state&nchs=1&range=q90_100` | `/explore?metric=diabetes&level=state` |
| state level keeps v | `/explore?metric=diabetes&level=state&range=v10_12.5` | same |
| nchs sorted, no repeats | `/explore?metric=diabetes&nchs=6,2,2,1` | `/explore?metric=diabetes&nchs=1,2,6` |
| nchs encoded comma | `/explore?metric=diabetes&nchs=1%2C2` | `/explore?metric=diabetes&nchs=1,2` |
| nchs with a bad member | `/explore?metric=diabetes&nchs=1,7` | `/explore?metric=diabetes` |
| nchs all six | `/explore?metric=diabetes&nchs=1,2,3,4,5,6` | `/explore?metric=diabetes` |
| q range | `/explore?metric=diabetes&range=q90_100` | same |
| q leading zero | `/explore?metric=diabetes&range=q05_20` | `/explore?metric=diabetes&range=q5_20` |
| q whole span | `/explore?metric=diabetes&range=q0_100` | `/explore?metric=diabetes` |
| q empty span | `/explore?metric=diabetes&range=q50_50` | `/explore?metric=diabetes` |
| q over 100 | `/explore?metric=diabetes&range=q90_101` | `/explore?metric=diabetes` |
| q not whole | `/explore?metric=diabetes&range=q9.5_20` | `/explore?metric=diabetes` |
| v trailing zeros | `/explore?metric=diabetes&range=v12.50_20.0` | `/explore?metric=diabetes&range=v12.5_20` |
| v rounds to one place | `/explore?metric=diabetes&range=v12.56_20` | `/explore?metric=diabetes&range=v12.6_20` |
| v equal after rounding | `/explore?metric=diabetes&range=v12.44_12.41` | `/explore?metric=diabetes` |
| v reversed | `/explore?metric=diabetes&range=v20_12` | `/explore?metric=diabetes` |
| v negative | `/explore?metric=diabetes&range=v-1_5` | `/explore?metric=diabetes` |
| v whole span is kept | `/explore?metric=diabetes&range=v0_100` | same |
| county fips | `/explore?metric=diabetes&fips=51013` | same |
| unknown fips | `/explore?metric=diabetes&fips=99999` | `/explore?metric=diabetes` |
| state fips at county level | `/explore?metric=diabetes&fips=51` | `/explore?metric=diabetes` |
| state fips at state level | `/explore?metric=diabetes&level=state&fips=51` | same |
| county fips at state level | `/explore?metric=diabetes&level=state&fips=51013` | `/explore?metric=diabetes&level=state` |
| fips outside the scope | `/explore?metric=diabetes&state=VA&fips=21067` | `/explore?metric=diabetes&state=VA` |
| scope wins, then state fips fails | `/explore?metric=diabetes&level=state&state=KY&fips=21` | `/explore?metric=diabetes&state=KY` |
| fips survives a filter | `/explore?metric=diabetes&nchs=3&fips=51013` | same |

`v0_100` is kept because it hides places with no value, which "no filter" does not.

- [ ] **Step 2: Write `tests/explore-url/README.md`**: three short paragraphs. What the file is (the design's Section 4.4), that the cases are evaluated against `fixtures/mini`, and that any implementation in any language must return `out` for every `in`.

- [ ] **Step 3: Write the failing test** `tests/unit/explore-url.test.ts`. It builds the context from `fixtures/mini/public/data/catalog.json` and `geo/jurisdictions.json`, then:

```ts
test.each(cases)('$name', ({ in: input, out }) => {
  expect(exploreHref(parseExplore(input, ctx))).toBe(out);
});
test.each(cases)('canonical is a fixed point: $name', ({ out }) => {
  expect(exploreHref(parseExplore(out, ctx))).toBe(out);
});
test('parse gives typed values', () => {
  expect(parseExplore('/explore?metric=obesity&adj=crude&state=va&nchs=2,1&range=v12.50_20&fips=51013', ctx)).toEqual({
    metric: 'obesity', adj: 'crude', level: 'county', state: 'VA', nchs: [1, 2], range: { kind: 'v', lo: 12.5, hi: 20 }, fips: '51013',
  });
});
test('garbage never throws', () => {
  for (const s of ['', '?', '%', '?%E0%A4%A', '/explore?=&&&', '?range=q_&nchs=,,']) expect(exploreHref(parseExplore(s, ctx))).toBe('/explore?metric=diabetes');
});
```

- [ ] **Step 4: Run it and see it fail.** `npm test -- explore-url`. Expected: fails because `src/lib/explore/url.ts` does not exist.
- [ ] **Step 5: Add the two types to `types.ts` and implement `url.ts`.** Split the query on `&` and `=` by hand and decode each value with `decodeURIComponent` inside a `try`; a value that fails to decode is dropped. Apply the rules in the design's order.
- [ ] **Step 6: Run `npm test` and `npm run check`.** Expected: all pass.
- [ ] **Step 7: Commit.** `feat: add the Explorer address grammar and its conformance cases`

---

### Task 2: Canonical links across the site

**Files:**
- Modify: `src/lib/links.ts`, `src/pages/atlas/[state]/index.astro`, `tests/unit/links.test.ts`, `tests/e2e/state.spec.ts`, `tests/dist/acceptance.test.ts`

**Interfaces:**
- Consumes: `exploreHref`, `defaultMetric`, `urlContext`, `parseExplore` from Task 1.
- Produces: `exploreUrl(p: { metric: string; state?: string; fips?: string }): string` in `links.ts`. `metric` is now required. It returns `exploreHref` of a county-level, age-adjusted state with those three fields.

- [ ] **Step 1: Change the failing tests first.**
  - `tests/unit/links.test.ts`: remove the `exploreUrl({})` line; keep the `fips`/`state`/`metric` assertion; add `expect(exploreUrl({ metric: 'diabetes', state: 'VA' })).toBe('/explore?metric=diabetes&state=VA')`.
  - `tests/e2e/state.spec.ts` line 8: the "Explore Virginia on Map" link's `href` becomes `/explore?metric=diabetes&state=VA`.
  - `tests/dist/acceptance.test.ts`: add

```ts
test('every link to the Explorer is canonical', () => {
  const ctx = urlContext(catalogFile.measures, jurisdictionsFile); // both read from DATA_ROOT/public/data
  const hrefs = htmlFiles.flatMap((f) => [...read(f).matchAll(/\bhref=["']?(\/explore[^"'\s>]*)/g)].map((m) => m[1].replaceAll('&amp;', '&')));
  expect(hrefs.length).toBeGreaterThan(0);
  expect([...new Set(hrefs.filter((h) => h !== '/explore' && exploreHref(parseExplore(h, ctx)) !== h))]).toEqual([]);
});
```

  The bare `/explore` is allowed only as the running head's section link.

- [ ] **Step 2: Run `npm test` and `npm run check`.** Expected: `links.test.ts` passes or fails on the new assertion, and `npm run check` reports the state page calling `exploreUrl` without a measure.
- [ ] **Step 3: Rebuild `exploreUrl` on `exploreHref`,** and pass `defaultMetric(loadCatalog().measures)` from the state page's "Explore … on Map" link.
- [ ] **Step 4: Run** `npm test && npm run check && npm run build:fixture && npm run test:dist && npm run test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat: make every link to the Explorer canonical`

---

### Task 3: What is shown

**Files:**
- Create: `src/lib/explore/view.ts`, `tests/unit/explore-view.test.ts`
- Modify: `src/lib/types.ts`

**Interfaces:**
- Consumes: `ExploreState`, `AdjParam`, `Level` from Task 1; `classIndex` from `src/lib/color-scales.ts`.
- Produces, in `types.ts`:

```ts
/** A runtime metrics row: [aa_val, aa_lo, aa_hi, cr_val, cr_lo, cr_hi, aa_pct, cr_pct, aa_rank, cr_rank, yr_offset, status]. */
export type MetricRow = (number | null)[];
export interface MetricFile extends Omit<MetricHeader, 'earlier'> { build_id: string; jurisdiction_count: number; measure_id: string; data_year: number; columns: string[]; rows: MetricRow[] }
```

- Produces, in `view.ts`:

```ts
export interface Place { index: number; fips: string; level: Level; name: string; namelsad: string; stateAbbr: string; slug: string; stateSlug: string; pop: number; nchs: number | null; albers: [number, number, number, number] }
export interface ExploreData { measure: Measure; places: Place[]; metric: MetricFile }
export type Fill = number | 'none' | 'out'; // class 0 to 4, hatch, outline only
export interface MapView { source: 'us-counties' | 'us-states' | 'state'; breaks: number[] | null; span: [number, number] | null; fills: Map<string, Fill> }

export const adjKey = (a: AdjParam): Adj => (a === 'age' ? 'aa' : 'cr');
/** One Place per jurisdictions row, in file order; index is the row's position, which is also its metrics row. */
export function places(file: JurisdictionsFile): Place[];
/** The value in the active estimate type, or null unless status is 0 and the value is a number. */
export function valueOf(row: MetricRow, adj: AdjParam): number | null;
/** The four cut points of five equal-count groups: linear interpolation, rounded to two decimals. */
export function quintiles(values: number[]): number[];
/** At the shown level and, with a state scope, in that state. */
export function inScope(p: Place, s: ExploreState): boolean;
/** Passes the urban–rural and range filters. A place with no value fails every range. */
export function passes(p: Place, row: MetricRow, s: ExploreState): boolean;
/** fills has one entry per place at the shown level. span is the lowest and highest value behind the breaks. */
export function mapView(s: ExploreState, d: ExploreData): MapView;
```

Fill of a place at the shown level: `'out'` if not in scope or not passing; else `'none'` if `valueOf` is null; else `classIndex(value, breaks)`. With a state scope, `breaks` are `quintiles` of that state's valued counties when there are five or more, and `source` is `'state'`; otherwise the national county breaks and `'us-counties'`. If the breaks are null (no valued place at this level), every in-scope place is `'none'`.

- [ ] **Step 1: Write the failing test** `tests/unit/explore-view.test.ts`. Load the fixture's `jurisdictions.json`, `catalog.json` and the `diabetes` and `stroke` metrics files; `st(href)` is `parseExplore(href, ctx)`.

```ts
test('places follow file order', () => {
  const ps = places(jurisdictions);
  expect(ps.map((p) => p.fips).slice(0, 5)).toEqual(['09', '11', '21', '51', '09110']);
  expect(ps[4]).toMatchObject({ index: 4, level: 'county', stateAbbr: 'CT', nchs: 2, stateSlug: 'connecticut' });
});
test('quintiles match the pipeline', () => {
  expect(quintiles([9.8, 13.7, 14.0, 14.2, 15.2, 18.8, 18.9, 19.3])).toEqual(diabetes.breaks.county.aa.q5); // [13.82, 14.16, 15.92, 18.86]
  expect(quintiles([18.9, 9.8, 14.0, 13.7, 19.3, 14.2, 18.8, 15.2])).toEqual([13.82, 14.16, 15.92, 18.86]); // order does not matter
  expect(quintiles([10, 10, 10, 10, 10])).toEqual([10, 10, 10, 10]);
});
test('national county map', () => {
  const v = mapView(st('/explore?metric=diabetes'), data);
  expect(v.source).toBe('us-counties');
  expect(v.breaks).toEqual([13.82, 14.16, 15.92, 18.86]);
  expect(v.span).toEqual([9.8, 19.3]);
  expect(Object.fromEntries(v.fills)).toEqual({ '09110': 4, '09170': 2, '11001': 1, '21067': 0, '21111': 2, '51013': 3, '51059': 0, '51600': 4 });
});
test('state level fills states only', () => {
  const v = mapView(st('/explore?metric=diabetes&level=state'), data);
  expect(v.source).toBe('us-states');
  expect([...v.fills.keys()]).toEqual(['09', '11', '21', '51']);
});
test('a scope with fewer than five valued counties keeps the national classes', () => {
  const v = mapView(st('/explore?metric=diabetes&state=VA'), data);
  expect(v.source).toBe('us-counties');
  expect(Object.fromEntries(v.fills)).toMatchObject({ '51013': 3, '51059': 0, '51600': 4, '21067': 'out', '11001': 'out' });
});
test('a scope with five valued counties uses its own quintiles', () => {
  // Synthetic: move all eight fixture counties into one state.
  const one = { ...data, places: data.places.map((p) => (p.level === 'county' ? { ...p, stateAbbr: 'VA' } : p)) };
  const v = mapView(st('/explore?metric=diabetes&state=VA'), one);
  expect(v.source).toBe('state');
  expect(v.breaks).toEqual([13.82, 14.16, 15.92, 18.86]);
});
test('filters', () => {
  const fills = (href: string) => [...mapView(st(href), data).fills].filter(([, f]) => f !== 'out').map(([k]) => k); // Map order, which is file order
  expect(fills('/explore?metric=diabetes&nchs=1')).toEqual(['11001', '21111', '51013']);
  expect(fills('/explore?metric=diabetes&range=q50_100')).toEqual(['09110', '09170', '51013', '51600']);
  expect(fills('/explore?metric=diabetes&range=q50_75')).toEqual(['09170', '51013']);      // lo inclusive, hi exclusive
  expect(fills('/explore?metric=diabetes&range=v14_18.8')).toEqual(['09170', '11001', '21111', '51013']); // both ends inclusive
});
test('no estimate is hatched, and a range leaves it out', () => {
  const s = { ...data, metric: stroke };
  expect(mapView(st('/explore?metric=stroke'), s).fills.get('09170')).toBe('none');
  expect(mapView(st('/explore?metric=stroke&range=v0_100'), s).fills.get('09170')).toBe('out');
  expect(mapView(st('/explore?metric=stroke&nchs=1'), s).fills.get('09170')).toBe('out');
});
test('an ok row with one estimate type missing is hatched in that type only', () => {
  const rows = diabetes.rows.map((r, i) => (i === 4 ? [r[0], r[1], r[2], null, null, null, r[6], null, r[8], null, r[10], 0] : r));
  const d = { ...data, metric: { ...diabetes, rows } };
  expect(mapView(st('/explore?metric=diabetes'), d).fills.get('09110')).toBe(4);
  expect(mapView(st('/explore?metric=diabetes&adj=crude'), d).fills.get('09110')).toBe('none');
  expect(mapView(st('/explore?metric=diabetes&adj=crude&range=v0_100'), d).fills.get('09110')).toBe('out');
});
```

- [ ] **Step 2: Run it and see it fail.** `npm test -- explore-view`. Expected: fails because `view.ts` does not exist.
- [ ] **Step 3: Add the types and implement `view.ts`.** Read columns by position, as `src/lib/pulse.ts` does.
- [ ] **Step 4: Run `npm test` and `npm run check`.** Expected: all pass.
- [ ] **Step 5: Commit.** `feat: add the Explorer's scope, filter and class logic`

---

### Task 4: How it reads

**Files:**
- Create: `src/lib/explore/text.ts`, `tests/unit/explore-text.test.ts`

**Interfaces:**
- Consumes: Task 1 and Task 3 types; `modeView`, `yearTag`, `ESTIMATE_LABEL` from `src/lib/indicators.ts`; `pct`, `ci`, `int`, `NCHS_NAMES` from `src/lib/format.ts`; `rampFor` from `src/lib/color-scales.ts`.
- Produces:

```ts
/** The pipeline's rule: similar when the interval contains the US value. */
export function vsUs(value: number, lo: number | null, hi: number | null, us: number): VsUs;
/** How many places are ranked alongside p: its state's counties, or all states. Null when p has no rank. */
export function nRanked(d: ExploreData, p: Place): Record<Adj, number | null>;
/** The runtime row in the Atlas's shape, so modeView and yearTag apply unchanged. States carry no pct key. */
export function indicatorRow(d: ExploreData, p: Place): IndicatorRow;

export interface TableRow { fips: string; label: string; value: number | null; valueText: string; ciText: string | null; pop: number; nchs: string | null; earlier: string | null }
export interface Sort { key: 'value' | 'place' | 'pop'; dir: 'asc' | 'desc' }
/** Every in-scope place that passes the filters. Places with no value come last whatever the sort. */
export function tableRows(s: ExploreState, d: ExploreData, sort?: Sort): TableRow[];
export function tableTitle(s: ExploreState, d: ExploreData): string;
export function statusLine(s: ExploreState, d: ExploreData): string;
export function caption(s: ExploreState, d: ExploreData): string;
export function mapLabel(s: ExploreState, d: ExploreData): string;
export function pageTitle(s: ExploreState, d: ExploreData): string;
export function readout(d: ExploreData, p: Place, adj: AdjParam): string;
export interface Legend { source: string; classes: { color: string; range: string }[]; showOut: boolean }
export function legend(s: ExploreState, d: ExploreData, v: MapView): Legend | null;
```

Exact strings:

| Function | Result |
| --- | --- |
| `label` of a row | county: `Fairfax city, VA`; state: `Virginia` |
| `valueText` with no value | `No estimate published` |
| `tableTitle` | `Table 1. US counties` · `Table 1. Counties in Virginia` · `Table 1. States` |
| `statusLine` | `Showing 8 counties.` · `Showing 3 of 8 counties.` · `Showing 3 counties in Virginia.` · `Showing 1 of 3 counties in Virginia.` · `Showing 4 states (DC included).` · `Showing 1 of 4 states (DC included).` · `Showing 1 county.` |
| `caption`, county | `Figure 1. Diagnosed Diabetes by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.` |
| `caption`, scoped | `Figure 1. Diagnosed Diabetes by county in Virginia, crude, 2023 survey. Modeled Estimate · CDC PLACES.` |
| `caption`, state level | `Figure 1. Diagnosed Diabetes by state, age-adjusted, 2023 survey; 1 state uses an earlier survey year. Survey Estimate · BRFSS.` |
| `mapLabel` | `County map of Diagnosed Diabetes, age-adjusted` · `County map of Diagnosed Diabetes, crude, Virginia` · `State map of Diagnosed Diabetes, age-adjusted` |
| `pageTitle` | `Diagnosed Diabetes · Data Explorer · EpidemiAtlas` · `Diagnosed Diabetes · Virginia · Data Explorer · EpidemiAtlas` |
| `readout` | `Fairfax city, VA · 19.3% · population 25,144` · `South Central Connecticut Planning Region, CT · No estimate published · population 573,244` · `Virginia · 15.1% · population 8,715,698` |
| `legend.source` | `Classes: quintiles of US counties` · `Classes: quintiles of counties in Virginia` · `Classes: quintiles of states` |
| `legend.classes[i].range` | `9.8%–13.8%`, as the Hub's key: `pct` of each edge of `[span[0], ...breaks, span[1]]` |

The counts in `statusLine` are in-scope places that pass the filters, over in-scope places. The earlier-year count in `caption` is over in-scope places and ignores the filters. `legend` is null when the view has no breaks. `showOut` is true when a state scope, an `nchs` filter or a range is active.

- [ ] **Step 1: Write the failing test** `tests/unit/explore-text.test.ts`, using the same fixture loading as Task 3 plus `fixtures/mini/data/processed/`.

```ts
test('the runtime row equals the Atlas row, for every county and state and every measure', () => {
  for (const m of catalog.measures) {
    const d = { measure: m, places: ps, metric: metricFile(m.id) };
    for (const p of ps) {
      const expected = p.level === 'state'
        ? stateFile(p.fips).indicators.find((r) => r.measure_id === m.id)
        : countiesFile(p.fips.slice(0, 2)).counties[p.fips].indicators.find((r) => r.measure_id === m.id);
      expect(indicatorRow(d, p), `${m.id} ${p.fips}`).toEqual(expected);
    }
  }
});
test('vsUs', () => {
  expect(vsUs(9.8, 8.3, 11.3, 14.0)).toBe('below');
  expect(vsUs(14.2, 12.7, 15.7, 14.0)).toBe('similar');
  expect(vsUs(19.3, 17.8, 20.8, 14.0)).toBe('above');
  expect(vsUs(15, null, null, 14.0)).toBe('above');
});
test('table rows, highest first', () => {
  const rows = tableRows(st('/explore?metric=diabetes'), data);
  expect(rows.map((r) => r.fips)).toEqual(['51600', '09110', '51013', '09170', '21111', '11001', '51059', '21067']);
  expect(rows[0]).toEqual({ fips: '51600', label: 'Fairfax city, VA', value: 19.3, valueText: '19.3%', ciText: '95% CI 17.8–20.8', pop: 25144, nchs: 'Large fringe metro', earlier: null });
  expect(rows[7].earlier).toBe('Earlier survey year (2022)');
});
test('sorting, with no-estimate rows last either way', () => {
  const s = { ...data, metric: stroke };
  for (const sort of [{ key: 'value', dir: 'asc' }, { key: 'value', dir: 'desc' }, { key: 'place', dir: 'asc' }, { key: 'pop', dir: 'desc' }] as const) {
    const rows = tableRows(st('/explore?metric=stroke'), s, sort);
    expect(rows.at(-1)).toMatchObject({ fips: '09170', value: null, valueText: 'No estimate published', ciText: null });
  }
  expect(tableRows(st('/explore?metric=stroke&range=v0_100'), s).some((r) => r.fips === '09170')).toBe(false);
  expect(tableRows(st('/explore?metric=diabetes'), data, { key: 'place', dir: 'asc' })[0].label).toBe('Arlington County, VA');
});
test('state rows', () => {
  const rows = tableRows(st('/explore?metric=diabetes&level=state'), data);
  expect(rows.map((r) => r.label)).toEqual(['Virginia', 'District of Columbia', 'Connecticut', 'Kentucky']);
  expect(rows[0].nchs).toBeNull();
});
```

  Then one `test.each` over the "Exact strings" table above: each address and its expected `statusLine`, `caption`, `mapLabel`, `pageTitle`, `tableTitle` and `legend.source`, with these addresses: `/explore?metric=diabetes`, `…&nchs=1`, `…&state=VA`, `…&state=VA&nchs=1`, `…&adj=crude&state=VA`, `…&level=state`, `…&level=state&range=v15_100`, `…&state=DC` (expects `Showing 1 county in District of Columbia.`). Every fixture state has fewer than five counties, so each scoped address expects `Classes: quintiles of US counties`; assert `Classes: quintiles of counties in Virginia` with the all-in-one-state data from Task 3. And:

```ts
test('legend', () => {
  const s = st('/explore?metric=diabetes');
  const l = legend(s, data, mapView(s, data))!;
  expect(l.classes.map((c) => c.range)).toEqual(['9.8%–13.8%', '13.8%–14.2%', '14.2%–15.9%', '15.9%–18.9%', '18.9%–19.3%']);
  expect(l.classes.map((c) => c.color)).toEqual([...sequentialAdverse]);
  expect(l.showOut).toBe(false);
  const f = st('/explore?metric=diabetes&nchs=1');
  expect(legend(f, data, mapView(f, data))!.showOut).toBe(true);
});
test('an ok row with one estimate type missing', () => {
  const rows = diabetes.rows.map((r, i) => (i === 4 ? [r[0], r[1], r[2], null, null, null, r[6], null, r[8], null, r[10], 0] : r));
  const d = { ...data, metric: { ...diabetes, rows } };
  expect(tableRows(st('/explore?metric=diabetes&adj=crude'), d).at(-1)).toMatchObject({ fips: '09110', value: null, valueText: 'No estimate published' });
  expect(modeView(indicatorRow(d, place('09110')), 'cr', { level: 'county', polarity: 'adverse', fips: '09110' }).empty).toBe('No crude estimate published');
  expect(modeView(indicatorRow(d, place('09110')), 'aa', { level: 'county', polarity: 'adverse', fips: '09110' }).value).toBe('18.9%');
});
test('ranked alongside', () => {
  expect(nRanked(data, place('21067'))).toEqual({ aa: 2, cr: 2 });
  expect(nRanked(data, place('51'))).toEqual({ aa: 4, cr: 4 });
  expect(nRanked({ ...data, metric: stroke }, place('09170'))).toEqual({ aa: null, cr: null });
});
```

- [ ] **Step 2: Run it and see it fail.** `npm test -- explore-text`. Expected: fails because `text.ts` does not exist.
- [ ] **Step 3: Implement `text.ts`.** `indicatorRow` maps status `0`, `1`, `2` to `ok`, `missing`, `not_published`; `data_year` is the file's `data_year` plus `yr_offset`; `backfilled` is `yr_offset !== 0`; a non-`ok` row has `data_year: null`, `backfilled: false`, `aa: null`, `cr: null`; a mode whose value is null is itself null only if the Atlas file stores it that way, which the first test decides.
- [ ] **Step 4: Run `npm test` and `npm run check`.** Expected: all pass.
- [ ] **Step 5: Commit.** `feat: add the Explorer's table, caption and legend wording`

---

### Task 5: The page, its controls and its table

**Files:**
- Create: `src/components/explorer/Explorer.astro`, `tests/e2e/explore.spec.ts`
- Modify: `src/pages/explore.astro`, `tests/e2e/shell.spec.ts` (only where it asserts the placeholder's text)

**Interfaces:**
- Consumes: Tasks 1, 3 and 4.
- Produces: the element `<ea-explorer data-state="idle|loading|drawn|refused">` and the markup later tasks and tests select on:
  - Controls, each a native element with a visible label: `select` "Measure" (five `optgroup`s, one per domain); `fieldset` "Estimate type" with radios "Age-adjusted" and "Crude" (the existing `.adj` styles); `fieldset` "Level" with radios "Counties" and "States"; `select` "State" ("All states" then the states by name); `fieldset` "Urban–rural class" with six checkboxes labelled from `NCHS_NAMES`; `select` "Range" with options `All values`, `Highest 10% of US counties` (`q90_100`), `Highest 20% of US counties` (`q80_100`), `Lowest 20% of US counties` (`q0_20`), `Lowest 10% of US counties` (`q0_10`), `Value range`; number inputs "From" and "To" shown only for `Value range`.
  - `<p class="status" role="status">`; `<figure class="map">` (empty until Task 6); `<section class="panel" aria-label="Selected place">` (empty until Task 7); the table wrapper with a `<table>` whose `<caption>` is `tableTitle`, heads `Place`, the measure's short name, `Population`, `Urban–rural class`, and a "Show all N" button.
  - A `<p class="noscript">` shown only under `@media (scripting: none)`: `The Data Explorer needs JavaScript. Every figure it shows is also in the Jurisdiction Atlas.` with "Jurisdiction Atlas" linking to `/atlas`. Under that media query the controls, map, panel and table are hidden.

Behaviour:

- On connect: read `location.search`, fetch `/data/catalog.json` and `/data/geo/jurisdictions.json`, build the context, parse, and if `exploreHref(state)` differs from the current path and query, `history.replaceState` to it. Then fetch the measure's file and draw.
- Every control change builds the next state from the current one, then follows the one path in Global Constraints and `history.pushState`s the result. `popstate` parses and draws without pushing.
- Controls are set from the state on every draw, so Back and a rewritten address both show in them. At state level the urban–rural fieldset and the four percentile options are hidden. "States" is disabled, with the measure's `state_not_published_reason` beside it, when the measure has no state estimates. An address whose `q` range is not a preset adds one option reading `35th to 60th percentile of US counties` and selects it.
- Refuse to draw when a file's `build_id` differs from `document.body.dataset.buildId` or its `jurisdiction_count` differs from the jurisdictions file's: `data-state="refused"` and the status line reads `The map could not be loaded. Every figure is in the Jurisdiction Atlas.` with a link. Failed fetches do the same.
- While a measure's file loads, `data-state="loading"` and the table body is emptied. A response for a measure that is no longer the address's measure is discarded.
- The table shows the first 50 `tableRows` and "Show all N" when there are more; pressing it shows all until the page is reloaded. The sortable heads are buttons that set `aria-sort` and re-sort (default: value, descending). Each place name is a `<button type="button" aria-pressed>` that sets `fips`; `aria-pressed` is true on the selected place.
- `document.title` is `pageTitle`.
- On the first successful draw, `performance.mark('explorer-drawn')`.

- [ ] **Step 1: Write the failing browser tests** in `tests/e2e/explore.spec.ts`:

```ts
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
});
test('a non-canonical address is rewritten', async ({ page }) => {
  await page.goto('/explore?fips=51600&state=va&view=context&metric=diabetes');
  await expect(page).toHaveURL('/explore?metric=diabetes&state=VA&fips=51600');
  await expect(page.getByLabel('State')).toHaveValue('VA');
});
test('each control changes the address, the status line and the table together', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const ex = page.locator('ea-explorer');
  await page.getByLabel('Measure').selectOption('obesity');
  await expect(page).toHaveURL('/explore?metric=obesity');
  await page.getByLabel('Crude').check();
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude');
  await page.getByLabel('State', { exact: true }).selectOption('VA');
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude&state=VA');
  await expect(ex.getByRole('status')).toHaveText('Showing 3 counties in Virginia.');
  await page.getByLabel('Large central metro').check();
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude&state=VA&nchs=1');
  await expect(ex.getByRole('status')).toHaveText('Showing 1 of 3 counties in Virginia.');
  await expect(ex.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Range').selectOption({ label: 'Highest 20% of US counties' });
  await expect(page).toHaveURL('/explore?metric=obesity&adj=crude&state=VA&nchs=1&range=q80_100');
});
test('Back and Forward restore earlier views', async ({ page }) => { /* change measure, then state; goBack twice; the controls, status line and URL match each step; goForward restores */ });
test('state level hides the county-only controls, and a state choice returns to counties', async ({ page }) => { /* States: URL &level=state, status 'Showing 4 states (DC included).', urban–rural fieldset hidden; pick Kentucky: URL ?metric=diabetes&state=KY, Counties checked */ });
test('a measure with no state estimates disables States and says why', async ({ page }) => { /* /explore?metric=short-sleep&level=state -> URL ?metric=short-sleep; radio States disabled; text 'BRFSS Prevalence & Trends publishes no state table for short sleep duration.' visible */ });
test('value range', async ({ page }) => { /* choose Value range, fill From 14 To 18.8 -> URL &range=v14_18.8, 'Showing 4 of 8 counties.' */ });
test('an unusual percentile range in the address shows as its own option', async ({ page }) => { /* /explore?metric=diabetes&range=q35_60 -> Range shows '35th to 60th percentile of US counties' */ });
test('a place with no estimate is listed last in words', async ({ page }) => { /* /explore?metric=stroke: last row 'South Central Connecticut Planning Region, CT' 'No estimate published' */ });
test('sorting by place', async ({ page }) => { /* press the Place head: first row 'Arlington County, VA', aria-sort ascending */ });
test('a slow earlier measure does not draw over a newer one', async ({ page }) => { /* hold metrics/obesity.json with page.route; choose Obesity, then Smoking; release; table and title show Smoking */ });
test('refuses data from another build', async ({ page }) => { /* fulfil diabetes.json with build_id 'other' -> data-state refused, the message and the Atlas link */ });
test('without JavaScript the page points to the Atlas', async ({ browser }) => { /* context with javaScriptEnabled: false; the noscript paragraph is visible, the controls are not */ });
```

  Write each commented test in full, in the style of the three above. Update `shell.spec.ts` so its `/explore` test expects the heading "Data Explorer" and no longer the placeholder sentence.

- [ ] **Step 2: Run** `npm run build:fixture && npx playwright test explore`. Expected: every new test fails on the missing element.
- [ ] **Step 3: Build `Explorer.astro` and the page.** `explore.astro` keeps `density="operate"`, the `h1` "Data Explorer" and the description. The controls are pre-rendered from `loadCatalog()` and `loadStates()`.
- [ ] **Step 4: Run** `npm run check && npm test && npm run build:fixture && npm run test:dist && npm run test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat: build the Explorer page, its controls and its table`

---

### Task 6: The map

**Files:**
- Modify: `src/components/explorer/Explorer.astro`, `tests/e2e/explore.spec.ts`

**Interfaces:**
- Consumes: `mapView`, `legend`, `caption`, `mapLabel`, `readout`; `rowIndex` from `src/lib/pulse.ts` is not needed, because `Place.index` is the row.
- Produces, inside `<figure class="map">`:
  - `<svg role="img" aria-label={mapLabel}>` with `<g class="counties">` and `<g class="states">`, each holding one `<path data-fips>` per place, then `<path class="borders">` (the `state_borders` mesh), then `<path class="sel">`.
  - Each place path carries `data-fill`: `0` to `4`, `none` or `out`. Colour comes from the `fill` attribute (ramp colour, `url(#ea-hatch)`, or `none`), so tests read `data-fill`.
  - `<p class="readout" aria-hidden="true">`, the legend (a list: five swatches with ranges, "No estimate published", and "Not in this view" when `showOut`), `legend.source` as a line, and `<figcaption>`.

Behaviour:

- The SVG is built once from `/data/geo/us-albers.topo.json` with `feature` and `mesh` from `topojson-client`; path data keeps one decimal place. The whole-map `viewBox` is the file's `bbox`.
- A draw sets `data-fill` and `fill` on the paths of the shown level and hides the other level's group.
- With a state scope the `viewBox` is the state's `albers` box widened by 8% on each side; without one it is the whole map. All strokes use `vector-effect: non-scaling-stroke`.
- `.sel` takes the selected place's path data: a 2px petrol stroke over a paper halo, no fill. It is empty when nothing is selected.
- `pointermove` over a place path writes `readout`; `pointerleave` clears it. A click on a place path sets `fips` through the one path.
- While a measure loads, every place path is set to `data-fill="out"` so no old colour sits under the new caption.

- [ ] **Step 1: Write the failing browser tests** (in full):

```ts
test('the map colours each county by its class', async ({ page }) => {
  await page.goto('/explore?metric=diabetes');
  const map = page.locator('ea-explorer figure.map');
  await expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');
  await expect(map.getByRole('img')).toHaveAccessibleName('County map of Diagnosed Diabetes, age-adjusted');
  for (const [fips, fill] of Object.entries({ '51600': '4', '51013': '3', '09170': '2', '11001': '1', '21067': '0' }))
    await expect(map.locator(`.counties path[data-fips="${fips}"]`)).toHaveAttribute('data-fill', fill);
  await expect(map.locator('figcaption')).toHaveText('Figure 1. Diagnosed Diabetes by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.');
  await expect(map).toContainText('Classes: quintiles of US counties');
  await expect(map).toContainText('9.8%–13.8%');
});
test('a filter leaves outlines, and the legend explains them', async ({ page }) => { /* &nchs=1: 51600 data-fill out and fill 'none'; legend shows 'Not in this view'; without a filter it does not */ });
test('no estimate is hatched, never a ramp colour', async ({ page }) => { /* /explore?metric=stroke: 09170 data-fill none, fill attribute 'url(#ea-hatch)' */ });
test('a state scope frames the state', async ({ page }) => { /* viewBox differs between ?metric=diabetes and &state=KY, and the KY box lies inside the whole-map box; other states' counties are data-fill out */ });
test('state level draws states, not counties', async ({ page }) => { /* .states visible with four data-fill values, .counties hidden; label 'State map of …'; caption ends 'Survey Estimate · BRFSS.' */ });
test('clicking a county selects it, including the two whose outlines touch themselves', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=VA');
  await page.locator('.counties path[data-fips="51013"]').click({ force: true });
  await expect(page).toHaveURL('/explore?metric=diabetes&state=VA&fips=51013');
  await page.goto('/explore?metric=diabetes&state=DC');
  await page.locator('.counties path[data-fips="11001"]').click({ force: true });
  await expect(page).toHaveURL('/explore?metric=diabetes&state=DC&fips=11001');
  await expect(page.locator('path.sel')).toHaveAttribute('d', /^M/);
});
test('the readout names the place under the pointer', async ({ page }) => { /* hover 51600 with a state=VA scope: 'Fairfax city, VA · 19.3% · population 25,144' */ });
test('the map is cleared while another measure loads', async ({ page }) => { /* hold obesity.json; during loading every .counties path is data-fill out; after release classes return */ });
```

- [ ] **Step 2: Run** `npm run build:fixture && npx playwright test explore`. Expected: the new tests fail on the empty figure.
- [ ] **Step 3: Build the map.** The hatch is an SVG `<pattern id="ea-hatch">` using `missingDataFill` and `missingHatch` from `src/lib/color-scales.ts`.
- [ ] **Step 4: Run** `npm run check && npm test && npm run build:fixture && npm run test:dist && npm run test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat: draw the Explorer's map`

---

### Task 7: The place panel

**Files:**
- Modify: `src/components/explorer/Explorer.astro`, `tests/e2e/explore.spec.ts`

**Interfaces:**
- Consumes: `indicatorRow`, `nRanked`; `modeView`, `yearTag`, `ESTIMATE_LABEL`; `countyUrl`, `stateUrl`; `passes`.
- Produces: the content of `<section class="panel">`.

With a place selected, in this order:

1. A heading: `Fayette County, Kentucky` (county) or `Kentucky` (state).
2. Facts: `FIPS 21067.` `Population 320,154.` and for a county its urban–rural class name.
3. `Outside the current filter.` when the place is in scope but `passes` is false.
4. Both estimate types, the active one first, each from `modeView`: value, `95% CI …`, the type's name, the level's `ESTIMATE_LABEL`, `yearTag`'s year and any `Earlier survey year (YYYY)`. A missing type shows `modeView`'s `empty` sentence instead.
5. For the active type: the badge label with `US · CDC PLACES` and the US value; for a county, its state's value in the same type with `Survey Estimate · BRFSS` (or `No state survey estimate published`); the rank; for a county the percentile sentence.
6. `View full Factbook` linking to the place's Atlas page. For a state: also a `Show counties` button that sets `state` to that state.
7. A `Clear selection` button that removes `fips`.

With no place selected: the measure's name as a heading, its `description` and `methodology_note`, the US figure for the active type labelled `US · CDC PLACES`, and the range, median and count for the shown level and type from the file's `summary`, in the Hub's wording.

- [ ] **Step 1: Write the failing browser tests** (in full):

```ts
test('a link from a county Factbook opens the Explorer on that county', async ({ page }) => {
  await page.goto('/atlas/kentucky/fayette-county');
  await page.getByRole('row', { name: /Diagnosed Diabetes/ }).getByRole('link', { name: 'Map Diagnosed Diabetes' }).click();
  await expect(page).toHaveURL('/explore?metric=diabetes&state=KY&fips=21067');
  const panel = page.getByRole('region', { name: 'Selected place' });
  await expect(panel.getByRole('heading')).toHaveText('Fayette County, Kentucky');
  await expect(panel).toContainText('9.8%');
  await expect(panel).toContainText('95% CI 8.3–11.3');
  await expect(panel).toContainText('2nd highest of 2');
  await expect(panel).toContainText('Higher than 0% of US counties');
  await expect(panel).toContainText('Below US');
  await expect(panel).toContainText('Earlier survey year (2022)');
  await expect(panel).toContainText('Modeled Estimate · CDC PLACES');
  await expect(panel).toContainText('Survey Estimate · BRFSS');
  await expect(panel.getByRole('link', { name: 'View full Factbook' })).toHaveAttribute('href', '/atlas/kentucky/fayette-county');
});
test('picking another state drops a county selected in the first', async ({ page }) => {
  await page.goto('/explore?metric=diabetes&state=KY&fips=21067');
  await page.getByLabel('State', { exact: true }).selectOption('VA');
  await expect(page).toHaveURL('/explore?metric=diabetes&state=VA');
  await expect(page.locator('path.sel')).not.toHaveAttribute('d', /^M/);
});
test('a selected place outside the filter stays selected and says so', async ({ page }) => { /* ?metric=diabetes&nchs=3&fips=51013: panel 'Outside the current filter.', URL unchanged, table button for it absent */ });
test('selecting from the table, then clearing', async ({ page }) => { /* press 'Fairfax city, VA' in the table: URL &fips=51600, button aria-pressed true; Clear selection: fips gone, panel heading 'Diagnosed Diabetes' */ });
test('a state panel offers its counties', async ({ page }) => { /* &level=state&fips=21: heading 'Kentucky', '4th highest of 4', 'Survey Estimate · BRFSS'; Show counties -> ?metric=diabetes&state=KY */ });
test('the District keeps its rank wording', async ({ page }) => { /* &state=DC&fips=11001: '1 of 1 (District)' */ });
test('a place with no estimate shows the sentence, no number', async ({ page }) => { /* ?metric=stroke&fips=09170: 'No estimate published'; no '%' inside the estimates block; no rank */ });
test('with nothing selected the panel describes the measure', async ({ page }) => { /* ?metric=diabetes: description text, 'US · CDC PLACES 14.0%', 'County range 9.8%–19.3%, median 14.7% (age-adjusted, 8 counties)' */ });
```

- [ ] **Step 2: Run** `npm run build:fixture && npx playwright test explore`. Expected: the new tests fail on the empty panel.
- [ ] **Step 3: Build the panel.**
- [ ] **Step 4: Run** `npm run check && npm test && npm run build:fixture && npm run test:dist && npm run test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat: add the Explorer's place panel`

---

### Task 8: Accessibility, the design system and the documents

**Files:**
- Modify: `tests/e2e/explore.spec.ts`, `tests/dist/acceptance.test.ts`, `src/components/explorer/Explorer.astro` (fixes only), `DESIGN.md`, `BRIEF.md`, `README.md`

- [ ] **Step 1: Write the failing checks.**

```ts
for (const colorScheme of ['light', 'dark'] as const) {
  test(`a11y ${colorScheme}: the Explorer in four views`, async ({ browser }) => {
    const page = await (await browser.newContext({ colorScheme })).newPage();
    for (const path of ['/explore?metric=diabetes', '/explore?metric=diabetes&state=KY&nchs=1&fips=21111', '/explore?metric=routine-checkup&level=state&fips=51', '/explore?metric=stroke&range=v0_100']) {
      await page.goto(path);
      await expect(page.locator('ea-explorer')).toHaveAttribute('data-state', 'drawn');
      await expectNoA11yViolations(page);
    }
  });
}
test('the whole flow works from the keyboard', async ({ page }) => { /* Tab from the skip link through Measure, Estimate type, Level, State, the six checkboxes, Range, into the table heads and place buttons; choose a measure and a state with the keyboard; press Enter on a place button and the panel heading changes; every stop has a visible outline (computed outline-style is not 'none') */ });
test('at phone width the page is one column and nothing overflows sideways except the table wrapper', async ({ page }) => { /* viewport 375x812: document.documentElement.scrollWidth <= clientWidth; map, panel and table stack in that order */ });
```

  In `tests/dist/acceptance.test.ts`:

```ts
test('script on the Explorer page is under 25 KB gzipped', () => {
  const bytes = scriptBytes(read('explore/index.html'));
  console.log(`Explorer page script total: ${bytes} bytes gzipped`);
  expect(bytes).toBeLessThan(25 * 1024);
});
```

  Check the built file's real path first (`dist/explore.html` or `dist/explore/index.html`) and use it.

- [ ] **Step 2: Run them, fix what fails in `Explorer.astro`, and run again** until `npm run check && npm test && npm run build:fixture && npm run test:dist && npm run test:e2e` all pass. A ramp colour is never changed to pass a contrast check; the outline, hatch and labels carry the meaning.
- [ ] **Step 3: Update `DESIGN.md`** from the built page, not from intentions:
  - Fixed constraints: "Every page reads in full without JavaScript" gains "except the Data Explorer, which says so and points to the Atlas".
  - Layout: an "Explorer" paragraph giving the built grid, its breakpoints and the order at 860px and below.
  - Components: the map figure (the three states of a place, the selected outline), the legend, the readout, the place panel, and the native `select` and checkbox styles if new ones were added.
- [ ] **Step 4: Update `BRIEF.md` Section 11 item 3** to: "**The Explorer is built first.** Its design is `docs/specs/2026-12-07-data-explorer-design.md`: an Albers map with a state scope and two filters. The zoomable street-level view, region scope, the diverging scale and the histogram are deferred."
- [ ] **Step 5: Correct the sentences in `README.md` that are now false,** and nothing else: the Website paragraph's "placeholder Data Explorer (`/explore`) that stays a stub", the status paragraph's "not built yet; `/explore` is a placeholder page", the `npm run test:e2e` and `npm run test:dist` rows, and the Product Architecture bullet for the Explorer (the zoomable view is deferred). The partner writes the README's own account of what is live; keep these edits to plain facts.
- [ ] **Step 6: Commit.** `feat: finish the Explorer's accessibility pass and update the design system and docs`

---

### Task 9: The speed measurement

**Files:**
- Create: `playwright.perf.config.ts`, `tests/perf/explorer.spec.ts`
- Modify: `package.json` (script `test:perf`), `.github/workflows/deploy.yml`, `README.md` (the Deploying paragraph and the tests table)

**Interfaces:**
- Consumes: `data-state` and the `explorer-drawn` performance mark from Task 5.
- Produces: `npm run test:perf`, which runs `playwright test -c playwright.perf.config.ts`. The config has `testDir: 'tests/perf'`, one Chromium project, one worker, no retries, and the same `webServer` as `playwright.config.ts`.

The spec, in one test file:

- It reads `dist`'s served `/data/catalog.json` and fails with "Run this on a real build: DATA_ROOT=. npm run build" when `counts.counties` is under 3,000.
- It opens a CDP session and sends `Emulation.setCPUThrottlingRate` with `rate: 4`.
- **First map.** Load `/explore?metric=diabetes` once to warm the cache. Then ten more loads; for each, wait for `data-state="drawn"` and read `performance.getEntriesByName('explorer-drawn')[0].startTime`. The median must be under 1,500 ms.
- **Repaint.** On one drawn page, register `new PerformanceObserver(...).observe({ type: 'event', durationThreshold: 16 })` collecting `click` entries. Ten real clicks alternating the "Crude" and "Age-adjusted" radios, 300 ms apart; then ten real clicks toggling the "Micropolitan" checkbox. A click with no entry counts as 16 ms. Each median must be under 100 ms.
- **The long table.** On the same page with no scope: the table has 50 body rows and a button named `Show all 3,144`; pressing it gives 3,144 rows. The fixture is too small to test this.
- It appends three lines to `process.env.GITHUB_STEP_SUMMARY` when that is set, and always logs them: `Explorer first map: N ms (budget 1500)`, `Explorer estimate-type repaint: N ms (budget 100)`, `Explorer filter repaint: N ms (budget 100)`.

- [ ] **Step 1: Write the spec and the config, and add the script.**
- [ ] **Step 2: Run it on the fixture build.** `npm run build:fixture && npm run test:perf`. Expected: fails with the "Run this on a real build" message. That is the test of the guard.
- [ ] **Step 3: Run it on a real build.** `uv run pipeline build` if `public/data` is absent, then `DATA_ROOT=. npm run build && npm run test:perf`. Expected: three medians printed, all under budget. If any is over budget, do not raise the budget and do not ship: report the three numbers to the partner with what was tried.
- [ ] **Step 4: Add the step to `.github/workflows/deploy.yml`,** between "Check the build" and "Deploy to Cloudflare":

```yaml
      - run: npx playwright install --with-deps chromium
      # The Explorer's speed budgets, on the real build that is about to ship.
      - name: Measure the Explorer
        run: npm run test:perf
```

- [ ] **Step 5: Update `README.md`:** one row in the tests table for `npm run test:perf`, and one clause in the Deploying paragraph saying the workflow measures the Explorer's speed on the real build and stops if it is over budget.
- [ ] **Step 6: Run the whole suite once more.** `uv run pytest && uv run ruff check && npm run check && npm test && npm run build:fixture && npm run test:dist && npm run test:e2e`. Expected: all pass.
- [ ] **Step 7: Commit.** `ci: measure the Explorer's speed on the real build before a deploy`

---

## After the last task

- A keyboard and VoiceOver pass on the controls, the table and the panel needs a person. Add it to the README's "Open checks" list.
- Issues 23 and 24 are closed by the pull request: N is counted in the browser (Task 4), and the browser's own hit-testing handles the self-touching outlines (Task 6's test).
- The first deploy after the merge is the first time the speed step runs on the CI runner. If it proves flaky there, it becomes a report and the partner is told, as the design says.
