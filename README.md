# EpidemiAtlas

**EpidemiAtlas** is a US-based public health data explorer and jurisdiction factbook built for civic and public health practitioners—policy analysts, local health department staff, and journalists. It unifies fragmented federal and state public health datasets onto a single standardized State + County FIPS spine, making spatial discovery and local health benchmarking instantaneous without GIS software or statistical scripting.

---

## Product Architecture

EpidemiAtlas pairs two bidirectionally linked surfaces:

1. **The Data Explorer *(Metric-First Spatial Discovery)***
   - **Dual-View Choropleth Engine**: Defaults to an area-honest **Albers USA Thematic View** (all 50 states + DC with Alaska and Hawaii insets) and toggles or deep-zooms seamlessly into a **Geographic Context View** (`MapLibre GL` + `PMTiles` vector basemap with city, county, road, and water context).
   - **Sub-100ms Exploration**: Keyboard-driven metric switcher (`Cmd/Ctrl + K`), structured domain taxonomy, state and quantile filtering, and quick-inspect comparison drawers.

2. **The Atlas *(Place-First Jurisdiction Factbook)***
   - **Canonical Profiles**: Dedicated, linkable reference pages for all **50 US states + DC (51 pages)** and **~3,144 counties / county equivalents**.
   - **Complete Local Context**: Synthesizes every tracked indicator for a jurisdiction with **Age-Adjusted** and **Crude** prevalence, 95% confidence intervals, three-tier benchmarks (*County* vs. *State* vs. *US*), lightweight SVG locator maps with clickable bordering counties, and ready-to-cite source provenance.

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

EpidemiAtlas is building toward **v1.0**. The first leg, the offline data pipeline, is in this repository; the website is not built yet.

- **[Product Brief (`BRIEF.md`)](./BRIEF.md)**: Full product vision, target personas, V1 scope, Dual-View cartographic principles, sequenced data & capability roadmaps, and risk mitigations.
- **[v1.0 Design Spec](./docs/specs/2026-12-03-epidemiatlas-v1-design.md)**: Architecture, data rules and file contracts for the release.
- **[Leg 1 Plan](./docs/plans/2026-12-04-v1-leg1-data-geometry-pipeline.md)**: The task-by-task plan the pipeline was built from.

---

## Data pipeline

A Python pipeline turns pinned CDC and Census downloads into every data file the site will use. It needs [uv](https://docs.astral.sh/uv/) and nothing else: no database, no cloud account.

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

## License

Licensed under the [GNU General Public License v3.0](./LICENSE).
