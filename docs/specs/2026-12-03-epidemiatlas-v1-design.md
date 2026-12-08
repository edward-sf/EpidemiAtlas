# EpidemiAtlas v1.0 — Unified Architecture & Product Design Specification

**Date:** 2026-12-03  
**Status:** Approved by maintainer (review of 2026-12-04, see Section 8)
**Source Brief:** `BRIEF.md`  
**License:** GPL-3.0-only (`LICENSE`)

---

## 1. Intent & Why

Publicly funded US health data is openly licensed yet fragmented across legacy portals (CDC PLACES, CDC WONDER, BRFSS, Census ACS) with slow query builders, sluggish GIS wrappers, and buried methodological caveats. Answering two everyday practitioner questions—*"Where is asthma highest in my state?"* (metric-first spatial discovery) and *"Give me a complete, citable chronic disease profile of my county"* (place-first reference)—currently requires manual CSV stitching and careful footnote hunting.

**EpidemiAtlas v1.0** unifies Wave 1 federal public health and demographic baseline datasets onto a standardized **50 US States + DC (`51` state-level units)** and **`~3,144` County / County-Equivalent** 5-digit FIPS spine for local public health planners, policy analysts, and health/data journalists. It pairs three tightly linked web surfaces:

1. **The Hub (`/`)**: A memorable, data-forward civic-intelligence front page combining modern editorial craft with immediate utility—anchoring a unified Place + Indicator Omnibox, live data-backed national indicator spotlights, domain entry pathways, and transparent methodology framing.
2. **The Data Explorer (`/explore`)**: A high-speed interactive mapping workspace featuring a synchronized **Dual-View Choropleth Engine**—defaulting to an area-honest **Albers USA Thematic Overview** and toggling or deep-zooming seamlessly into a **Geographic Context View** (`MapLibre GL` + R2 `PMTiles` vector basemap with city, road, water, and boundary label sandwiching)—with `<100ms` metric/filter updates, synced histograms and ranked lists, and a Quick-Inspect Drawer.
3. **The Atlas (`/atlas`, `/atlas/[state]`, `/atlas/[state]/[county]`)**: A canonical, citable reference **factbook** with statically pre-rendered profiles for all `51` state-level units and `~3,144` county equivalents, featuring inline SVG locator maps with clickable bordering counties, Age-Adjusted and Crude prevalence with 95% confidence intervals, three-tier *County vs. State vs. US* benchmark visuals, peer/neighbor navigation, ready-to-cite provenance blocks, and one-click indicator handoff into `/explore`.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Immediate Responsiveness**:
  - `/` Hub and `/atlas/**` Factbook pages served as Cloudflare static assets with no Worker invocation on page views and `< 25 KB` gzipped island JS per Factbook page.
  - `/explore` initial Albers thematic render in `<1.5s`; metric switching and state/urban-rural/quantile filtering across ~3,144 counties in `<100ms` from input to painted frame. Both are measured as defined in Section 5.9.
- **Rapid Time-to-Insight**:
  - *Metric-first*: Locate an indicator, scope to a state, and identify highest-burden counties in `<30s`.
  - *Place-first*: Search any state or county by name or 5-digit FIPS, land on its Factbook page, review its full Wave 1 profile against state/US benchmarks, and copy an accurate citation in `<15s`.
- **100% Epidemiological Provenance**: Every Explorer view and Atlas Factbook page explicitly surfaces source agency, release year, per-observation BRFSS `data_year`, estimate type (`Modeled Estimate · CDC PLACES` for counties vs. `Survey Estimate · BRFSS` for states/DC), adjustment mode (`Age-Adjusted` vs. `Crude`), `95% CI`, indicator polarity, plain-language caveats, and an `Earlier survey year` badge on any backfilled value.
- **Zero-Database Edge Operations**: Pre-harmonize all datasets and geometries ahead of runtime into deterministic static artifacts deployed to **Cloudflare Workers Static Assets** and **Cloudflare R2**.
- **Clean Visual-Design Seam**: Isolate visual identity, typography, accessible choropleth palettes, and light/dark theming behind a semantic token contract so `/impeccable` -> `DESIGN.md` can be applied cleanly without altering data schemas, routing, or component logic.

### Explicit Non-Goals (Deferred Beyond v1.0)
- **US Territories (`PR`, `VI`, `GU`, `AS`, `MP`)**: Excluded in v1.0 to maintain uniform Wave 1 denominator coverage and standard Albers USA national framing.
- **Custom GIS or Statistical Modeling**: No custom shapefile/CSV uploads, spatial regressions, or custom denominator calculations.
- **Consumer Clinical Guidance**: Framing is strictly population-level public health surveillance and planning.
- **V1.1 Export Suite**: Dedicated print/PDF stylesheet pagination, downloadable PNG/SVG map image exports, and custom CSV slice generators (note: canonical shareable URLs for `/explore?...` and `/atlas/...` *are* included in v1.0 to support bidirectional linking).
- **V1.2 Cross-Factor Analytics & Wave 2 Data**: Bivariate choropleths, X/Y correlation scatterplots, multi-county side-by-side comparison tables, and ACS/SVI/HRSA social determinants.
- **V2.0 Temporal & Sub-County Layers**: Multi-year historical time sliders, trend sparklines, and Census Tract / ZCTA drill-down (though all FIPS schemas preserve GEOID extensibility and the R2 `PMTiles` architecture lays the tile foundation).

### Anti-Goals (What Makes v1.0 a Failure Even If It Technically Works)
- **A dull bureaucratic directory or hollow SaaS splash page at `/`**: `/` must immediately feel alive with real public health data, crisp editorial hierarchy, and zero marketing fluff.
- **Visually conflating missing/suppressed data with zero or low prevalence**: Unreported or missing cells must never render on the numeric color ramp, default to `0`, or shift rank denominators.
- **Miscoloring protective indicators as "high disease burden"**: Preventive care metrics (e.g., *Mammography*, *Routine Checkup*, *Dental Visit*) have protective polarity (`higher_is_better`) and must never represent high screening coverage with "high alarm/burden" semantics.
- **Presenting BRFSS modeled estimates as clinical case counts**, or hiding single-state BRFSS fallback years (e.g., when a state's estimate originates from an earlier BRFSS cycle than the national release).
- **Shipping WebGL mapping bundles on Read pages**: `/` and `/atlas/**` must never download `maplibre-gl`.

---

## 3. Platform, Quota & Licensing Constraints

- **Deployment Target**: **Cloudflare Workers** (serving static output via **Workers Static Assets** plus a lightweight Worker entrypoint) paired with **Cloudflare R2** for large tile archives. Pages-specific presets and `pages deploy` workflows are explicitly avoided per current Cloudflare Workers architecture.
- **Workers Static Assets Quotas**:
  - **25 MiB** hard ceiling per individual static asset.
  - **20,000 files** per Worker version on Workers Free; **100,000 files** on Workers Paid (requiring `wrangler >= 4.34.0`).
  - **Budget Commitment**: Total deployed static asset count in v1.0 must stay **`< 4,000` files** (`~3,197` pre-rendered HTML documents + `< 100` JS/CSS/font/JSON assets), leaving >80% headroom even on Workers Free. County/state SVG locator maps are inlined at build time rather than emitted as 3,195 standalone `.svg` files, and build-only Factbook payloads remain outside `public/`.
- **Cloudflare Workers Runtime Configuration**:
  - Configured via `wrangler.jsonc` with current `compatibility_date`, `observability.enabled = true`, `observability.traces.enabled = true`, structured JSON logging, and `wrangler types` binding generation.
- **R2 Tile Delivery**:
  - `PMTiles` archives (`> 25 MiB`) live in an R2 bucket (`TILES_BUCKET`).
  - Served via HTTP Range requests (`206 Partial Content`) through either:
    1. A thin Worker `/tiles/:filename` handler backed by `env.TILES_BUCKET` and Cloudflare's Cache API (`caches.default`) with `ETag` and `Range` support (works identically in `wrangler dev` and single-domain production), or
    2. An optional `PUBLIC_TILES_BASE_URL` environment override pointing directly to an R2 public custom domain (e.g., `https://tiles.epidemiatlas.org`) with CORS + edge cache rules.
  - **Launch risk to settle in the Explorer leg** (*Reviewer's Call*): option 1 sends every tile request through the Worker, which counts against the Workers Free limit of 100,000 requests per day, and a `z0–z13` US basemap may exceed R2's 10 GB free storage. Which option is primary for public launch, and the production domain it depends on, are decided when Subsystem 3 is designed, not in this spec.
- **Licensing & Attribution**:
  - Repository code is licensed under **GPL-3.0-only**.
  - Federal datasets (CDC PLACES, US Census TIGER/Population, NCHS) are US public domain with mandatory agency/vintage attribution.
  - Geographic Context Mode (`basemap-us-v1.pmtiles` derived from Protomaps / OpenStreetMap) displays mandatory `© OpenStreetMap contributors · Protomaps` map attribution whenever active.

---

## 4. Architectural Approaches Considered

Across all options considered, an offline **Python (`uv`)** pipeline harmonizes upstream datasets and builds static data/geometry artifacts (`< 5 MiB` total web JSON/TopoJSON + R2 `PMTiles`). Three web-tier architectures on Cloudflare Workers were evaluated:

| Approach | Summary | Key Trade-Offs | Verdict |
| :--- | :--- | :--- | :--- |
| **1. Astro + React Islands on Workers Static Assets (+ R2 `PMTiles`)** | Build-time SSG for `/`, `/atlas`, `51` state pages, and `~3,144` county pages with inline `<svg>` locators and minimal React islands; dedicated full-viewport React + `d3-geo` + lazy `MapLibre GL` app on `/explore`. | **Pros**: Sub-50ms CDN HTML on all Read pages, zero Worker CPU on page views, minimal JS on Factbooks, top SEO/citation unfurls, `<4,000` total static files.<br>**Cons**: ~30–45s static HTML build; MPA navigation with View Transitions rather than single persistent SPA memory across `/atlas` and `/explore`. | **Chosen** (Partner decision) |
| **2. Edge-Rendered Full-Stack App (SvelteKit or React Router v7 on Workers + Edge Cache)** | Worker renders `/atlas/**` HTML on demand at the edge from ~100 KB per-state JSON bundles, cached via Cloudflare Cache API, hydrating into a unified SPA router. | **Pros**: `<5s` builds at any page scale (including 85k tracts in V2.0); seamless in-memory state across Atlas & Explorer.<br>**Cons**: Hydrates full framework runtime on every Read page; cold cache misses invoke Worker compute. | Rejected for v1.0 (Astro can adopt `@astrojs/cloudflare` hybrid SSR later if V2.0 adds sub-county pages) |
| **3. Client-Centric React + Vite SPA on Workers Static Assets** | Pure client SPA loading dataset slices in-browser and rendering all `/explore` and `/atlas` routes client-side. | **Pros**: Simplest build; instant in-session route transitions.<br>**Cons**: Poor cold-link latency, weak SEO and link unfurling for journalists citing County Factbooks, unnecessary JS payload for pure reading. | Rejected |

---

## 5. Decided System Architecture & Contracts

### 5.1 Repository & Subsystem Decomposition
Implementation splits cleanly into **three sequential, independently verifiable subsystems** sharing explicit file-format and token contracts:

1. **Subsystem 1 — Offline Data & Geometry Pipeline** (`pipeline/`, `schemas/`, `fixtures/mini/`). Produces every artifact in Sections 5.4 A and 5.4 B and nothing else. Its first task is the source verification in Section 5.3 (measure mapping and US benchmark), because every later task depends on it.
2. **Subsystem 2 — App Shell, Semantic Token Layer, The Hub (`/`) & The Atlas (`/atlas/**`)** (`src/pages/`, `src/components/atlas/`, `src/components/hub/`, `src/components/omnibox/`), plus root `wrangler.jsonc` and the deploy workflow for the static site.
3. **Subsystem 3 — The Dual-View Data Explorer (`/explore`) & Bidirectional Integration** (`src/components/explorer/`, `src/pages/explore.astro`), plus the tile pipeline, R2 bucket and Worker `/tiles/*` handler (Section 5.4 C).

*(Reviewer's Call: the original draft put the R2 tile infrastructure in Subsystem 1. Only the Explorer's Geographic Context view uses it, so it moves to Subsystem 3. Subsystem 1 then needs no Cloudflare account, no `tippecanoe`, and no multi-GB downloads, and can be verified entirely with `uv run` and `pytest`.)*

*(Note on `DESIGN.md` sequencing: Subsystem 2 establishes clean semantic CSS custom properties and accessible cartographic palette tokens in `src/styles/tokens.css` and `src/lib/color-scales.ts`. The `/impeccable` -> `DESIGN.md` design session can run either immediately before Subsystem 2 implementation or afterward by updating the token layer without modifying data artifacts or component interfaces.)*

### 5.2 Canonical Geographic Spine (`51` States/DC + `~3,144` Counties)
 *(Pipeline rules proposed & locked here so all subsystems share a 1:1 FIPS contract)*

- **Authoritative Geometry Baseline**: US Census Cartographic Boundary files (`2023` vintage `cb_2023_us_state_500k` / `20m` and `cb_2023_us_county_500k` / `5m`, matched to latest CDC PLACES release spine).
- **State-Level Spine (`51` units)**: 50 states + District of Columbia (`state_fips` `"01"`..`"56"`, excluding territories `"60"`, `"66"`, `"69"`, `"72"`, `"78"`).
  - Canonical state URL slug: lowercase hyphenated state name (`/atlas/california`, `/atlas/district-of-columbia`).
- **County-Equivalent Spine (`~3,144` units)**: 5-digit zero-padded `fips` (`state_fips` + `county_fips`). PLACES 2025 carries exactly `3,144` county-equivalent locations plus one US row (checked 2026-12-04). The pipeline fails the build if the Census spine and the PLACES primary-release location set differ, listing the differing FIPS codes.
  - **Entity Disambiguation (`NAMELSAD` Slugs — Author's Call)**: County slugs derive deterministically from Census `NAMELSAD` (lowercased, ASCII-normalized, hyphenated) rather than bare `NAME`. This guarantees zero collisions for same-named county equivalents within a state—specifically Virginia independent cities (`fairfax-county` vs. `fairfax-city`, `roanoke-county` vs. `roanoke-city`, `richmond-county` vs. `richmond-city`), Maryland (`baltimore-county` vs. `baltimore-city`), Missouri (`st-louis-county` vs. `st-louis-city`), Louisiana parishes (`orleans-parish`), and Alaska boroughs/census areas (`anchorage-municipality`, `bethel-census-area`).
  - **District of Columbia Dual Representation**: DC exists as both state unit `"11"` (`/atlas/district-of-columbia`, ranked among the states + DC with a published value) and county-equivalent `"11001"` (`/atlas/district-of-columbia/district-of-columbia`) so national county choropleths, county rankings, and search operate uniformly without 404s. On DC's County Factbook, within-state rank renders as `1 of 1 (District)` and peer counties draw from nationwide `Large central metro` (`NCHS = 1`) jurisdictions plus bordering MD/VA counties.
  - **Connecticut Planning Regions & Alaska Modern FIPS**: Spine uses Connecticut's 9 county-equivalent Planning Regions (`09110`–`09190`) and Alaska's current Chugach (`02063`) / Copper River (`02066`) Census Areas. Where upstream NCHS Urban-Rural files publish legacy 2020 Connecticut county codes (`09001`–`09015`), the pipeline maps them to `09110`–`09190` via the official Census population-weighted County-to-Planning-Region crosswalk (assigning the population-modal NCHS class and attaching a methodology note). If an upstream CDC PLACES vintage lacks values for any spine FIPS, the jurisdiction remains in the spine with `value: null, status: "missing"`.
  - **Antimeridian Handling**: Alaska geometries (`Aleutians West`, `02016`) are clipped/wrapped cleanly across `±180°` longitude prior to SVG locator projection and `PMTiles` generation.

### 5.3 Wave 1 Data Catalog & Statistical Rules
- **Upstream Datasets**:
  1. **CDC PLACES — County dataset** (BRFSS small-area multilevel regression and poststratification [MRP] modeled estimates). CDC PLACES publishes County, Place, Tract, and ZCTA data only — **no State-level dataset** — so PLACES supplies **county-equivalent rows and the US benchmark row only**.
     - **Primary release: PLACES 2025** (Socrata `swc5-untb`; 2023 BRFSS for most measures; 2022 BRFSS for the five Wave 1 measures collected every other year: All Teeth Lost, Dental Visit, Mammography, Colorectal Cancer Screening, Short Sleep).
     - **Backfill release: PLACES 2024** (Socrata `fu4u-a9bh`; 2022 BRFSS, or 2021 BRFSS for High Blood Pressure, High Cholesterol, Cholesterol Screening and Blood Pressure Medication) — *Partner decision*. In PLACES 2025, all 120 Kentucky and 67 Pennsylvania counties have **no rows at all** (the rows are absent, not present with a null value) for the 35 measures based on 2023 BRFSS, because both states missed 2023 BRFSS minimum collection thresholds. The pipeline therefore builds every `(spine FIPS, measure)` pair by left-joining from the spine, never by iterating over PLACES rows. PLACES 2024 has all 32 Wave 1 measures for both states (checked 2026-12-04). For any `(county, measure)` that has **no rows** in the primary release and a value in the backfill release, the pipeline uses the backfill value, records its true `data_year`, sets `backfilled: true`, and the UI shows an **`Earlier survey year (YYYY)`** badge plus a provenance note. Both adjustment modes of a county measure always come from the same release, so they share one survey year. A county whose primary rows are present but blank was suppressed by CDC on purpose (in the 2025 release: Loving County, Texas, population under 50, on all 32 measures); it is `missing`, never backfilled (*Reviewer's Call after the whole-branch review; Partner may reverse*). Backfilled values **are included** in ranks, percentiles, and quantile breaks (*Author's Call*: excluding 187 counties would distort every KY/PA within-state rank and blank the map; the badge carries the caveat).
     - **Release selection is configuration, not code** (*Author's Call*): `pipeline/config/sources.yaml` declares `places.primary_release` and `places.backfill_release` (Socrata dataset IDs + release labels), so adopting a future PLACES release is a config change plus re-run. A PLACES 2026 release is likely during development (the 2025 release was published 2025-12-04). v1.0 is built and tested against the pinned 2025 + 2024 pair; adopting 2026 is a separate decision, and no test or fixture may hard-code a release year outside `sources.yaml`.
  2. **CDC BRFSS Prevalence & Trends Data — State tables** (`data.cdc.gov`) — *Partner decision*. Supplies the **51 state-level rows** (50 states + DC) as **direct survey estimates** with true `Crude` and `Age-Adjusted` prevalence and `95% CI`, matched to the same BRFSS year as the county primary release per measure. If a state lacks a value for that year (expected for KY and PA in 2023), the pipeline falls back to the most recent prior BRFSS year with the same `backfilled` flag and badge. A crosswalk in `pipeline/config/wave1_measures.yaml` maps each Wave 1 measure to its PLACES `MeasureId` **and** its BRFSS P&T question/response identifiers; a measure without a valid BRFSS state mapping gives every state row `status: "not_published"` (distinct from `"missing"`, which means a mapped value was expected but absent) and is never approximated from county values — *Partner decision, 2026-12-04*.
     - **Two source tables**: crude values come from `dttw-5yxu` (BRFSS Prevalence Data, 2011 to present) and age-adjusted values from `d2rk-yvas` (BRFSS Age-Adjusted Prevalence Data, 2011 to present). Rows are selected by `year`, `locationabbr`, `questionid`, `responseid` and `break_out = "Overall"`.
     - **Mapping status (checked against both tables, 2026-12-04)**: 29 of the 32 Wave 1 measures have a candidate BRFSS question and response in both tables. Three have none and are `not_published` at state level in v1.0: **Short Sleep Duration** (`SLEEP`), **Taking Blood Pressure Medication** (`BPMED`), and **Any Disability** (`DISABILITY`; BRFSS publishes the six disability types but no combined figure). The six disability types map to `DEAF`, `BLIND`, `DECIDE`, `DIFFWALK`, `DIFFDRES`, `DIFFALON`.
     - **Verification is Subsystem 1's first task**: for each of the 29 candidates, confirm that the BRFSS definition (age range, denominator, response category) matches the PLACES measure definition, and record `questionid`, `responseid` and the BRFSS year in `wave1_measures.yaml`. A candidate whose definition does not match becomes `not_published`. If more than five measures in total end up `not_published`, stop and return to the Partner before building further.
     - **State fallback years (checked 2026-12-04)**: Kentucky and Pennsylvania have no 2023 rows. Their state values fall back to 2022 for yearly measures and to 2021 for High Blood Pressure, High Cholesterol and Cholesterol Screening, which BRFSS collects in odd years only.
     - **Consequence surfaced in UI**: A state's survey estimate will not exactly equal a population-weighted average of its counties' modeled estimates. State Factbooks and Explorer `level=state` carry the `Survey Estimate · BRFSS` label; County Factbooks carry `Modeled Estimate · CDC PLACES`. DC's state page (`11`, BRFSS) and county-equivalent page (`11001`, PLACES) may therefore differ slightly; both pages show a one-line note explaining why.
  3. **US Census Resident Population Estimates & Gazetteer Land Area** (matched to the county/state FIPS spine). Vintages are pinned in `sources.yaml`; the default is the Vintage 2023 population estimates, the vintage PLACES 2025 itself uses, with the 2023 Gazetteer, the 2023 NCHS Urban-Rural scheme and the 2023 Census county adjacency file (*Reviewer's Call*).
  4. **NCHS Urban-Rural Classification Scheme for Counties** (6-tier classification: `1` Large central metro, `2` Large fringe metro, `3` Medium metro, `4` Small metro, `5` Micropolitan, `6` Noncore) + **Census County Adjacency Graph**.
- **Wave 1 Domain Taxonomy (`32` nationwide indicators across `5` domains, defined in `pipeline/config/wave1_measures.yaml`)**:
  - `chronic_conditions` (*Chronic Conditions*, 12): Diagnosed Diabetes, Adult Obesity, Current Asthma, COPD, Coronary Heart Disease, High Blood Pressure, High Cholesterol, Depression, Stroke, Cancer (excluding skin), Arthritis, All Teeth Lost (adults `65+`) — *Partner decision* to add All Teeth Lost.
  - `health_behaviors` (*Health Behaviors*, 4): Current Cigarette Smoking, Binge Drinking, No Leisure-Time Physical Activity, Short Sleep Duration (`<7 hours`).
  - `preventive_care` (*Preventive Care*, 6): Routine Annual Checkup, Annual Dental Visit, Cholesterol Screening, Colorectal Cancer Screening, Mammography, Taking Blood Pressure Medication.
  - `health_status` (*General Health Status*, 3 — *Author's Call*): Fair or Poor Self-Rated Health, Frequent Mental Distress, Frequent Physical Distress.
  - `disability` (*Disability*, 7 — *Partner decision*): Any Disability, Mobility, Cognition, Hearing, Vision, Self-Care, Independent Living.
  - **Dropped measures** (*Author's Call*): Chronic Kidney Disease (`KIDNEY`) and Core Preventive Services for Older Adults (`COREM`/`COREW`) — discontinued by CDC from the 2024 PLACES release. Cervical Cancer Screening (`CERVICAL`) — absent from PLACES 2025 for every state due to BRFSS question changes; carrying a stale-for-everyone value would misrepresent currency, so it returns when CDC republishes it.
  - **Explicit Wave 1 Exclusions**: CDC PLACES's *Health-Related Social Needs (HRSN)* module (partial state coverage) and Lack of Health Insurance (`ACCESS2`, *Author's Call*: insurance coverage is a Wave 2 care-access indicator sourced from ACS) so Wave 1 maintains uniform national coverage and SDOH enters cleanly in Wave 2.
  - **Per-measure vintage**: Each measure's `data_year` is stored per observation, so biennial measures (older BRFSS year in the same release) display their true year without special casing.
- **Indicator Metadata & Polarity**:
  - Every measure specifies `id` (URL-safe slug, e.g., `diabetes`), `places_measure_id` (e.g., `DIABETES`), `name`, `short_name`, `domain`, `unit` (`"%"`), `polarity` (`"adverse"` where higher prevalence = higher health burden vs. `"protective"` where higher prevalence = higher preventive coverage), `default_flagship` boolean (true for Diagnosed Diabetes, Adult Obesity, Current Cigarette Smoking and Routine Annual Checkup, the four the Hub spotlights), plain-language `description`, `methodology_note`, search `synonyms`, and a `brfss` block holding either the verified `questionid` / `responseid` pair or `not_published` with a one-line reason.
- **Dual Adjustment Modes (`age_adjusted` & `crude`)**:
  - Both `Age-Adjusted Prevalence` (`95% CI`) and `Crude Prevalence` (`95% CI`) are stored for every jurisdiction-measure pair alongside exact `data_year` (preserving per-state BRFSS fallback years when a state skipped the primary BRFSS cycle).
  - **Default throughout Explorer & Atlas**: `age_adjusted` (fair cross-geography comparison), with 1-click toggle to `crude` (local caseload planning).
- **Pre-Computed Benchmarks, Ranks & Percentiles (`Author's Call`)**:
  - Computed separately for `age_adjusted` and `crude` across valid (`non-null`) observations only:
    - **US Benchmark (one — *Reviewer's Call*, replacing the draft's two)**: Every county and state row compares against the **CDC PLACES US row** (`locationid == "59"`, `stateabbr == "US"`), which carries crude and age-adjusted values with 95% CIs for all 40 measures. Every benchmark marker is labeled `US · CDC PLACES`. The draft's second benchmark cannot be built: the BRFSS age-adjusted table has no nationwide row, and the crude table's nationwide rows are medians of state values, with the row coded `US` including territories (`UW` is the 50 states + DC). Subsystem 1's first task confirms from CDC's PLACES methodology how the US row is derived and records that sentence in `catalog.json` provenance; if it turns out to be unsuitable as a benchmark for state survey estimates, stop and return to the Partner. On County Factbooks, the three-tier strip shows County (PLACES) vs. State (BRFSS) vs. US (PLACES), each marker labeled with its source. When the state row is `not_published`, the state marker is omitted and a one-line note says why.
    - **Rankings**: Standard competition ranking (`1, 2, 2, 4`) ordered from `1` = highest value to `N_valid` = lowest value, for adverse and protective measures alike. Because "rank 1" means worst for an adverse measure and best for a protective one, a bare rank number is never shown: the display is always `"Xth highest of N_valid"` (*Reviewer's Call*). Counties are ranked within their state; states are ranked nationally among the states with a published value.
    - **Comparison badge** (*Reviewer's Call*): `Similar to US` when the jurisdiction's 95% CI contains the US point value; otherwise `Above US` or `Below US`. The badge describes position only and never uses the word "significant". It is styled using `polarity` so high preventive screening is never styled as adverse. No badge on `missing` or `not_published` rows.
    - **National Percentile**: `0–99` integer percentile of a county's value across `N_valid` counties, computed as `floor(100 × (counties with a strictly lower value) / N_valid)` capped at `99` (*Reviewer's Call*). States have no percentile.
    - **Quantile breaks**: pre-computed national county quintiles and deciles, and national state quintiles. Breaks for a single state's counties are computed in the browser when the Explorer is state-scoped (at most 254 values), not pre-computed.

### 5.4 Data & Geometry Artifact Contracts (Pipeline -> Web & R2)

#### A. Build-Only Artifacts (`data/processed/`, consumed by `astro build`, NOT deployed as static assets)
- `data/processed/states/[state_fips].json`: Complete state profile, all Wave 1 indicator rows, county summary rows for the state directory table, and pre-projected state-in-US inline `<svg>` path data.
- `data/processed/counties/[state_fips].json` (51 files read during SSG): Keyed by 5-digit `fips`, containing full county metadata, all Wave 1 indicator rows (`age_adjusted` + `crude` + CIs + ranks + percentiles + `data_year` + `backfilled` + `status`), bordering neighbor list (including cross-state neighbors), within-state NCHS peer list (up to 6 peers closest in population within the same NCHS tier in-state, and, if fewer than 3 exist in-state, filled up to 6 from same-tier counties in the same Census division, closest in population first — *Reviewer's Call* on the fallback order), and pre-projected state-scoped SVG locator path coordinates (`viewBox="0 0 240 160"`).

#### B. Runtime Public Static Assets (`public/data/`, deployed to Workers Static Assets — `< 40` files, `< 2 MiB` gzipped total; raised from the draft's 1.5 MiB to fit the wider metrics rows)
- `public/data/catalog.json` (~15 KB): Release manifest, domain definitions, Wave 1 measure metadata (including, per measure, the headline `data_year` and whether state rows are published), US benchmarks, and data source provenance. It also carries a `build_id` (release labels plus a short hash of `pipeline/config/`, the pipeline's own code and schemas, and the downloaded source files) and `jurisdiction_count`.
- `public/data/search-index.json` (~95 KB gzipped): Compact array of `51` states + `~3,144` counties (`fips`, `name`, `namelsad`, `state_abbr`, `slug`, `pop`, `nchs`) + Wave 1 measures (with search synonyms, e.g., `"hypertension"` -> `high-blood-pressure`, `"copd"` -> `copd`) for instant client-side Omnibox search. Each place is a positional array; the file's `columns` list names the positions.
- `public/data/geo/us-albers.topo.json` (~160 KB gzipped): Pre-projected (`d3.geoAlbersUsa`, `[975, 610]` coordinate space) quantized `TopoJSON` containing `counties` (`~3,144` features keyed by `id = fips`), `states` (`51` features keyed by `id = state_fips`), `state_borders` internal mesh, and `nation` outline. As built (2025 release): about 190 KB gzipped. Alaska's inset runs past the left edge of the frame, exactly as in `us-atlas`: the Aleutians reach x ≈ `-57.7`, so anything drawing this file needs a viewBox that starts near `-58`, not `0`.
- `public/data/geo/jurisdictions.json` (~85 KB gzipped): Indexed table of all `3,195` jurisdictions (`fips`, `level`, `name`, `namelsad`, `state_abbr`, `slug`, `pop`, `nchs`, `census_region`, geographic `[west, south, east, north]` WGS84 bounding box for `MapLibre` camera framing, and Albers `[x, y, w, h]` bounds). **Row order is the jurisdiction index** (*Reviewer's Call*): the 51 states sorted by `state_fips`, then the counties sorted by `fips`.
- `public/data/metrics/[measure_id].json` (`32` files, ~35 KB gzipped each): Dense array aligned by jurisdiction index, one row per jurisdiction: `[aa_val, aa_lo, aa_hi, cr_val, cr_lo, cr_hi, aa_pct, cr_pct, aa_rank, cr_rank, yr_offset, status]`. Value fields are `null` unless `status` is `0` (`ok`); the other codes are `1` (`missing`) and `2` (`not_published`). For counties, `*_pct` is the national percentile and `*_rank` the within-state rank; for states, `*_pct` is `null` and `*_rank` is the national rank. The file header carries `build_id`, `jurisdiction_count`, quantile breaks (`breaks.county.{aa,cr}.{q5,q10}` and `breaks.state.{aa,cr}.q5`), and min/max/median summary stats per level and adjustment mode. `jurisdictions.json` carries the same `build_id`. A client that finds a metrics file whose `build_id` or `jurisdiction_count` differs from `jurisdictions.json` must refuse to render rather than misalign values. `yr_offset` is the observation's `data_year` minus the measure's headline `data_year` (`0` normally; negative for backfilled values), and the file header carries the headline year and estimate family per level.

#### C. R2 Vector Tile Archives (Uploaded to R2 `TILES_BUCKET`) — built in Subsystem 3, not Subsystem 1
- `basemap-us-v1.pmtiles`: Protomaps OpenStreetMap US vector basemap extract (`z0–z13` covering CONUS, Alaska, Hawaii) providing water, landcover, parks, major/minor roads, and city/town/place labels.
- `boundaries-us-fips-v1.pmtiles`: `tippecanoe`-generated `PMTiles` (`z0–z12`, `--promote-id=fips`) built from the exact Census `500k` state and county polygons in our canonical spine (`states` and `counties` vector layers), ensuring 100% geometry/FIPS parity and fast `map.setFeatureState` choropleth binding in `MapLibre GL`.

### 5.5 Surface Functional Specifications & URL Contracts

#### Global Navigation & Omnibox (`Cmd/Ctrl + K`)
- Persistent compact header across all surfaces linking `/` (Brand), `/explore` (Data Explorer), `/atlas` (Jurisdiction Atlas), and a keyboard-accessible Omnibox trigger (`Cmd/Ctrl + K`).
- Typing a state name, county name (`"Maricopa"`, `"Cook, IL"`), 5-digit FIPS (`"04013"`), or health topic (`"asthma"`, `"dental"`) returns grouped results with instant keyboard navigation—jumping either to the Atlas Factbook or opening the metric/place in the Explorer.

#### Surface 0: The Hub (`/`)
- Pre-rendered Astro page designed as a modern, high-craft civic-intelligence front door (not a dry directory or marketing splash):
  1. **Editorial Hero + Unified Omnibox**: Clear mission framing paired with an immediately interactive search bar offering one-keystroke routing to any County/State Factbook or Indicator Map.
  2. **Interactive National Pulse Preview**: Lightweight interactive Albers spotlight island (using already-cached `us-albers.topo.json` + 3–4 flagship metric slices, zero WebGL) allowing visitors to preview flagship Wave 1 patterns (*Diagnosed Diabetes*, *Adult Obesity*, *Current Smoking*, *Routine Checkups*), inspect national spread/medians, and launch directly into `/explore?metric=<id>`.
  3. **Dual Entry Architecture**:
     - *Explore by Health Domain*: Five domain cards (*Chronic Conditions*, *Health Behaviors*, *Preventive Care*, *General Health Status*, *Disability*) showing indicator counts, national benchmark highlights, and direct links into `/explore`.
     - *Browse the Jurisdiction Atlas*: Fast state/region jump matrix (`50 States + DC`) linking straight to `/atlas/[state]`.
  4. **Methodology & Rigor Strip**: Concise explanation of Wave 1 sources, age-adjustment vs. crude prevalence, and FIPS harmonization.

#### Surface 1: The Data Explorer (`/explore`)
- **Canonical Shareable Query State**:
  `/explore?metric=diabetes&adj=age&view=albers&level=county&state=OH&fips=39049&nchs=1,2&range=q90_100&scale=seq`
  - `metric`: Wave 1 measure `id` (defaults to flagship `diabetes`).
  - `adj`: `age` (default) | `crude`.
  - `view`: `albers` (default Thematic Overview) | `context` (Geographic Context Mode).
  - `level`: `county` (default) | `state` (national state-level choropleth). For a measure whose state rows are `not_published`, the `state` option is disabled with a one-line explanation and the URL falls back to `county`.
  - `state` / `region`: optional scope filter; dims or isolates out-of-scope jurisdictions and frames viewport to the scoped geography. `state` is an upper-case 2-letter postal code; `region` is one of `northeast`, `midwest`, `south`, `west`. If both are present, `state` wins and `region` is dropped.
  - `nchs`: comma-separated NCHS urban-rural codes (`1`..`6`).
  - `range`: `q<lo>_<hi>` filters by national percentile (integers `0–100`, `lo < hi`; `q90_100` is the top decile) and `v<lo>_<hi>` filters by value in the measure's unit (`v12.5_20`).
  - **Invalid parameters** (*Reviewer's Call*): an unknown key or unparseable value is ignored, the default applies, and the address bar is rewritten to the canonical form so shared links are always valid.
  - `scale`: `seq` (default CVD-safe sequential ramp) | `div` (diverging ramp anchored explicitly to the US benchmark—or active State benchmark when state-scoped).
  - `fips`: selected state or county FIPS (opens Quick-Inspect Drawer).
- **Dual-View Choropleth Synchronization**:
  - **Thematic Overview (`albers`)**: High-DPI `<canvas>` (with SVG overlay for crisp vector borders/selection highlights and keyboard focus) rendering `us-albers.topo.json`. Switching metrics or filters re-colors all ~3,144 polygons within the `<100ms` budget of Section 5.9; a single-frame (`<16ms`) recolor is the aim on an unthrottled machine but is not an acceptance criterion.
  - **Geographic Context (`context`)**: Lazy-loads `maplibre-gl` and `pmtiles` only when toggled or when zooming past deep state/county zoom threshold. Applies **label sandwiching**: basemap land/water -> `boundaries-us-fips-v1.pmtiles` choropleth fill (`setFeatureState`) -> subtle road network -> county/state outlines -> city/town/county text labels on top.
  - **Seamless Viewport Handoff**: Switching `albers <-> context` preserves active `metric`, `adj`, filters, color scale, and selected `fips`, translating the active state/county selection (including Alaska and Hawaii insets!) to its true WGS84 bounding box via `jurisdictions.json`.
- **Distribution Histogram, Ranked List & Quick-Inspect Drawer**:
  - Compact synced **Histogram** showing the county distribution, US/State benchmark reference lines, and active filter bounds.
  - Virtualized **Ranked Jurisdiction List** (sortable by prevalence or population) mitigating rural land-area bias.
  - **Quick-Inspect Drawer** on click: jurisdiction name, FIPS, population, NCHS tier, Age-Adjusted + Crude values with `95% CI`, County vs. State vs. US strip, state rank, national percentile, `data_year`, and prominent **"View Full State/County Factbook ->"** button.

#### Surface 2: The Atlas (`/atlas`, `/atlas/[state]`, `/atlas/[state]/[county]`)
- **Atlas Directory (`/atlas`)**: Region-grouped and alphabetical directory of all `50` States + DC with population, county count, flagship health summary, and Omnibox filter.
- **State Factbooks (`/atlas/[state]` — `51` pages)**:
  - Header: State name, 2-digit FIPS, resident population, land area, county count, NCHS urban-rural population breakdown bar, inline SVG US-locator map, and **"Explore [State] on Map ->"** CTA (`/explore?state=XX`).
  - Full Wave 1 Indicator Scorecard by domain: displays State prevalence + `95% CI` (with page-level `Age-Adjusted` / `Crude` switch), US benchmark comparison strip, National Rank (`Xth highest of N_valid`), `data_year`, and per-row **"Map ->"** link (`/explore?metric=<id>&state=XX`). A `not_published` measure keeps its row, shows "No state survey estimate published" in place of the value, rank and badge, and keeps its "Map ->" link to the county view.
  - Within-State County Breakdown: Domain callouts + client-sortable/searchable directory table of every county in the state linking to `/atlas/[state]/[county]`.
- **County Factbooks (`/atlas/[state]/[county]` — `~3,144` pages)**:
  - Header: County `NAMELSAD`, State breadcrumb, 5-digit FIPS badge, resident population, land area, NCHS 6-level urban-rural classification badge, and **Inline SVG State/County Locator Map** highlighting the focal county alongside clickable `<a href="/atlas/...">` bordering counties (with cross-state neighbors styled distinctly in outline + tooltip/label).
  - Comprehensive Wave 1 Profile grouped by domain:
    - Page-level `Age-Adjusted (Default)` / `Crude` toggle switching pre-rendered values in place with zero network requests.
    - Every indicator row displays: Measure title + plain-language methodology tooltip, Prevalence + `95% CI`, **Three-Tier Benchmark Visual** (*County* point + CI bar vs. *State* marker vs. *US* marker), Within-State County Rank (`#X of N`), National Percentile, `data_year` tag, and **"Explore on Map ->"** link (`/explore?metric=<id>&state=XX&fips=XXXXX`).
  - **Neighbor & Peer Context**: Direct navigation cards for **Bordering Counties** (in-state and cross-state) and **Comparable Urban-Rural Peers** (same NCHS class within state, with documented fallback).
  - **Citation & Provenance Block**: Explicit CDC PLACES release year, BRFSS survey year(s), Census/NCHS vintages, small-area MRP modeling caveat, and one-click **"Copy Citation"** button.
    - **Citation text** (*Reviewer's Call*): `Centers for Disease Control and Prevention. PLACES: Local Data for Better Health, County Data, <release> release (BRFSS <years>). Retrieved from EpidemiAtlas, <page title>, <canonical URL>, data build <build_id>, accessed <YYYY-MM-DD>.` State pages cite BRFSS Prevalence & Trends Data in the same pattern. The access date is filled in by the browser at copy time; everything else is pre-rendered.
    - **Figures change under the same URL** when a new release is adopted. v1.0 has no versioned permalinks; the `build_id` shown in every page footer and in the citation is what lets a reader tell which figures were cited.

### 5.6 Semantic Design-Token Contract (Interface with `DESIGN.md`)
To keep technical implementation decoupled from visual styling while ensuring high craft:
- `src/styles/tokens.css` defines semantic CSS custom properties across surfaces (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--text-muted`, `--border-subtle`, `--accent-primary`), typographic roles (`--font-display`, `--font-sans`, `--font-mono`), spacing/density scales (`operate` compact vs. `read` editorial), and mandatory `font-variant-numeric: tabular-nums` utility classes for all numeric tables, tooltips, CIs, and ranks.
- `src/lib/color-scales.ts` defines named, color-vision-deficiency-safe cartographic ramps (`sequentialAdverse`, `sequentialProtective`, `divergingBenchmark`, and `missingDataFill` / hatch pattern) consumed identically by the Albers Canvas renderer, `MapLibre GL` paint expressions, and Atlas benchmark strips.
- When `/impeccable` produces `DESIGN.md`, updating `tokens.css`, `color-scales.ts`, and layout styling implements the visual identity cleanly without touching pipeline outputs or URL/data contracts.

---

### 5.7 Build, Data Versioning & Deployment (*Author's Call*)
- **Deployment runs in GitHub Actions**, not Git-connected Workers Builds: `uv run pipeline build` -> `npm run build` (Astro) -> `wrangler deploy`, with R2 tile uploads as a separate manually triggered workflow (tiles change rarely and are multi-GB).
- **Generated artifacts are gitignored**: `data/raw/`, `data/processed/`, `public/data/`, and `*.pmtiles`. CI caches `data/raw/` keyed on `pipeline/config/sources.yaml`.
- **Committed test fixture**: `fixtures/mini/` holds a tiny synthetic-but-schema-valid dataset (e.g., 2 states, ~6 counties including a VA independent city, a CT planning region, a backfilled KY county, and a missing value) in exactly the `data/processed/` + `public/data/` shapes, so Subsystem 2 and 3 tests and builds run without executing the full pipeline. The pipeline's schema tests validate both the fixture and real outputs against the same JSON Schemas in `schemas/`. The fixture also includes one measure whose state rows are `not_published`.
- **Sequencing** (*Reviewer's Call*): Subsystem 1 sets up CI for pipeline tests only. The `wrangler deploy` workflow arrives with Subsystem 2 and the tile upload workflow with Subsystem 3.

### 5.8 Accessibility (*Reviewer's Call, from the product's stated WCAG 2.1 AA / Section 508 target*)
- Every surface meets **WCAG 2.1 Level AA**. All controls, the Omnibox, the Explorer filters and the map selection are fully keyboard operable with a visible focus indicator.
- The map is never the only way to reach a value: the Explorer's ranked list and the Atlas tables are the accessible equivalents and carry the same values, CIs, years and status as the map.
- `missing` and `not_published` are distinguished from data, and from each other, by pattern and text, never by color alone. Benchmark strips and badges carry text labels.
- Text and non-text contrast meet AA in light and dark themes; motion respects `prefers-reduced-motion`.
- Automated checks (`axe`) run in CI against fixture-built pages for each surface, with zero serious or critical violations as the bar. A manual keyboard and screen-reader pass is part of each of Subsystems 2 and 3.

### 5.9 Acceptance & Verification (*Reviewer's Call*)
Each subsystem is done when the following pass, in CI where possible.
- **Subsystem 1**:
  - `uv run pipeline build` produces every artifact in Sections 5.4 A and 5.4 B from pinned sources, and a second run from the same `data/raw/` is byte-identical.
  - All outputs and `fixtures/mini/` validate against the JSON Schemas in `schemas/`.
  - Invariant tests pass on real outputs: 51 states, 3,144 counties, 32 measures; every value within `0–100` with `lo <= value <= hi`; no `missing` or `not_published` row carries a number, and none is `0`; ranks and percentiles are computed over `ok` rows only; all 187 KY/PA counties are `backfilled` with the correct earlier year on exactly the 2023-based measures; every slug is unique within its state; every neighbor and peer FIPS exists in the spine.
  - Size budgets hold: `public/data/` under 40 files and under 2 MiB gzipped.
  - `wave1_measures.yaml` records a verified BRFSS mapping or an explicit `not_published` reason for all 32 measures, and `catalog.json` records how the PLACES US row is derived.
- **Subsystem 2**: the fixture build and the full build both succeed; the deployed file count is under 4,000; no Read page requests `maplibre-gl`; Factbook island JS is under 25 KB gzipped; accessibility checks in 5.8 pass; every `/atlas` link in the sitemap resolves.
- **Subsystem 3**: Explorer budgets are measured with Playwright in Chromium at 4× CPU throttling on the CI runner: first Albers render under 1.5 s from navigation start with a warm static cache, and metric switch or filter change under 100 ms from input to painted frame, both at the median of 10 runs. URL round-trip tests cover every parameter in 5.5; accessibility checks in 5.8 pass.

---

## 6. What Is Left to the Builder

The following implementation details are intentionally left to the engineering plans and implementers, provided all contracts and performance budgets above are met:
- Specific Python internal libraries inside `pipeline/` (`polars` or `duckdb`, `pyogrio`/`geopandas`/`shapely`, `topojson` CLI or Python package) as long as everything runs reproducibly via `uv run` and `pytest` (the `tippecanoe` / `pmtiles` binary tools are needed only in Subsystem 3, with a documented CLI check there).
- Specific client-side micro-libraries (e.g., `d3-geo` + `topojson-client` + `d3-scale`, accessible combobox primitive for `Cmd+K`, lightweight table sorting/virtualization helper) keeping `/atlas` island bundles minimal (`< 25 KB` gzipped total on Factbook pages).
- In Subsystem 3: exact local R2 seeding script mechanics (`wrangler r2 object put --local` vs. remote dev bucket) and exact HTTP Cache-Control TTL values on immutable versioned tile/data URLs.
- Foundational clean typography/palette defaults in `tokens.css` prior to (or superseded by) `/impeccable` -> `DESIGN.md`.

---

## 7. Decision Record

| Decision | Made by | Section |
| :--- | :--- | :--- |
| Cloudflare Workers Static Assets + R2 hosting | Partner | 3 |
| Unified spec, three sequential subsystem plans; `DESIGN.md` slots in via token layer | Partner | 5.1, 5.6 |
| Distinctive, data-forward Hub at `/` (not utilitarian, not marketing) | Partner | 5.5 |
| Astro + React Islands architecture | Partner | 4 |
| PLACES 2025 primary + PLACES 2024 backfill with visible badge | Partner | 5.3 |
| State rows from BRFSS Prevalence & Trends (survey estimates with true CIs) | Partner | 5.3 |
| Add Disability domain (7) + All Teeth Lost -> 32 measures, 5 domains | Partner | 5.3 |
| Backfilled values included in ranks/quantiles | Author | 5.3 |
| ~~Two US benchmarks by estimate family~~ — superseded: one US benchmark, the PLACES US row | Reviewer | 5.3 |
| State rows with no BRFSS table are `not_published`, never approximated from counties | Partner (2026-12-04) | 5.3 |
| PLACES US row accepted as the benchmark on evidence: CDC publishes no statement of its derivation; its values and CIs are consistent with a direct national BRFSS estimate and differ from a county aggregate. The provenance note says so plainly | Partner (2026-12-04) | 5.3 |
| A county CDC publishes with blank values (suppressed, e.g. Loving County, Texas in the 2025 release) is `missing`, not backfilled; backfill is only for counties with no rows at all. Both modes of a county measure come from one release | Reviewer (Partner may reverse) | 5.3 |
| `jurisdictions.json` carries `namelsad` as well as `name` (six same-state pairs share a bare name), and `search-index.json` names its positional `columns` | Reviewer | 5.4 |
| `build_id` also covers the downloaded files' contents, because CDC revises releases in place under the same label | Reviewer | 5.4 |
| `coronary-heart-disease` state rows use the BRFSS "heart attack or CHD" question, which is what the PLACES measure matches (found by the Subsystem 1 source check) | Reviewer | 5.3 |
| Tile pipeline, R2 and Worker tile handler move from Subsystem 1 to Subsystem 3 | Reviewer | 5.1 |
| Ranks shown as "Xth highest of N"; comparison badge rule; no per-state pre-computed breaks | Reviewer | 5.3 |
| Metrics file carries both adjustment modes' ranks and percentiles, plus a status code; fixed jurisdiction order | Reviewer | 5.4 |
| URL parameter grammar and canonicalisation of invalid parameters | Reviewer | 5.5 |
| Citation text format; `build_id` instead of versioned permalinks | Reviewer | 5.5 |
| Accessibility requirements and per-subsystem acceptance criteria | Reviewer | 5.8, 5.9 |
| Drop KIDNEY, COREM/COREW, CERVICAL; defer ACCESS2 to Wave 2 | Author | 5.3 |
| `NAMELSAD`-based slugs; DC dual representation; CT Planning Regions | Author | 5.2 |
| GitHub Actions deploy; generated data gitignored; committed mini fixture | Author | 5.7 |

---

## 8. Revision Record — Review of 2026-12-04

The 2026-12-03 draft was reviewed against CDC's live datasets on `data.cdc.gov`. Changes are marked *Reviewer's Call* in the text, or *Partner decision, 2026-12-04* where the Partner chose.

| # | What the draft said | What was found | Change |
| :--- | :--- | :--- | :--- |
| 1 | State rows compare against a BRFSS nationwide estimate | No such row in the age-adjusted table; the crude table has medians only, and its `US` code includes territories | One US benchmark: the PLACES US row (5.3) |
| 2 | Every Wave 1 measure maps to a BRFSS state table, with `missing` as a rare fallback | 29 of 32 have a candidate mapping; Short Sleep, Blood Pressure Medication and Any Disability have none | New `not_published` status; mapping verification is Subsystem 1's first task (5.3) |
| 3 | KY and PA counties are `null` in PLACES 2025 | The rows are absent | Pipeline joins from the spine; wording corrected (5.3) |
| 4 | Ranks and percentiles are computed per adjustment mode | The runtime metrics file held one rank and one percentile, and no state-level breaks | Metrics row and header extended; jurisdiction order fixed (5.4) |
| 5 | Recolor in `<16ms`, updates in `<100ms` at `60fps`, `<100ms` TTFB | Contradictory, and not measurable as written | One budget with a stated test method (2, 5.5, 5.9) |
| 6 | Tile infrastructure is part of Subsystem 1 | Nothing uses it before the Explorer | Moved to Subsystem 3 (5.1, 5.4 C, 5.7) |
| 7 | `range` and `region` URL parameters by example only | No grammar, no rule for invalid input | Grammar and canonicalisation defined (5.5) |
| 8 | "Copy Citation" button | No citation text; figures change under a stable URL | Citation format and `build_id` (5.4, 5.5) |
| 9 | No accessibility or acceptance section | The product commits to WCAG 2.1 AA | Sections 5.8 and 5.9 added |
| 10 | "Rank X of N", badge "when 95% CI overlaps" | Rank direction ambiguous across polarities; badge rule underspecified | "Xth highest of N"; explicit badge rule and percentile formula (5.3) |

**Still open, deliberately**: which tile-serving option is primary at launch and the production domain (decided with Subsystem 3); whether to adopt PLACES 2026 when CDC publishes it.

---

## 9. Direction Note — 2026-12-07

This spec remains the approved design for v1.0 and is otherwise unchanged. These points are recorded so the open items in Section 8 are not read as still open.

- **Production domain**: `https://epidemiatlas.org`, served as a Workers custom domain. Decided ahead of Subsystem 3.
- **Deployment**: the deploy workflow runs on merges to `main` as well as by hand. Section 5.7 named GitHub Actions without fixing the trigger.
- **The Data Explorer** stays in v1.0. Its design is now [`2026-12-07-data-explorer-design.md`](./2026-12-07-data-explorer-design.md), which replaces 5.5 "Surface 1", the Subsystem 3 line of 5.9 and artifact group 5.4 C for the first Explorer: an SVG Albers map with no zoomable view, tiles or R2 bucket. For the Explorer, that document wins over this one.
- **Later work**: a question box, an MCP server for AI assistants and a small set of derived features are planned beyond this spec. Each gets its own design spec. None changes a v1.0 data contract here, and where a later document and this spec disagree about v1.0, this spec wins.
