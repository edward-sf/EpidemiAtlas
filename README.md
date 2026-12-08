# EpidemiAtlas

**EpidemiAtlas** is a US-based public health data explorer and jurisdiction factbook built for civic and public health practitioners—policy analysts, local health department staff, and journalists. It unifies fragmented federal and state public health datasets onto a single standardized State + County FIPS spine, making spatial discovery and local health benchmarking instantaneous without GIS software or statistical scripting.

---

## Product Architecture

EpidemiAtlas pairs two bidirectionally linked surfaces:

1. **The Data Explorer *(Metric-First Spatial Discovery)***
   - **Albers USA Thematic View**: An area-honest choropleth of all 50 states + DC with Alaska and Hawaii insets, by county or by state. The zoomable **Geographic Context View** (`MapLibre GL` + `PMTiles` vector basemap) is deferred.
   - **Sub-100ms Exploration**: One measure at a time from a structured domain taxonomy, a state scope, urban–rural and value or percentile filters, a ranked table of the same figures, a panel for the selected place, and one canonical address for every view.

2. **The Atlas *(Place-First Jurisdiction Factbook)***
   - **Canonical Profiles**: Dedicated, linkable reference pages for all **50 US states + DC (51 pages)** and **~3,144 counties / county equivalents**.
   - **Complete Local Context**: Synthesizes every tracked indicator for a jurisdiction with **Age-Adjusted** and **Crude** prevalence, 95% confidence intervals, three-tier benchmarks (*County* vs. *State* vs. *US*), lightweight SVG locator maps with clickable bordering counties, and ready-to-cite source provenance.

### Planned

Three more ways to use the same figures are planned. None has code yet.

- **Ask**: a question box. It answers from EpidemiAtlas's data and CDC's methodology documents only, and code checks every figure against the data before it is shown.
- **An MCP server**: the same lookups offered to AI assistants, so a figure reaches the assistant with its rate type, interval, data year and estimate type attached.
- **Derived features**: similar counties (the nearest health profiles anywhere in the country), honest comparisons (higher, lower, or cannot tell apart, with a plausible range on each rank) and a described map view turned into an Explorer address.

Anything EpidemiAtlas derives itself is labeled `Computed by EpidemiAtlas`, never as CDC data, and each of these features will publish a measurement of how well it works.

---

## Phased Data Roadmap

| Wave | Domain Focus | Primary Upstream Sources |
| :--- | :--- | :--- |
| **Wave 1 (V1)** | Chronic Diseases, Health Behaviors & Preventive Care | CDC PLACES (BRFSS), US Census Population & NCHS Urban-Rural Spine |
| **Wave 2** | Social Determinants, Demographics & Care Access | US Census ACS (5-Year), CDC/ATSDR SVI, HRSA / County Health Rankings |
| **Wave 3** | Vital Statistics, Mortality & Maternal/Child Health | CDC WONDER / NCHS Mortality & Natality (NVSS) |
| **Wave 4** | Environmental Exposures & Built Environment | CDC Environmental Public Health Tracking, EPA, USDA Food Environment Atlas |
| **Wave 5** | Infectious Diseases & High-Frequency Surveillance | CDC NCHHSTP AtlasPlus, NNDSS, Respiratory Virus & Wastewater Surveillance |

---

## Project Status & Documentation

EpidemiAtlas is building toward **v1.0**. Two parts are built: the offline data pipeline (Leg 1) and the website's Hub and Jurisdiction Atlas (Leg 2), a Factbook page for every state, DC and county. Merges to `main` deploy the site to [epidemiatlas.org](https://epidemiatlas.org). The first Data Explorer (`/explore`) is built: one measure on a county or state map with a state scope and two filters; its design is [`docs/specs/2026-12-07-data-explorer-design.md`](./docs/specs/2026-12-07-data-explorer-design.md). The question box, the MCP server and the derived features under Planned above have no code yet.

- **[Product Brief (`BRIEF.md`)](./BRIEF.md)**: Full product vision, target personas, V1 scope, Dual-View cartographic principles, sequenced data & capability roadmaps, and risk mitigations.
- **[v1.0 Design Spec](./docs/specs/2026-12-03-epidemiatlas-v1-design.md)**: Architecture, data rules and file contracts for the release.
- **[Leg 1 Plan](./docs/plans/2026-12-04-v1-leg1-data-geometry-pipeline.md)**: The task-by-task plan the pipeline was built from.
- **[Leg 2 Plan](./docs/plans/2026-12-04-v1-leg2-shell-hub-atlas.md)**: The task-by-task plan the website's shell, Hub and Atlas were built from.

---

## Data pipeline

A Python pipeline turns pinned CDC and Census downloads into every data file the site uses. It needs [uv](https://docs.astral.sh/uv/) and nothing else: no database, no cloud account.

```bash
uv sync
```

| Command | What it does | Needs |
| :--- | :--- | :--- |
| `uv run pipeline fetch` | Downloads every source named in `pipeline/config/sources.yaml` into `data/raw/` and records checksums. Existing files are kept unless you pass `--force`. | Network |
| `uv run pipeline build` | Builds all outputs from `data/raw/`: browser files under `public/data/` and Factbook page data under `data/processed/`. Checks every file against the schemas in `schemas/`. | `data/raw/` |
| `uv run pipeline verify-sources` | Re-checks each measure's state-level source against live CDC data and rewrites `pipeline/config/source_verification.json`. Run it before adopting a new CDC release. | Network |

`data/raw/`, `data/processed/` and `public/data/` are generated and not committed. Two runs from the same downloads give byte-identical output.

**Tests**

```bash
uv run pytest
```

runs the offline suite against small synthetic inputs in `tests/raw_mini/`. After a real `fetch` and `build`,

```bash
uv run pytest -m real
```

checks the real output: counts, value ranges, ranks, the Kentucky and Pennsylvania backfill, and file-size budgets.

**Synthetic fixture.** `fixtures/mini/` holds a tiny made-up dataset (4 states, 8 counties) in exactly the output shapes, so the site can be developed without running the pipeline. It is generated; see its README.

**Adopting a new CDC release.** Edit the release labels and dataset IDs in `pipeline/config/sources.yaml`, run `verify-sources`, then `fetch --force` and `build`. No code names a release year.

---

## Website

The site is a static [Astro](https://astro.build/) build served by Cloudflare as plain files: every page is prerendered, and no server code runs when someone views a page. It has the Hub (`/`), the Atlas directory (`/atlas`), a Factbook page for each state and DC (`/atlas/virginia`) and for each county or county equivalent (`/atlas/virginia/fairfax-city`), and the Data Explorer (`/explore`), the one page that needs JavaScript: it fetches the files under `/data/` and draws the map and table in the browser. A real build is 3,199 pages.

The site reads the pipeline's output: `public/data/` (served as is) and `data/processed/` (read at build time). The `DATA_ROOT` environment variable says where to find them; it defaults to the repository root, which is where `uv run pipeline build` writes. `DATA_ROOT=fixtures/mini` uses the small synthetic fixture instead, so you can work on the site without running the pipeline. Pages built from the fixture show a "Synthetic test data" notice.

**Prerequisites:** Node.js 22.12 or later (CI uses 24), then

```bash
npm ci
```

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Local development server on real data. Run the pipeline's `fetch` and `build` first. |
| `DATA_ROOT=fixtures/mini npm run dev` | The same, on the synthetic fixture. No pipeline needed. |
| `npm run build` | Builds the site into `dist/` from real data. `SITE_URL` sets the public address written into the citation on every page, the sitemap and `robots.txt` (default `http://localhost:8787`). It must be the address the Worker is actually served on, which `wrangler.jsonc` sets to `epidemiatlas.org`. |
| `npm run build:fixture` | Builds the site into `dist/` from the fixture. |
| `npx wrangler dev --port 8787` | Serves `dist/` the way Cloudflare will, at http://localhost:8787. |

**Tests**

| Command | What it covers |
| :--- | :--- |
| `npm test` | Unit tests for the libraries: data loading, number formats, ranks and labels, links, citations, search, the Hub map's colour classes, and the Explorer's address grammar (against `tests/explore-url/cases.json`), filters, colour classes and wording. |
| `npm run check` | Type-checks the Astro components and TypeScript. |
| `npm run test:dist` | Checks a finished `dist/`: one page per jurisdiction, under 4,000 files, no map library or UI framework, Factbook and Explorer script under 25 KB gzipped, every internal link and every sitemap URL resolves, every link to the Explorer is canonical, and `robots.txt`. It defaults to the fixture's counts; after a real build run `DATA_ROOT=. npm run test:dist`. |
| `npm run test:e2e` | Playwright browser tests against the fixture build served by Wrangler: every page type, the search dialog, the estimate switch, table filtering and sorting, Copy Citation, the Explorer (its controls, address, map, table and place panel), keyboard focus order, and axe accessibility checks in light and dark themes. Run `npm run build:fixture` first, and `npx playwright install chromium` once. |
| `npm run test:perf` | Measures the Explorer's speed on a real build in Chromium at 4× CPU throttle, median of 10: the first map (budget 1.5 s) and a repaint after a click (budget 100 ms). It also checks the 3,144-row table. Run `DATA_ROOT=. npm run build` first; it refuses the fixture. A median over budget fails the run, unless `PERF_REPORT_ONLY=1` is set, which reports it instead. |

CI (`.github/workflows/site.yml`) runs the first four on the fixture for every push and pull request.

**Deploying.** `.github/workflows/deploy.yml` deploys on every merge to `main` that can change the site; merges that touch only Markdown, `docs/`, `tests/`, `fixtures/` or `tools/` are skipped. It can also be run by hand: open the Actions tab, choose **Deploy**, then **Run workflow**. It downloads the sources (reusing a cache), runs the pipeline, runs the real-data checks (`uv run pytest -m real`, as the pipeline workflow's full build does) and stops if any fails, builds the site, runs the build checks, measures the Explorer's speed on that build (`npm run test:perf`) and writes it to the run's summary, deploys with Wrangler, and then fails unless `SITE_URL` serves the new build (`wrangler.jsonc` serves the site at the custom domain `epidemiatlas.org` and nowhere else). It refuses to deploy the synthetic fixture and stops if `SITE_URL` is missing or malformed. It also fails when started from any branch but `main`, because a run from another branch would publish unreviewed pages to the one production site. Before the first run, create these in the repository's **Settings > Secrets and variables > Actions**:

- Variable `SITE_URL`: `https://epidemiatlas.org`, with no path, no query and no trailing slash. It is written into every page's citation and into the sitemap, and the workflow rejects any other form.
- Secret `CLOUDFLARE_API_TOKEN`: a Cloudflare API token allowed to edit Workers.
- Secret `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account that will host the site.

**Design files**

- [`PRODUCT.md`](./PRODUCT.md): who the site is for, what it must do for them, and the tone. Read it before changing what a page says or shows.
- [`DESIGN.md`](./DESIGN.md): the design system: colours, type, spacing, the layout of each page and the rules for each component (tables, benchmark strips, locator maps, focus rings). Markup and CSS changes should follow it.
- [`docs/design/county-factbook-direction.html`](./docs/design/county-factbook-direction.html): the static sketch of a county page that fixed the visual direction. It is a historical reference, not a page of the site; `DESIGN.md` wins where they differ.

**Open checks.** The build, the browser tests and a scripted keyboard, 200% zoom and phone-width pass on real pages are done. Still open:

- A VoiceOver pass on a scorecard row and a benchmark strip (a screen reader pass needs a person).
- A VoiceOver pass on the Explorer's controls, table and place panel. The keyboard path through them is covered by a browser test.
- On a state page, "Figure 2" (the urban–rural bar, in the page head) comes before "Figure 1" (the locator, in the rail) in reading order, and on narrow screens on the page too.
- On the District of Columbia's county-equivalent page the locator caption reads "District of Columbia within District of Columbia."
- The real `dist/` is about 510 MB (about 160 KB per page; Texas is the largest at 284 KB). It is within Cloudflare's per-file and file-count limits, but makes each deploy upload slow. A median county page is about 152 KB of HTML (about 19 KB gzipped), about 72% of it the table rows.
- Focus rings were checked by their computed outline or stroke, not by looking at whether something around them cuts them off. One case was checked by eye: on Kent County, Rhode Island, a focused locator link to a county in another state shows its 3px focus stroke, cut only where the shape itself leaves the map frame. A full visual pass of focus rings on real pages is still to do.

---

## License

Licensed under the [GNU General Public License v3.0](./LICENSE).
