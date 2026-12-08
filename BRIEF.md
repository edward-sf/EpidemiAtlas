# EpidemiAtlas — Product Brief

> Direction update, 2026-12-07: Section 11 lists what has changed since this brief was written.

## 1. Executive Summary

**EpidemiAtlas** is a US-based public health data explorer and jurisdiction factbook built for civic and public health practitioners. It unifies fragmented federal and state public health datasets into two tightly linked experiences:

1. **The Data Explorer**: A fast, interactive choropleth map and filtering workspace for discovering geographic patterns across states and counties one indicator at a time.
2. **The Atlas**: A structured, reference-grade **factbook** containing dedicated profile pages for each of the **50 US states + DC** and all **~3,144 counties / county equivalents**—synthesizing every tracked health indicator for a single place in one canonical, linkable view.

Together, they allow policy analysts, local health staff, and journalists to move effortlessly between *metric-first spatial discovery* (Explorer) and *place-first comprehensive profiles* (Atlas) without GIS software or statistical scripting.

---

## 2. Problem & Opportunity

Publicly funded US health data is rich and openly licensed, yet frustratingly hard to use in day-to-day practice:

- **Fragmented Portals**: Answering basic questions—either *"Where is asthma highest in my state?"* or *"Give me a complete chronic disease profile of my county"*—requires jumping between CDC PLACES, CDC WONDER, BRFSS, Census ACS, County Health Rankings, and state dashboards, each with different schemas, vintages, and query interfaces.
- **Dated, High-Friction UX**: Legacy federal tools rely on multi-step query builders, sluggish ArcGIS wrappers, or raw CSV downloads that slow down both spatial exploration and quick local fact-checking.
- **Buried Epidemiological Context**: Critical distinctions—such as age-adjusted vs. crude prevalence, confidence intervals, modeled estimates vs. vital registries, and suppressed small counts—are often hidden in footnotes or PDFs, creating citation risks for journalists and analysts.

### Product Thesis

EpidemiAtlas differentiates through **speed, unified ergonomics, and dual-mode clarity**: harmonizing authoritative US datasets onto a standardized State + County FIPS spine and serving them through both an instantaneous interactive **Explorer** and a clean, citable **Atlas** factbook.

---

## 3. Target Audience (V1)

**Primary Audience**: Civic and public health practitioners who need trustworthy spatial and local health evidence fast, without dedicated GIS or biostatistics tooling.

| Persona | Core Jobs-to-Be-Done | How Explorer + Atlas Serve Them |
| :--- | :--- | :--- |
| **Local Public Health Staff & Planners** | Build Community Health Assessments (CHAs), grant narratives, and county board briefings; benchmark local burdens against peer counties and state/US norms. | **Atlas** provides a ready-made, multi-metric county factbook with state/US benchmarks; **Explorer** shows spatial context across neighboring counties. |
| **Policy Analysts & Legislative Staff** | Identify high-burden regions across a state to target preventative funding, mobile clinics, or legislative interventions. | **Explorer** enables instant state-scoped filtering and percentile ranking; **Atlas** provides deeper state and county scorecards for briefings. |
| **Health & Data Journalists** | Spot geographic disparities on deadline, verify exact county figures and confidence bounds, and cite provenance accurately. | **Explorer** surfaces regional patterns visually; **Atlas** acts as a fast, linkable reference sheet for every jurisdiction on beat. |

### Explicit Non-Goals for V1

- **Not a replacement for R, SAS, Stata, or QGIS**: EpidemiAtlas focuses on rapid visual exploration, jurisdiction benchmarking, and reference profiles rather than custom regression modeling or custom shapefile uploads.
- **Not consumer medical advice**: Content frames population-level prevalence and risk factors, not individual clinical guidance.

---

## 4. V1 Product Scope & Architecture

### 4.1 Geographic Scope

- **50 US States + District of Columbia (51 state-level units)** and their **~3,144 Counties / County Equivalents** (including Louisiana parishes, Alaska boroughs/census areas, Virginia independent cities, and DC treated consistently at both state and county-equivalent levels).
- **US Territories**: Excluded in V1 to keep dataset coverage, denominators, and national map layouts strictly uniform.
- **Future Spatial Extensibility**: All records key off standard Census GEOID / 5-digit FIPS codes so sub-county layers (Census Tract, ZCTA) or metro areas (CBSA) can be added in later versions without re-architecting the data model.

### 4.2 Surface 1: The Data Explorer (Metric-First Spatial Discovery)

An interactive mapping workspace optimized for exploring a health indicator across geographies:

1. **Dual-View Interactive Choropleth Map**:
   - **Thematic Overview Mode (Default — Albers USA Equal-Area)**: Displays all 50 states + DC (with standardized Alaska and Hawaii insets) in a single, area-honest viewport—optimized for nationwide pattern scanning, cross-state comparison, and clean one-frame exports.
   - **Geographic Context Mode (Toggle & Deep-Zoom Handoff — Vector Basemap)**: Switches seamlessly (via explicit toggle or deep state/county zoom) to a WebGL vector basemap (`MapLibre GL` + `PMTiles`) with label sandwiching (cities, county labels, water bodies, and subtle road network) so users can orient *where population centers sit* inside states and counties—while laying the tile foundation for V2 sub-county Census Tracts.
   - **Shared View State**: Both map modes stay strictly synchronized on the active indicator, color scale/binning, selected FIPS, and hover readouts (jurisdiction name, population, metric value, 95% CI, and national/state percentile).
2. **Fast Metric Search & Switcher**: Keyboard-accessible command search (`Cmd/Ctrl + K`) and structured domain taxonomy (*Chronic Conditions*, *Health Behaviors*, *Preventive Care*) that updates map fills, legends, and distributions in under 100ms.
3. **Geographic & Threshold Filtering**: Filter to a specific state (or Census region), urban/rural classification, or prevalence range/quantile (e.g., isolate top-decile counties).
4. **Quick-Inspect Drawer & Factbook Handoff**: Clicking a state or county opens a compact inspector comparing the selected indicator against state/US benchmarks alongside peer rankings—with a prominent **"View Full State/County Factbook ->"** action linking directly into The Atlas.

### 4.3 Surface 2: The Atlas (Place-First Jurisdiction Factbook)

A dedicated, reference-oriented directory and profile section containing canonical pages for every state (+ DC) and every county:

1. **Atlas Directory & Omnibox Jump (`/atlas`)**:
   - Browse alphabetically/regionally across the 50 states + DC, or type-ahead search directly to any state or county by name or 5-digit FIPS code.
2. **State Factbook Pages (51 pages — `/atlas/[state]`)**:
   - **Jurisdiction Header**: Population, land area, county count, urban-rural breakdown, and a lightweight SVG state locator graphic.
   - **Full Indicator Scorecard**: Every tracked metric grouped by domain, showing state prevalence vs. US benchmark and national state rank (`1–51`).
   - **Within-State County Breakdown**: Summary of highest/lowest-burden counties and a sortable, searchable directory table of all counties in the state linking to their respective County Factbook pages.
3. **County Factbook Pages (~3,144 pages — `/atlas/[state]/[county]`)**:
   - **Jurisdiction Overview**: County name, state, 5-digit FIPS, population, NCHS urban-rural classification, and a lightweight, pre-rendered SVG locator map highlighting the county within its state alongside clickable bordering neighbors (avoiding heavy WebGL overhead on reference pages).
   - **Comprehensive Health Profile**: Every tracked indicator organized by category, displaying:
     - **Age-Adjusted** (default for fair cross-place comparison) and **Crude** prevalence (for local caseload sizing), plus 95% confidence intervals.
     - **Three-Tier Benchmark Visual**: *County* vs. *State* vs. *US* comparison strip, within-state county rank, and national percentile.
   - **Neighbor & Peer Context**: Quick navigation to bordering counties and urban-rurally comparable peer counties within the state.
   - **Citation & Provenance Block**: Explicit data vintage (year), source agency, estimation methodology notes (e.g., CDC PLACES small-area MRP modeling), and ready-to-cite attribution.
4. **Bidirectional Explorer <-> Atlas Linking**:
   - Clicking any indicator row inside a State or County Factbook opens **The Data Explorer** pre-loaded with that metric and scoped/focused on that jurisdiction.

---

## 5. Functional UX & Data Integrity Principles

*(Visual identity, typography, color tokens, and theming will be established separately in a dedicated `/impeccable` design session and captured in `DESIGN.md`.)*

1. **Speed as a Core Trust Signal**: Both Explorer map interactions and Atlas factbook page loads must feel immediate. Datasets should be pre-harmonized and pre-indexed ahead of runtime rather than fetched live from slow upstream federal APIs.
2. **Mode-Appropriate Ergonomics**:
   - **The Explorer** optimizes for *interactive operation*: maximum map breathing room, compact controls, fast filtering, and instant visual feedback.
   - **The Atlas** optimizes for *structured reading and reference*: scannable typographic hierarchy, clear tabular benchmarks, stable deep-linkable URLs, and effortless skimming across dozens of indicators.
3. **Perceptually Honest Cartography**:
   - Choropleth ramps must be perceptually uniform and accessible across color-vision deficiencies; diverging scales are reserved strictly for views anchored to a meaningful midpoint (such as +/- deviation from the US or state median).
   - Missing or suppressed values must receive a distinct neutral treatment—never visually conflated with zero or low prevalence.
4. **Rigor Without Jargon Friction**: Preserve epidemiological nuance (age-adjustment, confidence intervals, data vintage, modeled vs. observed counts) while explaining terms via concise plain-language tooltips.

---

## 6. Early Data Roadmap

Both the Explorer and the Atlas Factbooks expand together across waves ordered by **practitioner workflow value** and **data harmonization complexity**:

### Wave 1 (V1 Launch) — Chronic Diseases, Health Behaviors & Preventive Care
- **Primary Sources**: CDC PLACES (BRFSS-modeled estimates) + US Census Population & FIPS Spine (including NCHS Urban-Rural Classification).
- **Indicators**: Diagnosed diabetes, adult obesity, current asthma, COPD, coronary heart disease, high blood pressure, depression, stroke; smoking, binge drinking, physical inactivity, short sleep duration; routine checkups, dental visits, and core preventive screenings.
- **Why First**: Uniform coverage across the 50 states + DC and ~3,144 counties, cohesive crude and age-adjusted schema with 95% CIs, minimal county-level suppression, and immediate utility for Community Health Assessments—giving every Atlas Factbook page a rich, complete profile on day one.

### Wave 2 (Early Fast-Follow) — Social Determinants, Demographics & Care Access
- **Primary Sources**: US Census American Community Survey (ACS 5-Year), CDC/ATSDR Social Vulnerability Index (SVI), HRSA / County Health Rankings access metrics.
- **Indicators**: Uninsured rate, poverty rate, median household income, educational attainment, housing cost burden, age/race/ethnicity demographics, broadband/vehicle access, primary care and mental health provider ratios.
- **Why Second**: Enriches Atlas Factbook pages with essential socioeconomic context alongside chronic disease rates, shares Wave 1's annual county FIPS cadence, and unlocks cross-factor exploration in the Explorer.

### Wave 3 — Vital Statistics, Mortality & Maternal/Child Health
- **Primary Sources**: CDC WONDER / NCHS Mortality & Natality (NVSS).
- **Indicators**: Life expectancy, all-cause and cause-specific mortality (heart disease, cancer, drug overdose, injury), infant mortality, low birthweight, teen birth rates.
- **Why Third**: Connects upstream behaviors (Wave 1) and social determinants (Wave 2) to hard health outcomes. Sequenced third because vital statistics introduce small-count privacy suppression (<10 events) and multi-year pooled rates requiring dedicated UX patterns in both the Explorer and County Factbooks.

### Wave 4 — Environmental Exposures & Built Environment
- **Primary Sources**: CDC National Environmental Public Health Tracking Network, EPA (AQS / EJScreen), USDA Food Environment Atlas.
- **Indicators**: Fine particulate matter (PM2.5) and ozone days, extreme heat days, drinking water violations, food insecurity, low access to healthy food, park/walkability metrics.
- **Why Fourth**: Links physical environment to respiratory and cardiometabolic outcomes; requires upstream spatial aggregation from monitors, watersheds, or tracts to county FIPS.

### Wave 5 — Infectious Diseases & High-Frequency Surveillance
- **Primary Sources**: NCHHSTP AtlasPlus (HIV, STIs, Viral Hepatitis, TB), CDC NNDSS, CDC Respiratory Virus & Wastewater Surveillance (Flu, COVID-19, RSV).
- **Why Fifth**: Transitions from annual cross-sectional snapshots (Waves 1–4) to weekly/seasonal time-series pipelines, reporting lags, and non-county catchment geometries.

---

## 7. Capability Roadmap Beyond V1

- **V1.0 — Dual-View Explorer + State & County Atlas**: Dual-View Explorer (Albers USA thematic view + contextual vector basemap), 51 State/DC Factbook pages + ~3,144 County Factbook pages with lightweight SVG locator maps, fast global search across metrics and places, and Wave 1 indicators.
- **V1.1 — Sharing, Exports & Print-Ready Factbooks**: Deep-linked Explorer URLs, print/PDF-friendly Atlas Factbook layouts for briefings, PNG/SVG map export, and CSV data downloads.
- **V1.2 — Cross-Factor Comparison (paired with Wave 2 Data)**: Bivariate choropleth mode + X/Y correlation scatterplots in the Explorer, and side-by-side multi-county comparison views in the Atlas.
- **V2.0 — Temporal Playback & Sub-County Zoom**: Multi-year trend sparklines on Atlas Factbook pages, historical time slider in the Explorer, and Census Tract / ZCTA drill-down powered by V1's Geographic Context vector-tile engine.

---

## 8. V1 Success Criteria

- **Responsiveness**: Explorer initial render in `< 1.5s`, metric/filter updates across ~3,144 counties in `< 100ms` at `60fps`; Atlas Factbook pages load near-instantly as pre-rendered or lightweight data views.
- **Time-to-Insight**:
  - *Metric-first*: Locate an indicator, filter to a state, and identify top-burden counties in `< 30 seconds`.
  - *Place-first*: Search any US county, land on its Atlas Factbook page, review its full chronic disease profile against state/US norms, and verify data citations in `< 15 seconds`.
- **Provenance Completeness**: 100% of Explorer views and Atlas Factbook pages surface clear source attribution, release/data year, age-adjustment status, and methodology caveats.

---

## 9. Key Risks & Design Mitigations

| Risk | Impact | Design Mitigation |
| :--- | :--- | :--- |
| **Misinterpreting Modeled Estimates** | Users may mistake CDC PLACES small-area modeled prevalence for clinical registries or exact case counts. | Surface concise "Modeled Estimate (BRFSS)" indicators with plain-language methodology notes in both the Explorer and Atlas Factbook footers. |
| **Land-Area Visual Bias in Explorer** | Geographically large, sparsely populated counties visually dominate choropleth maps over compact urban counties. | Pair the Explorer map with synced ranked lists/histograms and display population on hover; Atlas State Factbooks give every county equal tabular prominence. |
| **Cross-Dataset Vintage Drift** | As Wave 2+ sources are added, indicator years won't always align on a County Factbook page (e.g., 2024 PLACES vs. 5-year ACS). | Display explicit data-year labels per indicator/section rather than implying a single page-wide data year. |

---

## 10. Next Phases

With V1 product scope, audience, data sequencing, and cartographic strategy locked, work proceeds in two dedicated tracks:

1. **Visual & Interaction Design (`/impeccable` -> `DESIGN.md`)**: Establish the visual direction, typography, accessible choropleth color tokens, light/dark theming, Dual-View transition choreography, and page layouts across both **The Explorer** (`Operate` surface) and **The Atlas Factbooks** (`Read` surface).
2. **Technical Architecture & Implementation Plan (`/plan`)**: Define the application framework, pre-harmonized data ingestion pipeline (CDC PLACES + US Census 50-state/DC FIPS spine), dual geometry pipeline (`TopoJSON` for Albers + `PMTiles` for the contextual basemap + static SVG locators), and routing/build strategy for the ~3,195 Atlas Factbook pages.

---

## 11. Direction Update (2026-12-07)

This brief is kept as written. Four things have changed since.

1. **A third way in.** Beside the Explorer (measure first) and the Atlas (place first), a question box, Ask, answers from the product's data and CDC's methodology documents. An MCP server offers the same lookups to AI assistants. This adds a fourth audience to Section 3: people working through an assistant, who need the figures to arrive with their caveats.
2. **Derived features.** Similar counties, honest comparisons between places, and a described map view turned into an Explorer address. Each is labeled `Computed by EpidemiAtlas`, is computed ahead of time where possible, and ships with a public measurement of how well it works. Predictions, causal explanations, a single health score and filled-in missing values stay out.
3. **The Explorer is built first.** Its design is `docs/specs/2026-12-07-data-explorer-design.md`: an Albers map with a state scope and two filters. The zoomable street-level view, region scope, the diverging scale and the histogram are deferred.
4. **Name and address.** The name EpidemiAtlas was reviewed and kept. The site is published at `https://epidemiatlas.org`.

Sections 7 and 10 predate this. Section 7 still describes the map and export work only, and both tracks in Section 10 are complete for the pipeline, the Hub and the Atlas.
