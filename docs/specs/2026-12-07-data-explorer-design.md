# Data Explorer: Design

**Date:** 2026-12-07 · **Status:** approved by the partner on 2026-12-07

This document designs the first Data Explorer at `/explore`. For the Explorer it replaces Section 5.5 "Surface 1" and the Subsystem 3 line of Section 5.9 in the [v1.0 design spec](./2026-12-03-epidemiatlas-v1-design.md). Every data rule and file contract in that spec (Sections 5.2 to 5.4) stands unchanged, and this design adds no pipeline output.

Each decision below is marked **Partner** (decided by the partner in conversation on 2026-12-07) or **Author** (my call, open to correction).

## 1. Intent

The Atlas answers "what is true of this place?". The Explorer answers the other common question: "where is this measure high or low?". A reader picks one of the 32 measures, sees it on a county map, narrows to a state and to the kinds of county they care about, and reads the result as a ranked table. Any view can be shared or cited as an address.

The partner's reasons for building it now: a map is the way most people expect to meet this data, and it costs little because the data, the map geometry and the colour ramps already exist. Two planned features depend on it. "Ask the map" turns a described view into an Explorer address, and "Similar counties" will highlight a county's matches on this map.

## 2. Goals, non-goals, anti-goals

**Goals**

- A reader picks a measure, scopes to a state and finds its highest counties in under 30 seconds (the brief's success measure).
- Every view has exactly one canonical address. Opening that address reproduces the view.
- Every figure the map shows by colour is also in a table, with its interval, year and estimate type.
- A change of measure or filter repaints within the speed budget in Section 8.

**Non-goals (deferred, not rejected)**

- The zoomable street-level view (MapLibre, PMTiles, R2). **Partner.**
- Region scope, the diverging colour scale and the histogram. **Partner.**
- Highlighting similar counties. It arrives with that feature; nothing here blocks it.
- A drawn county, state and US comparison strip in the place panel. The panel states the three figures in words. **Author.**
- Exports, comparison of two places, time.

**Anti-goals**

- A figure on the map with no table equivalent.
- A missing value drawn as a low value, or a filtered-out place that looks like a missing one.
- A UI framework or a map library in the build.
- A second set of rules for wording, rounding or ranks that differs from the Atlas.

## 3. Approaches

Three ways to build it were considered. All three keep the address as the only state.

| Approach | Trade-off | Outcome |
| --- | --- | --- |
| **SVG map, one custom element, no framework** | The browser handles clicks, hover and the selected outline, so there is no hit-testing code. Framing a state is one attribute. Costs about 3,200 extra elements on this one page, and the Hub keeps its own canvas map. | **Chosen. Partner.** |
| Canvas, as on the Hub | One way of drawing across the site. Needs hand-written hit-testing and a separate selection layer. | Rejected on the measurement below. |
| React island, as the v1.0 spec named | Adds a framework to a site whose build check forbids one. Nothing in this scope needs it. | Rejected. |

**The measurement.** A throwaway page drew all 3,144 real counties and switched between two measures in headless Chromium at 4× CPU throttle on the author's Mac. From a click to the next painted frame, median of 10: SVG about 24 ms, canvas about 96 to 104 ms. The budget is 100 ms. Two limits on that number: a CI runner is slower, and the throttle slows only the main thread, which favours SVG because the browser paints SVG off that thread.

## 4. The address grammar

### 4.1 Parameters

Canonical order: `metric`, `adj`, `level`, `state`, `nchs`, `range`, `fips`.

```
/explore?metric=diabetes&adj=crude&state=GA&nchs=5,6&range=q90_100&fips=13061
```

| Key | Values | Default | Notes |
| --- | --- | --- | --- |
| `metric` | a measure `id` from `catalog.json` | the first measure with `default_flagship` | Always written, so an address names its measure even if the default changes. **Author.** |
| `adj` | `age`, `crude` | `age` | |
| `level` | `county`, `state` | `county` | `state` is refused for a measure whose `state_published` is false. |
| `state` | a 2-letter postal code present in `jurisdictions.json` | none | Read case-insensitively, written upper-case. |
| `nchs` | comma list of `1` to `6` | none (all classes) | Written sorted and without repeats. All six classes means no filter. |
| `range` | `q<lo>_<hi>` or `v<lo>_<hi>` | none | See 4.3. |
| `fips` | a 5-digit county or 2-digit state FIPS in `jurisdictions.json` | none | The selected place. |

A default value is never written, except `metric`.

### 4.2 Canonicalization rules

Applied in this order. The result of canonicalizing a canonical address is itself.

1. Unknown keys are dropped. That includes the v1.0 spec's `view`, `region` and `scale`.
2. When a key repeats, the first occurrence counts.
3. A value that fails its row in 4.1 is dropped and the default applies.
4. **Scope wins over level.** A valid `state` forces `level=county`. A state-level map of one state shows nothing. **Author.**
5. `level=state` on a measure without state estimates becomes `county`.
6. At `level=state`, `nchs` and a `q` range are dropped. States have no urban–rural class and no percentile. A `v` range stays.
7. `fips` must match the level: 5 digits at county level, 2 digits at state level. With a `state` scope, a county `fips` in another state is dropped.
8. `fips` survives the filters. A selected place that the `nchs` or `range` filter excludes stays selected, and the panel says it is outside the filter. **Author:** a reader who arrives from a county's Factbook and then adds a filter should not lose the county.

### 4.3 Ranges

- `q<lo>_<hi>`: whole numbers, `0 <= lo < hi <= 100`. A county is inside when `lo <= percentile < hi`, using the national percentile of the active estimate type (`aa_pct` or `cr_pct`). `q90_100` is the top tenth. `q0_100` means no filter and is not written. County level only.
- `v<lo>_<hi>`: numbers from 0 to 100 with at most one decimal place, `lo < hi`. A place is inside when `lo <= value <= hi`. Written without a trailing `.0` (`v12.5_20`). Extra decimals are rounded to one place before the other checks. The rounding is half up on the digits as written (`12.45` becomes `12.5`, `0.25` becomes `0.3`), not on a binary float, so every implementation rounds alike. **Author.**
- A place with no value in the active estimate type is outside every range.

The percentile is national even inside a state scope: `state=GA&range=q90_100` shows Georgia's counties that are in the top tenth of all US counties. The control's wording says so (Section 6.1).

### 4.4 One grammar, every implementation

The Explorer is TypeScript. Ask, which will later produce these addresses, is a Python service. The PRD's "validated by the same code that canonicalizes Explorer links" cannot be literal, so the grammar ships with a conformance file. **Author.**

- `tests/explore-url/cases.json`: a list of `{ "name", "in", "out" }`, where `in` is any path and query and `out` is its canonical address. The cases are evaluated against `fixtures/mini` (4 states, 8 counties, three measures without state estimates).
- Any implementation must return `out` for every `in`. The TypeScript one is tested against this file now. A Python one is tested against the same file when Ask the map is built.
- The file covers each rule in 4.2 and 4.3 at least once, plus a canonical address that must come back unchanged.

Adding a key later (for example a similar-counties highlight) is backward compatible: today's addresses stay canonical, and the cases file grows.

### 4.5 Where addresses are written

- **In the browser:** on load, a non-canonical address is replaced with its canonical form (`history.replaceState`). Each change a reader makes pushes a new entry (`history.pushState`), so Back undoes it. `popstate` redraws from the address.
- **At build time:** every link to `/explore` in the site is canonical. `exploreUrl` in `src/lib/links.ts` is rebuilt on the same serializer, and a build check proves it (Section 8).
- The page title follows the view, for example "Diagnosed Diabetes · Georgia · Data Explorer · EpidemiAtlas", so a bookmark or shared link names what it shows.

## 5. What the page shows

```
Data Explorer

Measure [Diagnosed Diabetes ▾]   Estimate type: Age-adjusted | Crude   Level: Counties | States
State [Georgia ▾]   Urban–rural class [1][2][3][4][5][6]   Range [Highest 10% of US counties ▾]
Showing 16 of 159 counties in Georgia.

┌──────────────────────────────┐  Clay County, Georgia
│                              │  18.2% (95% CI 16.0–20.5), age-adjusted
│             map              │  3rd highest of 159 · View full Factbook →
│                              │  ─────────────────────────────────────────
└──────────────────────────────┘  Table 1. Counties in Georgia
Readout: Quitman County · 19.0% · population 2,235      Quitman County   19.0%  (16.8–21.4)  …
▢▢▢▢▢ classes  ▨ No estimate  ▭ Outside the filter      Hancock County   18.6%  (16.3–21.0)  …
Figure 1. caption and source label                        Show all 16
```

At 860px and below it is one column: controls, map, panel, table.

### 5.1 The map

- One inline `<svg>` drawn from `us-albers.topo.json`: a path per county, a path per state, the state borders, and one outline for the selected place, drawn last. The `viewBox` comes from the file's `bbox` (Alaska's inset runs left of zero).
- **County level:** counties are filled, states are not drawn as fills. **State level:** the reverse.
- **Classes.** Five classes on the existing ramps, chosen by the measure's polarity. The class of a value is the count of breaks strictly below it (`classIndex`, already in `src/lib/color-scales.ts`).
  - No state scope: the pre-computed national breaks, `breaks.county.<adj>.q5` or `breaks.state.<adj>.q5`.
  - State scope: quintiles of that state's own county values, computed in the browser with the pipeline's method (linear interpolation, rounded to two decimals, as `quantile_breaks` in `pipeline/stats.py`). When the state has fewer than five counties with a value, the national breaks are used. **Author** on the threshold.
  - The legend names which breaks are in use and gives each class's value range.
  - Filters never change the classes. They only decide which places are filled.
- **Three states of a place that must not be confused:**
  - *Has a value, inside the filter:* ramp fill.
  - *No estimate* (`status` is not `ok`, or the value is null in the active estimate type): the hatch over grey, as on the Hub.
  - *Outside the scope or filter:* no fill, a hairline outline only.
- **State scope** frames the map on the state's Albers bounds from `jurisdictions.json`, with a margin. Strokes keep their width under the zoom. Counties of other states stay visible as outlines.
- **Pointer.** Moving over a place writes one line under the map: name, value in the active estimate type (or "No estimate published"), population. Clicking a place selects it. At state level, the panel for a selected state offers "Show counties", which sets `state` and so switches to county level.
- **Keyboard and screen readers.** The map is one image with a label that names the measure, estimate type and scope. Its shapes are not focusable. The table and the controls are the keyboard path to every place and every figure.
- **Figure caption**, in the Atlas's form: "Figure 1. Diagnosed Diabetes by county, age-adjusted, 2023 survey; 187 counties use an earlier survey year. Modeled Estimate · CDC PLACES." With a state scope it reads "by county in Georgia", and the earlier-year count covers the places in scope. At state level it reads "by state" and "Survey Estimate · BRFSS".

### 5.2 The controls

Native elements, pre-rendered by Astro from the catalog, in the design system's existing styles.

- **Measure:** a `select` with the five domains as groups.
- **Estimate type:** the existing "Age-adjusted" and "Crude" labels.
- **Level:** "Counties" and "States". For a measure without state estimates, "States" is disabled and the measure's `state_not_published_reason` is shown beside it.
- **State:** a `select` of "All states" and the 51 names. Choosing one at state level switches to county level (rule 4).
- **Urban–rural class:** six checkboxes named from `NCHS_NAMES`. Hidden at state level.
- **Range:** a `select`: "All values", "Highest 10% of US counties", "Highest 20% of US counties", "Lowest 20% of US counties", "Lowest 10% of US counties", and "Value range", which reveals two number fields. An address with any other `q` range shows as "35th to 60th percentile of US counties". The percentile choices are hidden at state level. **Author** on the presets and wording; "highest" and "lowest" describe the value and never judge it.
- **A status line** states the result in words and is announced to screen readers: "Showing 16 of 159 counties in Georgia." At state level it reads "Showing 51 states (DC included)."

### 5.3 The table

The table is the map's equivalent. It lists every place in the scope that passes the filters.

- **Columns:** place, value with its 95% interval in the active estimate type, population, and at county level the urban–rural class. There is no position column: a position among filtered rows would be mistaken for the within-state rank, which the panel gives. A place on an earlier survey year carries the Atlas's "Earlier survey year (YYYY)" note.
- **Title and order:** "Table 1. Counties in Georgia", "Table 1. US counties" or "Table 1. States". Rows start with the highest value first. The value, place and population heads re-sort it. Sort order is not part of the address. **Author.**
- **Places with no estimate** are listed after the ranked rows with the Atlas's wording ("No estimate published"), unless a range filter is active.
- **Selecting:** the place name is a button that selects the place, the same as a click on the map.
- **Length.** The first 50 rows are drawn, followed by a "Show all N" button. This keeps a change of measure inside the speed budget, and every row stays reachable. **Author:** this replaces the v1.0 spec's virtualized list.

### 5.4 The place panel

With a place selected:

- Name and state, FIPS, population, urban–rural class.
- Both estimates with intervals, the active one first, each with its source label (`Modeled Estimate · CDC PLACES` or `Survey Estimate · BRFSS`), data year and any earlier-survey-year note.
- Compared with US: "Above US", "Below US" or "Similar to US" with the US figure, by the pipeline's rule (similar when the interval contains the US value). For a county, the state's figure in words as well.
- Rank as "Xth highest of N". N is counted in the browser: the rows in the same state that have a rank in the active estimate type (states: the states that have one). This closes issue 23 without a pipeline change. DC's county-equivalent keeps the Atlas's "1 of 1 (District)". For a county, "Higher than X% of US counties".
- If the filters exclude the place: "Outside the current filter."
- "View full Factbook" link. For a state at state level, also "Show counties".
- A control to clear the selection.

With no place selected, the panel describes the measure: its description and methodology note, the US figure, and the range, median and count for the level shown, as the Hub does.

All wording, rounding and labels come from the existing functions in `src/lib/format.ts` and `src/lib/indicators.ts`, extended where the runtime row shape differs. No second copy of a rule.

### 5.5 Loading, failure and no script

- The page fetches `catalog.json`, `geo/jurisdictions.json`, `geo/us-albers.topo.json` and one `metrics/<id>.json` per measure viewed, and keeps each in memory.
- If any file's `build_id` or `jurisdiction_count` disagrees with the page's build, nothing is drawn and the page says "The map could not be loaded." with a link to the Atlas. This is the v1.0 spec's rule against misaligned values.
- While a measure loads, the previous map is cleared, never left under the new caption.
- The element carries `data-state` (`loading`, `drawn` or `refused`), as the Hub's map does, so tests and the speed measurement can wait on it.
- **Without JavaScript** the page shows one paragraph: the Explorer needs JavaScript, and every figure is in the Jurisdiction Atlas. **Author:** `DESIGN.md` says every page reads in full without JavaScript. The Explorer becomes the one stated exception, and `DESIGN.md` is amended to say so.

## 6. Structure

| File | Responsibility |
| --- | --- |
| `src/lib/explore/url.ts` | The grammar: parse, canonicalize, serialize. Pure. |
| `src/lib/explore/view.ts` | From an address state plus the loaded data to what is shown: which places are in scope and pass the filters, the breaks, and each place's fill. Pure. |
| `src/lib/explore/text.ts` | How a view reads: the table rows, the panel's figures, the status line, the caption, the legend and the page title, built on the Atlas's wording functions. Pure. |
| `src/components/explorer/Explorer.astro` | The `ea-explorer` element: pre-rendered controls and containers, fetching, the SVG, and applying a view to the page. |
| `src/pages/explore.astro` | The page, at `operate` density. |
| `src/lib/links.ts` | `exploreUrl` built on the serializer. It requires a measure; the state page's "Explore … on Map" link passes the default one. |
| `tests/explore-url/cases.json` | The conformance cases. |
| `DESIGN.md` | Gains the Explorer's layout, the map figure, the legend and readout, and the no-script exception. |

Shared helpers the Hub map already has (`rowIndex`, `classIndex`, the ramps, the hatch colours) are reused. The Hub's canvas map is not changed.

## 7. Constraints

- No new dependency. `topojson-client` is already installed.
- No pipeline change and no new data file.
- The Explorer page's script stays under 25 KB gzipped, the same figure as a Factbook page. **Author.**
- `DESIGN.md` governs the look: one typeface, square corners, petrol as the only interface colour, the fixed map ramps, WCAG 2.1 AA in both colour schemes, motion only when the reader allows it.
- A page built from the fixture carries the synthetic-data notice, as every page does.

## 8. Acceptance

**Unit (Vitest)**

- Every case in `tests/explore-url/cases.json` passes, and canonicalizing any `out` returns it unchanged.
- The view logic: the three place states, class choice for each break source, the fewer-than-five fallback, filter membership at each range edge, the table's order, N for the rank, and the wording for a missing value.
- The browser quintiles equal the pipeline's for a fixed list of values.

**Build check (`npm run test:dist`)**

- Every link to `/explore` in the built site is canonical for that build's data.
- The Explorer page's script is under 25 KB gzipped.
- The existing checks still pass, including no `maplibre`, `pmtiles` or `react-dom`.

**Browser (Playwright, on the fixture)**

- Each control changes the map, the table, the status line and the address together.
- A non-canonical address is rewritten on load. Back and Forward restore earlier views.
- Clicking a county selects it. This includes the District of Columbia and Arlington County, two of the counties whose outlines touch themselves (issue 24).
- A link from a county's Factbook opens the Explorer with that county selected and its state framed.
- The no-script page shows the Atlas link.
- The whole flow works from the keyboard, and axe finds no serious or critical violation in light and dark.

**Speed, on real data**

- First map drawn in under 1.5 s from navigation start with a warm cache, and a change of measure or filter painted in under 100 ms, both at the median of 10 runs in Chromium at 4× CPU throttle. The repaint is timed from a real click to the next painted frame (the browser's Event Timing), as in the measurement in Section 3. Two clicks are timed: the estimate-type switch, which recolours every county exactly as a change of measure does once that measure's file is in memory, and an urban–rural checkbox.
- The measurement runs in the deploy workflow against the real build, before the deploy step. It writes both medians to the job summary and fails the run when either is over budget. **Author:** if the gate proves flaky on the runner, it becomes a report and the partner is told.
- **Update, 2026-12-08. Partner.** The first run on the runner measured a first map of 698 ms and repaints of 136 and 152 ms. It was not flaky: the runner is about 3.5 times slower than the machine the budgets were set on, so 4× throttle there is about 14× that machine. In the deploy workflow the measurement is now a report: it writes the medians to the job summary, raises a warning when one is over budget, and does not stop the deploy. Run by hand (`npm run test:perf`) it is still a gate, and it still fails anywhere if the map or the 3,144-row table does not work on the real build.

**By hand**

- A keyboard and VoiceOver pass on the controls, the table and the panel.

## 9. Documents this changes

- The v1.0 design spec's Direction Note gains a line pointing here.
- `BRIEF.md` Section 11 item 3 says the Explorer is the next build.
- Issues 23 and 24 are closed by the pull request that ships this.
- The roadmap and PRD outside the repository still place the Explorer after Ask. Updating them is the partner's.

## 10. Left to the builder

- How the SVG is assembled and updated, as long as the speed budget holds.
- The exact markup and CSS of the controls, legend, panel and table within `DESIGN.md`.
- How loaded files are cached in memory.
- The names of the functions inside the two library files, apart from `exploreUrl`.
