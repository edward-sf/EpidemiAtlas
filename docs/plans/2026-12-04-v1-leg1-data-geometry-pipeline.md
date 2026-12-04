# EpidemiAtlas v1.0 Leg 1 — Data & Geometry Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the offline Python pipeline that turns pinned CDC and Census downloads into every build-only and runtime data artifact the web app will consume, plus a committed synthetic fixture.

**Architecture:** One `uv`-managed Python package, `pipeline/`, run as `uv run pipeline <command>`. Loaders turn raw files into two polars tables (a jurisdiction spine and a long observations table); pure functions add ranks, percentiles, breaks and context; emitters write deterministic JSON validated against JSON Schemas. The same `build` command runs on real downloads (`data/raw/`) and on tiny synthetic inputs (`tests/raw_mini/`), whose output is the committed fixture `fixtures/mini/`.

**Tech Stack:** Python 3.12, uv, polars, numpy, httpx, geopandas + shapely + pyogrio, `topojson` (Python), jsonschema, PyYAML, pytest, ruff, GitHub Actions.

**Spec:** `docs/specs/2026-12-03-epidemiatlas-v1-design.md` — this plan implements Subsystem 1 (Sections 5.1, 5.2, 5.3, 5.4 A and B, 5.7, and the Subsystem 1 bullets of 5.9). Read those sections before starting any task.

## Global Constraints

- Python `>=3.12`; every command runs through `uv run`. The system `python3` is 3.9 and must not be used.
- One boundary download serves everything: `cb_2023_us_county_5m`. State shapes are made by dissolving its counties (so borders share arcs), and land area is its `ALAND` field, the same Census figure the Gazetteer republishes. The spec's separate state boundary and Gazetteer files are not downloaded in this leg; the `500k` files arrive with the tile pipeline in Subsystem 3.
- This leg needs no Cloudflare account, no `tippecanoe`, no Node. Tiles, R2 and the Worker are Subsystem 3.
- The default test run (`uv run pytest`) is offline. Tests that hit `data.cdc.gov` are marked `live`; tests that need a full real build are marked `real`. `pyproject.toml` sets `addopts = "-m 'not live and not real'"`.
- No release year, dataset ID or URL appears in `pipeline/*.py` or in tests other than through `sources.yaml`. (Synthetic data years inside `tools/make_raw_mini.py` are data, not release labels.)
- Outputs are byte-deterministic: no timestamps, no absolute paths, no dict-order dependence. All JSON is written by one function, `write_json`, as UTF-8, `separators=(",", ":")`, `ensure_ascii=False`, one trailing newline.
- Prevalence values, CI bounds and US benchmarks are stored to 1 decimal place, exactly as published. Quantile breaks and summary stats are rounded to 2.
- A row whose status is `missing` or `not_published` carries `null` for every numeric field. `0` is never used as a stand-in.
- Status codes: `ok` = 0, `missing` = 1, `not_published` = 2. Adjustment-mode keys: `aa` (age-adjusted), `cr` (crude).
- Jurisdiction index order: the 51 states sorted by `state_fips`, then counties sorted by `fips`.
- `data/raw/`, `data/processed/`, `public/data/` and `*.pmtiles` are gitignored. `fixtures/mini/` and `tests/raw_mini/` are committed.
- Size budget for real output: `public/data/` under 40 files and under 2 MiB gzipped in total.
- Commit after every task with a conventional-commit message (`feat:`, `test:`, `ci:`, `docs:`).
- Three places tell you to **stop and report to the Partner** instead of continuing: Task 2 (more than five `not_published` measures; US row unsuitable or undocumented; NCHS file uses legacy Connecticut codes). Honour them.

## Review Focus

These are inputs the spec implies but does not spell out. Each has a test in the task named.

1. **Upstream column renamed or missing** (CDC changes a CSV header): the build fails with `SourceFormatError` naming the file and the column, not a bare `KeyError`. → Task 6, Task 7.
2. **Interrupted or error-page download**: `fetch` never leaves a partial file under its final name, and a non-200 response raises. → Task 3.
3. **Impossible upstream numbers** (value outside 0–100, or `lo > value`, or `value > hi`): the build fails naming the FIPS and measure. → Task 6.
4. **Duplicate upstream rows** for one (location, measure, type): the build fails rather than silently keeping one. → Task 6, Task 7.
5. **Stale output from an earlier build** (a measure removed from config leaves `metrics/old.json` behind): `build` empties the output folders it owns before writing. → Task 14.

## File Structure

```
pyproject.toml                      project "epidemiatlas-pipeline"; script entry `pipeline = "pipeline.cli:main"`
pipeline/
  cli.py                            argparse commands: verify-sources, fetch, build
  errors.py                         ConfigError, SourceFormatError, DataIntegrityError
  model.py                          column lists, status codes, shared constants
  config.py                         load_config → Config dataclasses
  config/sources.yaml               every URL, dataset ID, release label, filename
  config/wave1_measures.yaml        5 domains, 32 measures, BRFSS mapping
  config/source_verification.json   written by verify-sources; committed
  verify.py                         live source verification (Task 2)
  fetch.py                          downloads + manifest
  slugs.py                          slugify
  spine.py                          jurisdiction spine
  places.py                         county observations, backfill, US row
  brfss.py                          state observations, fallback years
  stats.py                          ranks, percentiles, badge, breaks, summary
  context.py                        neighbors, peers
  geo/albers_usa.py                 composite projection
  geo/topo.py                       national TopoJSON + bounds
  geo/locators.py                   SVG path data
  jsonio.py                         write_json, build_id
  emit_public.py                    catalog, search-index, jurisdictions, metrics
  emit_processed.py                 states/*.json, counties/*.json
  build.py                          orchestration
schemas/                            7 JSON Schemas (draft 2020-12)
tools/make_raw_mini.py              generates tests/raw_mini/
tests/raw_mini/                     synthetic raw inputs (committed)
tests/                              one test file per module
fixtures/mini/                      committed build output of tests/raw_mini/
.github/workflows/pipeline.yml
```

**Shared tables** (defined in `pipeline/model.py`, used by every task):

- **Spine** — polars DataFrame in jurisdiction index order, columns `SPINE_COLUMNS = ["idx", "fips", "level", "name", "namelsad", "state_fips", "state_abbr", "state_name", "slug", "state_slug", "pop", "land_area_sqmi", "nchs", "census_region", "census_division"]`. `level` is `"state"` or `"county"`. `fips` is 2 or 5 characters. For a state row `name == namelsad == state_name`, `slug == state_slug`, `nchs` is null. `census_region` is one of `northeast`, `midwest`, `south`, `west`.
- **Observations** — polars DataFrame, exactly one row per `(fips, measure_id, adj)`, columns `OBS_COLUMNS = ["fips", "measure_id", "adj", "value", "lo", "hi", "data_year", "backfilled", "status"]`. `measure_id` is the URL slug (`diabetes`), `adj` is `"aa"` or `"cr"`, `status` is the string `ok` / `missing` / `not_published`.

---

### Task 1: Project scaffold and configuration

**Status:** Done — issue #1

**Files:**
- Create: `pyproject.toml`, `pipeline/__init__.py`, `pipeline/errors.py`, `pipeline/model.py`, `pipeline/config.py`, `pipeline/config/sources.yaml`, `pipeline/config/wave1_measures.yaml`, `pipeline/cli.py`
- Modify: `.gitignore` (append `data/raw/`, `data/processed/`, `public/data/`, `*.pmtiles`; confirm nothing ignores `fixtures/` or `tests/raw_mini/`)
- Test: `tests/test_config.py`

**Interfaces:**
- Produces:
  - `pipeline.errors`: `ConfigError`, `SourceFormatError`, `DataIntegrityError` (all subclass `Exception`).
  - `pipeline.model`: `SPINE_COLUMNS`, `OBS_COLUMNS`, `ADJ = ("aa", "cr")`, `STATUS_CODE = {"ok": 0, "missing": 1, "not_published": 2}`.
  - `pipeline.config`:
    ```python
    @dataclass(frozen=True)
    class BrfssMapping: question_ids: tuple[str, ...]; response_id: str
    @dataclass(frozen=True)
    class Measure:
        id: str; places_measure_id: str; name: str; short_name: str; domain: str
        unit: str; polarity: str; default_flagship: bool; description: str
        methodology_note: str; synonyms: tuple[str, ...]
        brfss: BrfssMapping | None; not_published_reason: str | None
    @dataclass(frozen=True)
    class Domain: id: str; name: str
    @dataclass(frozen=True)
    class Config:
        sources: dict          # parsed sources.yaml, unchanged
        domains: tuple[Domain, ...]; measures: tuple[Measure, ...]
        config_hash: str       # sha256 over the bytes of both YAML files, hex
    DEFAULT_SOURCES = Path("pipeline/config/sources.yaml")
    DEFAULT_MEASURES = Path("pipeline/config/wave1_measures.yaml")
    def load_config(sources_path: Path = DEFAULT_SOURCES, measures_path: Path = DEFAULT_MEASURES) -> Config
    ```
  - `Config.measures` order is the catalog order used everywhere (the table below, top to bottom).

`sources.yaml` content (fill exactly; the three empty groups are completed in Task 2):

```yaml
synthetic: false
socrata_base: https://data.cdc.gov
places:
  primary:  {label: "2025", dataset_id: swc5-untb, filename: places_primary.csv}
  backfill: {label: "2024", dataset_id: fu4u-a9bh, filename: places_backfill.csv}
  us_location_id: "59"
  us_row_derivation: ""
  us_row_derivation_url: ""
brfss:
  crude:        {dataset_id: dttw-5yxu, filename: brfss_crude.csv}
  age_adjusted: {dataset_id: d2rk-yvas, filename: brfss_age_adjusted.csv}
  years: [2021, 2022, 2023]
  max_fallback_years: 2
boundaries:
  label: "2023"
  url: https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_5m.zip
  filename: cb_2023_us_county_5m.zip
popest:
  label: "Vintage 2023"
  year: 2023
  url: https://www2.census.gov/programs-surveys/popest/datasets/2020-2023/counties/totals/co-est2023-alldata.csv
  filename: co-est2023-alldata.csv
adjacency:
  label: "2023"
  url: https://www2.census.gov/geo/docs/reference/county_adjacency/county_adjacency2023.txt
  filename: county_adjacency2023.txt
nchs: {label: "2023", url: "", filename: "", fips_column: "", code_column: ""}
```

`wave1_measures.yaml`: domains `chronic_conditions` (Chronic Conditions), `health_behaviors` (Health Behaviors), `preventive_care` (Preventive Care), `health_status` (General Health Status), `disability` (Disability), then these 32 measures in this order. Polarity is `protective` for the six `preventive_care` measures and `adverse` for the rest. `default_flagship: true` for `diabetes`, `obesity`, `smoking`, `routine-checkup`. `unit: "%"`. Write `name`, `short_name`, `description`, `methodology_note` and `synonyms` from CDC's PLACES measure definitions in plain language; `high-blood-pressure` must list the synonym `hypertension`.

| id | PLACES id | domain | BRFSS question ids | BRFSS response id |
| :--- | :--- | :--- | :--- | :--- |
| `diabetes` | `DIABETES` | chronic_conditions | `DIABETE4` | `RESP046` |
| `obesity` | `OBESITY` | chronic_conditions | `_BMI5CAT` | `RESP039` |
| `asthma` | `CASTHMA` | chronic_conditions | `_CASTHM1` | `RESP046` |
| `copd` | `COPD` | chronic_conditions | `CHCCOPD3` | `RESP046` |
| `coronary-heart-disease` | `CHD` | chronic_conditions | `_MICHD` (corrected in Task 2: PLACES counts heart attack or CHD) | `RESP203` |
| `high-blood-pressure` | `BPHIGH` | chronic_conditions | `_RFHYPE6` | `RESP046` |
| `high-cholesterol` | `HIGHCHOL` | chronic_conditions | `_RFCHOL3` | `RESP046` |
| `depression` | `DEPRESSION` | chronic_conditions | `ADDEPEV3` | `RESP046` |
| `stroke` | `STROKE` | chronic_conditions | `CVDSTRK3` | `RESP046` |
| `cancer` | `CANCER` | chronic_conditions | `CHCOCNC1`, `CHCOCNCR` | `RESP046` |
| `arthritis` | `ARTHRITIS` | chronic_conditions | `_DRDXAR2`, `_DRDXAR3` | `RESP046` |
| `all-teeth-lost` | `TEETHLOST` | chronic_conditions | `_ALTETH3` | `RESP046` |
| `smoking` | `CSMOKING` | health_behaviors | `_RFSMOK3` | `RESP046` |
| `binge-drinking` | `BINGE` | health_behaviors | `_RFBING6`, `_RFBING5` | `RESP046` |
| `physical-inactivity` | `LPA` | health_behaviors | `_TOTINDA` | `RESP054` |
| `short-sleep` | `SLEEP` | health_behaviors | — not_published: "BRFSS Prevalence & Trends publishes no state table for short sleep duration." | |
| `routine-checkup` | `CHECKUP` | preventive_care | `CHECKUP1` | `RESP063` |
| `dental-visit` | `DENTAL` | preventive_care | `_DENVST3` | `RESP046` |
| `cholesterol-screening` | `CHOLSCREEN` | preventive_care | `_CHOLCH3` | `RESP072` |
| `colorectal-screening` | `COLON_SCREEN` | preventive_care | `_CRCREC2` | `RESP227` |
| `mammography` | `MAMMOUSE` | preventive_care | `_MAM5023` | `RESP186` |
| `bp-medication` | `BPMED` | preventive_care | — not_published: "BRFSS Prevalence & Trends publishes no state table for blood pressure medication use." | |
| `fair-poor-health` | `GHLTH` | health_status | `_RFHLTH` | `RESP062` |
| `frequent-mental-distress` | `MHLTH` | health_status | `_MENT14D` | `RESP224` |
| `frequent-physical-distress` | `PHLTH` | health_status | `_PHYS14D` | `RESP221` |
| `any-disability` | `DISABILITY` | disability | — not_published: "BRFSS Prevalence & Trends publishes the six disability types but no combined figure." | |
| `mobility-disability` | `MOBILITY` | disability | `DIFFWALK` | `RESP046` |
| `cognitive-disability` | `COGNITION` | disability | `DECIDE` | `RESP046` |
| `hearing-disability` | `HEARING` | disability | `DEAF` | `RESP046` |
| `vision-disability` | `VISION` | disability | `BLIND` | `RESP046` |
| `self-care-disability` | `SELFCARE` | disability | `DIFFDRES` | `RESP046` |
| `independent-living-disability` | `INDEPLIVE` | disability | `DIFFALON` | `RESP046` |

These IDs were read from the live BRFSS tables on 2026-12-04. Several questions change ID between years, which is why `question_ids` is a list. Task 2 verifies every row.

- [x] **Step 1: Write the failing tests**

```python
from collections import Counter
from pipeline.config import load_config


def test_measure_catalog_shape():
    cfg = load_config()
    assert len(cfg.measures) == 32
    assert [d.id for d in cfg.domains] == [
        "chronic_conditions",
        "health_behaviors",
        "preventive_care",
        "health_status",
        "disability",
    ]
    assert Counter(m.domain for m in cfg.measures) == {
        "chronic_conditions": 12,
        "health_behaviors": 4,
        "preventive_care": 6,
        "health_status": 3,
        "disability": 7,
    }
    assert cfg.measures[0].id == "diabetes" and cfg.measures[0].places_measure_id == "DIABETES"
    assert len({m.id for m in cfg.measures}) == 32 and len({m.places_measure_id for m in cfg.measures}) == 32


def test_polarity_flagship_and_mapping():
    cfg = load_config()
    by_id = {m.id: m for m in cfg.measures}
    assert {m.id for m in cfg.measures if m.polarity == "protective"} == {
        "routine-checkup",
        "dental-visit",
        "cholesterol-screening",
        "colorectal-screening",
        "mammography",
        "bp-medication",
    }
    assert {m.id for m in cfg.measures if m.default_flagship} == {
        "diabetes",
        "obesity",
        "smoking",
        "routine-checkup",
    }
    assert {m.id for m in cfg.measures if m.brfss is None} == {
        "short-sleep",
        "bp-medication",
        "any-disability",
    }
    assert all(m.not_published_reason for m in cfg.measures if m.brfss is None)
    assert by_id["cancer"].brfss.question_ids == ("CHCOCNC1", "CHCOCNCR")
    assert by_id["physical-inactivity"].brfss.response_id == "RESP054"
    assert "hypertension" in by_id["high-blood-pressure"].synonyms


def test_config_hash_changes_with_content(tmp_path):
    cfg = load_config()
    alt = tmp_path / "sources.yaml"
    alt.write_text(open("pipeline/config/sources.yaml").read() + "\n# x\n")
    assert len(cfg.config_hash) == 64 and load_config(sources_path=alt).config_hash != cfg.config_hash


def test_invalid_measure_rejected(tmp_path):
    # a measure with polarity "good", or with both a brfss mapping and a not_published reason,
    # or a domain not in the domains list, raises ConfigError naming the measure id
    ...  # write one parametrised test covering those three cases
```

- [x] **Step 2: Run `uv run pytest tests/test_config.py -v`** — expected: FAIL, `pipeline` not importable.
- [x] **Step 3: Create `pyproject.toml`** (dependencies: `polars`, `numpy`, `httpx`, `pyyaml`, `geopandas`, `shapely`, `pyogrio`, `topojson`, `jsonschema`; dev group: `pytest`, `ruff`; markers `live` and `real`; the `addopts` from Global Constraints), run `uv sync`, then write the two YAML files, `errors.py`, `model.py`, `config.py`, and a `cli.py` whose `main()` parses subcommands `verify-sources`, `fetch`, `build` and prints "not implemented" for each.
- [x] **Step 4: Run `uv run pytest tests/test_config.py -v` and `uv run ruff check`** — expected: all pass.
- [x] **Step 5: Commit** — `git add -A && git commit -m "feat: scaffold pipeline package and Wave 1 configuration"` (include `uv.lock`).

---

### Task 2: Source verification gate

**Status:** Done — issue #2

This is the spec's required first check (Section 5.3). It needs the network. Nothing after it may start until it passes.

**Files:**
- Create: `pipeline/verify.py`, `pipeline/config/source_verification.json`
- Modify: `pipeline/cli.py`, `pipeline/config/sources.yaml`, possibly `pipeline/config/wave1_measures.yaml`
- Test: `tests/test_verify.py`

**Interfaces:**
- Consumes: `Config` from Task 1.
- Produces:
  ```python
  def weighted_state_means(rows: list[dict]) -> dict[str, float]
      # rows: {"stateabbr", "data_value", "totalpop18plus"}; mean weighted by totalpop18plus; rows with no value skipped
  def agreement(brfss_by_state: dict[str, float], county_mean_by_state: dict[str, float]) -> dict
      # {"n_states": int, "median_abs_diff": float}; states present in both only
  def verdict(n_states_cr: int, n_states_aa: int, median_abs_diff: float) -> str
      # "verified" if n_states_cr >= 49 and n_states_aa >= 45 and median_abs_diff <= 2.0 else "failed"
      # (age-adjusted bar lowered in Task 2: CDC withholds single states with thin samples, e.g. Nevada for stroke)
  def run(cfg: Config) -> dict     # live; returns the report written to source_verification.json
  ```
- `uv run pipeline verify-sources` calls `run`, prints one line per measure, writes the report, exits 1 if any mapped measure is `failed`.

How `run` checks one mapped measure: take the measure's headline year (the single `year` value among PLACES primary rows for that `measureid`). From the PLACES primary dataset fetch crude county rows (`stateabbr`, `data_value`, `totalpop18plus`). From each BRFSS table fetch rows where `year` = headline year, `break_out = 'Overall'`, `questionid` in the mapping and `responseid` = the mapping's, for the 50 states + DC. Compare the BRFSS crude value with the weighted county mean. Kentucky and Pennsylvania are expected to be absent in 2023; that is why the bar is 49 states. The 2.0-point bar catches a wrong question, age range or denominator, which shifts values by far more.

- [x] **Step 1: Write the failing tests**

```python
from pipeline.verify import weighted_state_means, agreement, verdict


def test_weighted_state_means():
    rows = [
        {"stateabbr": "OH", "data_value": "10.0", "totalpop18plus": "100"},
        {"stateabbr": "OH", "data_value": "20.0", "totalpop18plus": "300"},
        {"stateabbr": "OH", "data_value": None, "totalpop18plus": "999"},
    ]
    assert weighted_state_means(rows) == {"OH": 17.5}


def test_agreement_uses_common_states_and_median():
    a = agreement({"OH": 12.0, "TX": 10.0, "CA": 9.0, "KY": 30.0}, {"OH": 11.0, "TX": 13.0, "CA": 9.5})
    assert a == {"n_states": 3, "median_abs_diff": 1.0}


def test_verdict_thresholds():
    assert verdict(49, 49, 2.0) == "verified"
    assert verdict(48, 51, 0.1) == "failed"
    assert verdict(51, 48, 0.1) == "failed"
    assert verdict(51, 51, 2.1) == "failed"
```

- [x] **Step 2: Run `uv run pytest tests/test_verify.py -v`** — expected: FAIL, module missing.
- [x] **Step 3: Implement `pipeline/verify.py` and wire the CLI command.** Use the Socrata JSON endpoint `{socrata_base}/resource/{dataset_id}.json` with `$select`, `$where`, `$limit=50000`. The report has `checked_on` (date string passed in by the CLI, not read inside `run`), and per measure: `headline_year`, `n_states_cr`, `n_states_aa`, `median_abs_diff`, `verdict` (or `"not_published"`).
- [x] **Step 4: Run `uv run pytest tests/test_verify.py -v`** — expected: PASS.
- [x] **Step 5: Run `uv run pipeline verify-sources` against the live data.** For every `failed` measure, read the BRFSS `question` text and the PLACES `measure` text for it. If a different question or response ID fixes it, correct `wave1_measures.yaml` and rerun. If none does, change the measure to `not_published` with a one-line reason and rerun. **If more than five measures are `not_published` in total, stop and report to the Partner.**
- [x] **Step 6: Record how CDC derives the PLACES US row.** Find the statement in CDC's PLACES methodology or data dictionary pages (start at `https://www.cdc.gov/places/`). Put one sentence in `places.us_row_derivation` and its page in `places.us_row_derivation_url`. **If no CDC statement can be found, or the row is not a national prevalence estimate comparable with state survey estimates, stop and report to the Partner.**
- [x] **Step 7: Pin the NCHS 2023 Urban-Rural file.** From the NCHS Urban-Rural Classification Scheme page, find the 2023 scheme's county data file; fill `nchs.url`, `nchs.filename`, `nchs.fips_column`, `nchs.code_column`. Download it once and confirm it has codes `1`–`6` for Connecticut planning regions `09110`–`09190`. **If it carries legacy Connecticut codes `09001`–`09015` instead, stop and report to the Partner**: spec Section 5.2 requires a crosswalk that this plan does not include. If the file is `.xlsx`, add `fastexcel` to the dependencies.
- [x] **Step 8: Commit** — `git commit -am "feat: verify Wave 1 sources against live CDC data"` (include `source_verification.json`).

---

### Task 3: Fetch

**Status:** Done — issue #3

**Files:**
- Create: `pipeline/fetch.py`
- Modify: `pipeline/cli.py`
- Test: `tests/test_fetch.py`

**Interfaces:**
- Consumes: `Config.sources`.
- Produces:
  ```python
  def socrata_csv(client: httpx.Client, base: str, dataset_id: str, dest: Path, where: str | None = None, page_size: int = 50000) -> None
  def download(client: httpx.Client, url: str, dest: Path) -> None
  def fetch_all(cfg: Config, raw_dir: Path, client: httpx.Client | None = None, force: bool = False) -> dict[str, Path]
  ```
  `fetch_all` returns `{"places_primary", "places_backfill", "brfss_crude", "brfss_age_adjusted", "boundaries", "popest", "adjacency", "nchs"}` → path, and writes `raw_dir/manifest.json` (`{filename: {"url", "sha256", "bytes"}}`).
- `uv run pipeline fetch [--raw data/raw] [--force]`.

Rules: Socrata pages use `$limit`, `$offset`, `$order=:id` and stop on a page with fewer than `page_size` data rows; the header line is written once. PLACES tables are fetched whole. BRFSS tables use `where = "break_out='Overall' AND year in ('2021','2022','2023')"` built from `brfss.years`. Every file is written to `dest.with_suffix(dest.suffix + ".part")` and renamed only after the last byte. An existing file is skipped unless `force`. An empty `url` or `filename` in config raises `ConfigError`.

- [x] **Step 1: Write the failing tests** (use `httpx.MockTransport`; no network)

```python
def test_socrata_paging_writes_one_header(tmp_path):
    # transport serves 2 rows for $offset=0 and 1 row for $offset=2, each page with the header "a,b"
    socrata_csv(client, "https://x", "abcd-1234", tmp_path / "t.csv", page_size=2)
    assert (tmp_path / "t.csv").read_text().splitlines() == ["a,b", "1,2", "3,4", "5,6"]
    assert requested_offsets == ["0", "2"]

def test_non_200_raises_and_leaves_no_file(tmp_path):
    # transport returns 500 on the second page
    with pytest.raises(httpx.HTTPStatusError):
        socrata_csv(client, "https://x", "abcd-1234", tmp_path / "t.csv", page_size=2)
    assert list(tmp_path.iterdir()) == []          # no t.csv, no t.csv.part

def test_fetch_all_skips_existing_and_records_sha(tmp_path):
    # pre-create every expected filename except popest; transport counts requests
    paths = fetch_all(cfg, tmp_path, client=client)
    assert request_count == 1
    manifest = json.loads((tmp_path / "manifest.json").read_text())
    assert manifest[cfg.sources["popest"]["filename"]]["sha256"] == hashlib.sha256(paths["popest"].read_bytes()).hexdigest()

def test_fetch_all_rejects_unpinned_source(tmp_path):
    # cfg whose nchs.url is "" raises ConfigError mentioning "nchs"
```

- [x] **Step 2: Run `uv run pytest tests/test_fetch.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `pipeline/fetch.py` and the CLI command.**
- [x] **Step 4: Run `uv run pytest tests/test_fetch.py -v`** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: add source fetch with atomic writes and manifest"`.

---

### Task 4: Synthetic raw inputs

**Status:** Done — issue #4

Every later task tests against these files, so their contents are fixed here.

**Files:**
- Create: `tools/make_raw_mini.py`, and by running it: `tests/raw_mini/sources.yaml`, `places_primary.csv`, `places_backfill.csv`, `brfss_crude.csv`, `brfss_age_adjusted.csv`, `cb_county.geojson`, `popest.csv`, `nchs.csv`, `county_adjacency.txt`
- Test: `tests/test_raw_mini.py`, `tests/conftest.py`

**Interfaces:**
- Produces: `tests/conftest.py` fixtures `mini_cfg` (`load_config(sources_path=Path("tests/raw_mini/sources.yaml"))`) and `mini_raw` (`Path("tests/raw_mini")`).
- `tests/raw_mini/sources.yaml`: same keys as the real file, `synthetic: true`, labels `"fixture-a"` (primary) and `"fixture-b"` (backfill), the filenames above, `us_row_derivation: "Synthetic fixture value."`, `nchs: {fips_column: fips, code_column: code}`, `popest.year: 2023`, empty URLs.

The generator writes files with the real downloads' formats, for four states and eight counties:

- PLACES header: `year,stateabbr,statedesc,locationname,datasource,category,measure,data_value_unit,data_value_type,data_value,data_value_footnote_symbol,data_value_footnote,low_confidence_limit,high_confidence_limit,totalpopulation,totalpop18plus,locationid,categoryid,measureid,datavaluetypeid,short_question_text,geolocation`
- BRFSS header: `year,locationabbr,locationdesc,class,topic,question,response,break_out,break_out_category,sample_size,data_value,confidence_limit_low,confidence_limit_high,display_order,data_value_unit,data_value_type,data_value_footnote_symbol,data_value_footnote,datasource,classid,topicid,locationid,breakoutid,breakoutcategoryid,questionid,responseid,geolocation`
- `popest.csv` header: `SUMLEV,REGION,DIVISION,STATE,COUNTY,STNAME,CTYNAME,POPESTIMATE2023`
- `county_adjacency.txt`: pipe-delimited, header `County Name|County GEOID|Neighbor Name|Neighbor GEOID`, with self rows as in the real file
- `cb_county.geojson`: properties `GEOID`, `STATEFP`, `COUNTYFP`, `NAME`, `NAMELSAD`, `STUSPS`, `STATE_NAME`, `ALAND`
- Columns the loaders do not read may be left empty. `totalpop18plus` = `round(pop * 0.78)`.

| fips | NAME | NAMELSAD | state | pop | nchs | lon/lat rectangle `[w, s, e, n]` |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| 09110 | Capitol | Capitol Planning Region | CT | 981447 | 2 | `[-72.9, 41.6, -72.3, 42.0]` |
| 09170 | South Central Connecticut | South Central Connecticut Planning Region | CT | 573244 | 3 | `[-73.1, 41.2, -72.5, 41.6]` |
| 11001 | District of Columbia | District of Columbia | DC | 678972 | 1 | `[-77.12, 38.80, -76.91, 38.99]` |
| 21067 | Fayette | Fayette County | KY | 320154 | 3 | `[-84.7, 37.9, -84.3, 38.2]` |
| 21111 | Jefferson | Jefferson County | KY | 772144 | 1 | `[-85.9, 38.0, -85.4, 38.4]` |
| 51013 | Arlington | Arlington County | VA | 234162 | 1 | `[-77.17, 38.83, -77.12, 38.93]` |
| 51059 | Fairfax | Fairfax County | VA | 1141878 | 2 | `[-77.50, 38.60, -77.17, 39.00]` |
| 51600 | Fairfax | Fairfax city | VA | 25144 | 2 | `[-77.60, 38.80, -77.50, 38.90]` |

State populations (SUMLEV 040): CT 3617176, DC 678972, KY 4526154, VA 8715698. Region/division: CT 1/1, DC 3/5, VA 3/5, KY 3/6. `ALAND` = `round(width * height * 1e10)`. The boundary file also contains one Puerto Rico feature (`72001`), and `popest.csv` and `nchs.csv` one Puerto Rico row, to prove territories are dropped.

Adjacency pairs (both directions, plus self rows): `09110–09170`, `11001–51013`, `11001–24031` (not in the spine), `51013–51059`, `51059–51600`, `21067–21111`.

Values, with `m` = the measure's 0-based position in the catalog and `base(f) = 10.0 + (int(f) % 97) / 10 + 0.5 * m`:

- PLACES primary: county age-adjusted `value = base(fips)`, crude `= base(fips) + 1.0`, CI `= value ± 1.5`. `year` is 2022 for `TEETHLOST`, `DENTAL`, `MAMMOUSE`, `COLON_SCREEN`, `SLEEP` and 2023 otherwise. **Kentucky counties have no rows for the 2023 measures.** `09170 × STROKE` has rows with an empty `data_value`. US row (`locationid` 59, `stateabbr` US): age-adjusted `14.0 + 0.5 * m`, crude `+ 1.0`, CI `± 0.2`. All 40 PLACES measure IDs need not appear; write the 32 plus one unknown ID `FOODINSECU` to prove unknown measures are ignored.
- PLACES backfill: every county and measure, `value = base(fips) - 2.0` (crude `+ 1.0`, CI `± 1.5`), `year` 2021 for `BPHIGH`, `HIGHCHOL`, `CHOLSCREEN`, `BPMED` and 2022 otherwise; no `09170 × STROKE` rows.
- BRFSS (both tables; crude `= aa + 1.0`, CI `± 1.0`): for each mapped measure, at its headline year, rows for CT, DC, VA with `value = base(state_fips)`; Kentucky rows only at headline year − 1 for 2023 measures (headline − 2, i.e. 2021, for `high-blood-pressure`, `high-cholesterol`, `cholesterol-screening`) with `value = base("21") - 2.0`; Kentucky rows at 2022 for the 2022 measures. Use the first `question_ids` entry at the headline year and the last entry in earlier years. Also write, to prove filtering: a second response row per question (`RESP054`, or `RESP046` where the mapped one is `RESP054`), one `break_out = "Male"` row, one Puerto Rico row, and in the crude table `US` and `UW` median rows.

- [x] **Step 1: Write the failing tests**

```python
import polars as pl


def test_primary_shape(mini_raw):
    df = pl.read_csv(mini_raw / "places_primary.csv", infer_schema_length=0)
    assert (
        df.columns[:4] == ["year", "stateabbr", "statedesc", "locationname"]
        and "totalpop18plus" in df.columns
    )
    ky = df.filter(pl.col("stateabbr") == "KY")
    assert sorted(ky["measureid"].unique()) == ["COLON_SCREEN", "DENTAL", "MAMMOUSE", "SLEEP", "TEETHLOST"]
    row = df.filter(
        (pl.col("locationid") == "51059")
        & (pl.col("measureid") == "DIABETES")
        & (pl.col("data_value_type") == "Age-adjusted prevalence")
    )
    assert (
        row["data_value"][0] == "13.7"
        and row["low_confidence_limit"][0] == "12.2"
        and row["high_confidence_limit"][0] == "15.2"
    )


def test_generator_is_deterministic(tmp_path):
    subprocess.run(["uv", "run", "python", "tools/make_raw_mini.py", "--out", str(tmp_path)], check=True)
    for f in sorted(Path("tests/raw_mini").iterdir()):
        assert (tmp_path / f.name).read_bytes() == f.read_bytes()
```

- [x] **Step 2: Run `uv run pytest tests/test_raw_mini.py -v`** — expected: FAIL.
- [x] **Step 3: Write `tools/make_raw_mini.py` (`--out`, default `tests/raw_mini`), run it, add `tests/conftest.py`.**
- [x] **Step 4: Run `uv run pytest tests/test_raw_mini.py -v`** — expected: PASS.
- [x] **Step 5: Commit** — `git add -A && git commit -m "test: add synthetic raw inputs for pipeline tests"`.

---

### Task 5: Jurisdiction spine

**Status:** Done — issue #5

**Files:**
- Create: `pipeline/slugs.py`, `pipeline/spine.py`
- Test: `tests/test_slugs.py`, `tests/test_spine.py`

**Interfaces:**
- Produces:
  ```python
  def slugify(text: str) -> str
  def load_boundaries(raw_dir: Path, cfg: Config) -> geopandas.GeoDataFrame   # county features for the 50 states + DC only, EPSG:4326, columns incl. GEOID, STATEFP, NAME, NAMELSAD, STUSPS, STATE_NAME, ALAND
  def build_spine(raw_dir: Path, cfg: Config) -> pl.DataFrame                 # SPINE_COLUMNS, index order
  STATE_FIPS: frozenset[str]   # the 51 codes "01".."56" excluding "03","07","14","43","52" and all territories
  ```

Rules: `slugify` = NFKD → drop non-ASCII → lowercase → delete `'` and `.` → every other non-alphanumeric run becomes `-` → strip `-`. County slug = `slugify(NAMELSAD)`; state slug = `slugify(STATE_NAME)`. `pop` comes from `POPESTIMATE{popest.year}` (file is Latin-1; `SUMLEV` 40 = state, 50 = county; FIPS = zero-padded `STATE` + `COUNTY`). `census_region` maps `REGION` 1–4 to `northeast`, `midwest`, `south`, `west`. `land_area_sqmi = round(ALAND / 2_589_988.110336, 1)`; a state's is the sum of its counties' `ALAND`, converted once. `nchs` comes from the configured columns. A spine county with no population or no NCHS code, or two counties with the same slug in one state, raises `DataIntegrityError` listing the FIPS codes.

- [x] **Step 1: Write the failing tests**

```python
@pytest.mark.parametrize("text,slug", [
    ("Fairfax city", "fairfax-city"), ("St. Louis County", "st-louis-county"),
    ("Doña Ana County", "dona-ana-county"), ("Prince George's County", "prince-georges-county"),
    ("District of Columbia", "district-of-columbia"), ("Anchorage Municipality", "anchorage-municipality"),
    ("Matanuska-Susitna Borough", "matanuska-susitna-borough"),
])
def test_slugify(text, slug): assert slugify(text) == slug

def test_spine_order_and_levels(mini_raw, mini_cfg):
    s = build_spine(mini_raw, mini_cfg)
    assert s.columns == SPINE_COLUMNS
    assert s["fips"].to_list() == ["09", "11", "21", "51", "09110", "09170", "11001", "21067", "21111", "51013", "51059", "51600"]
    assert s["idx"].to_list() == list(range(12))

def test_spine_values(mini_raw, mini_cfg):
    s = build_spine(mini_raw, mini_cfg)
    fx = s.row(by_predicate=pl.col("fips") == "51600", named=True)
    assert (fx["name"], fx["namelsad"], fx["slug"], fx["state_slug"], fx["state_abbr"]) == ("Fairfax", "Fairfax city", "fairfax-city", "virginia", "VA")
    assert (fx["pop"], fx["nchs"], fx["census_region"], fx["census_division"]) == (25144, 2, "south", 5)
    dc = s.row(by_predicate=pl.col("fips") == "11", named=True)
    assert (dc["level"], dc["name"], dc["slug"], dc["pop"], dc["nchs"]) == ("state", "District of Columbia", "district-of-columbia", 678972, None)
    assert s.filter(pl.col("fips") == "51059")["slug"][0] == "fairfax-county"

def test_missing_population_fails(mini_raw, mini_cfg, tmp_path):
    # copy mini_raw, delete the 51600 line from popest.csv → DataIntegrityError containing "51600"

def test_slug_collision_fails(...):
    # copy mini_raw, rename 51600's NAMELSAD to "Fairfax County" → DataIntegrityError containing "51059" and "51600"
```

- [x] **Step 2: Run `uv run pytest tests/test_slugs.py tests/test_spine.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `slugs.py` and `spine.py`.**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: build jurisdiction spine with NAMELSAD slugs"`.

---

### Task 6: PLACES county observations, backfill and US benchmark

**Status:** Done — issue #6

**Files:**
- Create: `pipeline/places.py`
- Test: `tests/test_places.py`

**Interfaces:**
- Consumes: spine (Task 5), `Config`.
- Produces:
  ```python
  @dataclass(frozen=True)
  class PlacesData:
      county_obs: pl.DataFrame                              # OBS_COLUMNS; every spine county × 32 measures × 2 adj
      us: dict[tuple[str, str], tuple[float, float, float]] # (measure_id, adj) → (value, lo, hi)
      headline_year: dict[str, int]                         # measure_id → year
  def load_places(raw_dir: Path, cfg: Config, spine: pl.DataFrame) -> PlacesData
  ```

Rules: read both CSVs as strings. Required columns: `year`, `stateabbr`, `locationid`, `measureid`, `data_value_type`, `data_value`, `low_confidence_limit`, `high_confidence_limit`; a missing one raises `SourceFormatError` naming file and column. `data_value_type` `"Age-adjusted prevalence"` → `aa`, `"Crude prevalence"` → `cr`. Rows for measures not in the catalog are ignored. The US row is the primary-file row with `locationid == places.us_location_id`; a catalog measure with no US value raises `DataIntegrityError`. `headline_year` is the one `year` among primary rows of that measure (more than one raises). Build the grid from the spine's counties (left join), never from the file's rows. Per cell: primary value present → `ok`, that row's year, `backfilled=False`; else backfill value present → `ok`, the backfill row's year, `backfilled=True`; else `missing` with nulls. The set of primary-file county `locationid`s must equal the spine's county FIPS set, else `DataIntegrityError` listing both differences. Two rows for one `(locationid, measureid, type)` in a file, a value outside `0–100`, or `not (lo <= value <= hi)` raise `DataIntegrityError` naming the FIPS and measure.

- [x] **Step 1: Write the failing tests**

```python
def cell(df, fips, mid, adj): return df.row(by_predicate=(pl.col("fips") == fips) & (pl.col("measure_id") == mid) & (pl.col("adj") == adj), named=True)

def test_grid_is_complete(mini_raw, mini_cfg):
    p = load_places(mini_raw, mini_cfg, build_spine(mini_raw, mini_cfg))
    assert p.county_obs.columns == OBS_COLUMNS and p.county_obs.height == 8 * 32 * 2

def test_primary_value(mini_raw, mini_cfg):
    c = cell(load(...).county_obs, "51059", "diabetes", "aa")
    assert (c["value"], c["lo"], c["hi"], c["data_year"], c["backfilled"], c["status"]) == (13.7, 12.2, 15.2, 2023, False, "ok")
    assert cell(..., "51059", "diabetes", "cr")["value"] == 14.7

def test_kentucky_backfill(mini_raw, mini_cfg):
    c = cell(..., "21067", "diabetes", "aa")
    assert (c["value"], c["data_year"], c["backfilled"]) == (9.8, 2022, True)
    assert cell(..., "21067", "high-blood-pressure", "aa")["data_year"] == 2021
    d = cell(..., "21067", "dental-visit", "aa")                 # a 2022 measure: present in primary
    assert (d["data_year"], d["backfilled"]) == (2022, False)

def test_missing_cell_has_nulls(mini_raw, mini_cfg):
    c = cell(..., "09170", "stroke", "aa")
    assert (c["value"], c["lo"], c["hi"], c["data_year"], c["backfilled"], c["status"]) == (None, None, None, None, False, "missing")

def test_us_row_and_headline_year(mini_raw, mini_cfg):
    p = load(...)
    assert p.us[("diabetes", "aa")] == (14.0, 13.8, 14.2) and p.us[("diabetes", "cr")] == (15.0, 14.8, 15.2)
    assert p.headline_year["diabetes"] == 2023 and p.headline_year["mammography"] == 2022

# Each of the following copies mini_raw to tmp_path, edits one file, and asserts the error:
def test_missing_column_names_file_and_column():      # drop "low_confidence_limit" → SourceFormatError with "places_primary.csv" and "low_confidence_limit"
def test_spine_mismatch_lists_fips():                 # delete all 51600 rows → DataIntegrityError containing "51600"
def test_duplicate_row_fails():                       # duplicate one 51059/DIABETES line → DataIntegrityError containing "51059" and "DIABETES"
def test_out_of_range_value_fails():                  # set a data_value to 140.0 → DataIntegrityError containing the fips
def test_ci_not_bracketing_value_fails():             # set low_confidence_limit above data_value → DataIntegrityError
```

- [x] **Step 2: Run `uv run pytest tests/test_places.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `pipeline/places.py`.**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: load PLACES county observations with backfill and US row"`.

---

### Task 7: BRFSS state observations

**Status:** Done — issue #7

**Files:**
- Create: `pipeline/brfss.py`
- Test: `tests/test_brfss.py`

**Interfaces:**
- Consumes: spine, `Config`, `PlacesData.headline_year`.
- Produces: `def load_brfss(raw_dir: Path, cfg: Config, spine: pl.DataFrame, headline_year: dict[str, int]) -> pl.DataFrame` — `OBS_COLUMNS`, every spine state × 32 measures × 2 adj.

Rules: required columns `year`, `locationabbr`, `break_out`, `questionid`, `responseid`, `data_value`, `confidence_limit_low`, `confidence_limit_high` (`SourceFormatError` otherwise). Keep rows with `break_out == "Overall"`, `locationabbr` in the spine's state abbreviations, `questionid` in the measure's `question_ids`, `responseid` equal to its `response_id`. The crude file gives `cr`, the age-adjusted file `aa`. For each (state, measure) choose one year for both modes: the most recent year from `headline, headline-1, … headline-max_fallback_years` in which at least one mode has a value. `backfilled = (year != headline)`. A mode with no value in the chosen year has null numbers; the status of both rows is `ok`. No year found → both rows `missing`. A measure with no mapping → both rows `not_published`. Two rows for the same (state, year, measure, mode) raise `DataIntegrityError`.

- [x] **Step 1: Write the failing tests**

```python
def test_grid_and_headline_values(mini_raw, mini_cfg):
    obs = load(...)
    assert obs.height == 4 * 32 * 2
    va = cell(obs, "51", "diabetes", "aa")
    assert (va["value"], va["lo"], va["hi"], va["data_year"], va["backfilled"], va["status"]) == (15.1, 14.1, 16.1, 2023, False, "ok")
    assert cell(obs, "51", "diabetes", "cr")["value"] == 16.1

def test_kentucky_falls_back(mini_raw, mini_cfg):
    ky = cell(load(...), "21", "diabetes", "aa")
    assert (ky["value"], ky["data_year"], ky["backfilled"]) == (10.1, 2022, True)
    assert cell(..., "21", "high-blood-pressure", "aa")["data_year"] == 2021
    assert cell(..., "21", "cancer", "aa")["status"] == "ok"        # found under the older question id

def test_response_filter(mini_raw, mini_cfg):
    assert cell(load(...), "09", "physical-inactivity", "aa")["value"] == 17.9   # base("09") with m = 14; the RESP054 row, not RESP046

def test_not_published(mini_raw, mini_cfg):
    c = cell(load(...), "51", "short-sleep", "aa")
    assert (c["value"], c["data_year"], c["status"]) == (None, None, "not_published")

def test_missing_when_no_year_within_window():   # copy mini_raw, remove every Kentucky diabetes row → status "missing", nulls
def test_one_mode_absent_keeps_ok():             # remove VA diabetes from the age-adjusted file only → aa value None, cr value 16.1, both status "ok", data_year 2023
def test_missing_column_names_file_and_column(): # drop "responseid" → SourceFormatError with "brfss_crude.csv" and "responseid"
def test_duplicate_row_fails():                  # duplicate a VA diabetes line → DataIntegrityError containing "VA"
```

- [x] **Step 2: Run `uv run pytest tests/test_brfss.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `pipeline/brfss.py`.**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: load BRFSS state observations with fallback years"`.

---

### Task 8: Ranks, percentiles, badges, breaks

**Status:** Done — issue #8

**Files:**
- Create: `pipeline/stats.py`
- Test: `tests/test_stats.py`

**Interfaces:**
- Consumes: observations (county + state rows concatenated), spine, `PlacesData.us`.
- Produces:
  ```python
  def competition_rank(values: list[float]) -> list[int]            # 1 = highest
  def percentile_ranks(values: list[float]) -> list[int]            # floor(100 * strictly_lower / n), capped at 99
  def vs_us(value: float, lo: float, hi: float, us_value: float) -> str   # "similar" if lo <= us_value <= hi else "above" if value > us_value else "below"
  def quantile_breaks(values: list[float], k: int) -> list[float]   # k-1 cut points, numpy.quantile(method="linear"), rounded to 2
  def add_stats(obs: pl.DataFrame, spine: pl.DataFrame, us: dict) -> pl.DataFrame
      # adds columns: rank (int|null), n_ranked (int|null), pct (int|null), vs_us (str|null)
  def breaks_and_summary(obs: pl.DataFrame, spine: pl.DataFrame) -> dict
      # {measure_id: {"breaks": {"county": {"aa": {"q5": [...4], "q10": [...9]}, "cr": {...}},
      #                          "state":  {"aa": {"q5": [...4]}, "cr": {...}} | None},
      #               "summary": {"county": {"aa": {"min","max","median","n_valid"}, "cr": {...}},
      #                           "state":  {...} | None}}}
  ```

Rules: only rows with a non-null `value` take part. County `rank` is within the county's state; state `rank` is among states. `n_ranked` is the size of that group. `pct` is national among counties; null for states. `vs_us` compares against `us[(measure_id, adj)]` for both levels. Rows without a value get nulls in all four columns. The `state` entries are `None` when no state has a value for that measure and mode.

- [x] **Step 1: Write the failing tests**

```python
def test_competition_rank():
    assert competition_rank([30.0, 20.0, 20.0, 10.0]) == [1, 2, 2, 4]


def test_percentile_ranks():
    assert percentile_ranks([1.0, 2.0, 2.0, 4.0]) == [0, 25, 25, 75]
    assert percentile_ranks([5.0]) == [0]
    assert max(percentile_ranks([float(i) for i in range(200)])) == 99


def test_vs_us():
    assert vs_us(13.7, 12.2, 15.2, 14.0) == "similar"
    assert vs_us(19.3, 17.8, 20.8, 14.0) == "above"
    assert vs_us(9.8, 8.3, 11.3, 14.0) == "below"
    assert vs_us(15.5, 14.0, 17.0, 14.0) == "similar"  # bound equal to the US value counts as containing it


def test_quantile_breaks():
    assert quantile_breaks([float(i) for i in range(1, 11)], 5) == [2.8, 4.6, 6.4, 8.2]
    assert len(quantile_breaks([float(i) for i in range(1, 11)], 10)) == 9


def test_mini_county_stats(
    mini_all,
):  # mini_all: conftest fixture returning (spine, obs_with_stats, us, places)
    got = {
        f: (
            cell(obs, f, "diabetes", "aa")["rank"],
            cell(obs, f, "diabetes", "aa")["n_ranked"],
            cell(obs, f, "diabetes", "aa")["pct"],
        )
        for f in ["51600", "51013", "51059", "21111", "21067", "09110", "09170", "11001"]
    }
    assert got == {
        "51600": (1, 3, 87),
        "51013": (2, 3, 62),
        "51059": (3, 3, 12),
        "21111": (1, 2, 37),
        "21067": (2, 2, 0),
        "09110": (1, 2, 75),
        "09170": (2, 2, 50),
        "11001": (1, 1, 25),
    }
    assert (
        cell(obs, "51600", "diabetes", "aa")["vs_us"] == "above"
        and cell(obs, "21067", "diabetes", "aa")["vs_us"] == "below"
    )


def test_mini_state_stats(mini_all):
    assert [cell(obs, f, "diabetes", "aa")["rank"] for f in ["51", "11", "09", "21"]] == [1, 2, 3, 4]
    assert (
        cell(obs, "51", "diabetes", "aa")["pct"] is None
        and cell(obs, "51", "diabetes", "aa")["n_ranked"] == 4
    )


def test_missing_and_not_published_are_excluded(mini_all):
    assert (cell(obs, "09110", "stroke", "aa")["rank"], cell(obs, "09110", "stroke", "aa")["n_ranked"]) == (
        1,
        1,
    )
    m = cell(obs, "09170", "stroke", "aa")
    assert (m["rank"], m["n_ranked"], m["pct"], m["vs_us"]) == (None, None, None, None)
    assert breaks_and_summary(obs, spine)["short-sleep"]["breaks"]["state"] is None
    assert breaks_and_summary(obs, spine)["diabetes"]["summary"]["county"]["aa"] == {
        "min": 9.8,
        "max": 19.3,
        "median": 14.7,
        "n_valid": 8,
    }
```

- [x] **Step 2: Run `uv run pytest tests/test_stats.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `pipeline/stats.py`; add the `mini_all` fixture to `tests/conftest.py`** (spine → `load_places` → `load_brfss` → `pl.concat` → `add_stats`).
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: compute ranks, percentiles, US badges and quantile breaks"`.

---

### Task 9: Neighbors and peers

**Status:** Done — issue #9

**Files:**
- Create: `pipeline/context.py`
- Test: `tests/test_context.py`

**Interfaces:**
- Produces:
  ```python
  def load_neighbors(raw_dir: Path, cfg: Config, spine: pl.DataFrame) -> dict[str, list[str]]   # county fips → neighbor fips, sorted, no self, spine members only
  def compute_peers(spine: pl.DataFrame) -> dict[str, list[tuple[str, str]]]                    # county fips → [(peer fips, basis)], basis in {"state", "division", "nation"}
  ```

Peer rules (spec 5.2 and 5.4 A): candidates share the county's NCHS code and are ordered by absolute population difference, then FIPS. Take up to 6 from the same state (`"state"`). If fewer than 3 were found, fill up to 6 in total from other states in the same Census division (`"division"`). A county that is the only county in its state (the District of Columbia) instead takes up to 6 from the whole spine (`"nation"`). The adjacency file is pipe-delimited with the header `County Name|County GEOID|Neighbor Name|Neighbor GEOID`.

- [x] **Step 1: Write the failing tests**

```python
def test_neighbors(mini_raw, mini_cfg):
    n = load_neighbors(mini_raw, mini_cfg, build_spine(mini_raw, mini_cfg))
    assert n["11001"] == ["51013"]                  # 24031 is outside the spine; self row dropped
    assert n["51059"] == ["51013", "51600"]
    assert set(n) == {"09110", "09170", "11001", "21067", "21111", "51013", "51059", "51600"}

def test_peers(mini_raw, mini_cfg):
    p = compute_peers(build_spine(mini_raw, mini_cfg))
    assert p["51059"] == [("51600", "state")]                       # one in-state peer; no same-tier county elsewhere in division 5
    assert p["51013"] == [("11001", "division")]                    # no in-state tier-1 peer
    assert p["11001"] == [("21111", "nation"), ("51013", "nation")] # single-county state; closest population first
    assert p["09170"] == []                                         # tier 3 in division 1: nobody

def test_peer_cap_and_fill():
    # hand-built spine: one state with 8 same-tier counties → 6 peers, all "state", ordered by population distance;
    # a state with 2 same-tier counties plus 7 in another state of the same division → 1 "state" then 5 "division"
```

- [x] **Step 2: Run `uv run pytest tests/test_context.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `pipeline/context.py`.**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: derive bordering counties and urban-rural peers"`.

---

### Task 10: Albers USA projection, national TopoJSON, bounds

**Status:** Done — issue #10

**Files:**
- Create: `pipeline/geo/__init__.py`, `pipeline/geo/albers_usa.py`, `pipeline/geo/topo.py`
- Test: `tests/test_albers_usa.py`, `tests/test_topo.py`

**Interfaces:**
- Produces:
  ```python
  class AlbersUsa:
      def __init__(self, scale: float = 1300.0, translate: tuple[float, float] = (487.5, 305.0))
      def part_for(self, state_fips: str) -> str                      # "alaska" for "02", "hawaii" for "15", else "lower48"
      def point(self, lon: float, lat: float, part: str) -> tuple[float, float]
      def geometry(self, geom, state_fips: str)                       # shapely geometry → projected, clipped to its part's rectangle, seam dissolved
  def project_counties(boundaries: GeoDataFrame, spine: pl.DataFrame) -> GeoDataFrame   # index = fips, projected geometry, column state_fips
  def build_topology(projected: GeoDataFrame, spine: pl.DataFrame) -> dict              # TopoJSON dict
  def wgs84_bbox(geom) -> list[float]                                 # [west, south, east, north], 4 decimals; west > east when the shape crosses ±180°
  def jurisdiction_bounds(boundaries: GeoDataFrame, projected: GeoDataFrame, spine: pl.DataFrame) -> dict[str, dict]
      # fips → {"bbox": [w, s, e, n], "albers": [x, y, w, h]} for states and counties; albers rounded to 1 decimal
  ```

The projection reproduces `d3.geoAlbersUsa`. With `k = scale`, `(tx, ty) = translate`:

```python
def conic_equal_area(parallels, rotate_lon, center):  # all in degrees
    p0, p1 = radians(parallels[0]), radians(parallels[1])
    n = (sin(p0) + sin(p1)) / 2
    c = 1 + sin(p0) * (2 * n - sin(p0))
    r0 = sqrt(c) / n

    def raw(lam, phi):
        r = sqrt(c - 2 * n * sin(phi)) / n
        return r * sin(lam * n), r0 - r * cos(lam * n)

    cx, cy = raw(radians(center[0]), radians(center[1]))

    def project(lon, lat, k, tx, ty):
        lam = radians(((lon + rotate_lon + 180) % 360) - 180)
        x, y = raw(lam, radians(lat))
        return tx + k * (x - cx), ty - k * (y - cy)

    return project
```

| part | parallels | rotate_lon | center | scale | translate | clip rectangle (x range; y range) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| lower48 | (29.5, 45.5) | 96 | (-0.6, 38.7) | `k` | `(tx, ty)` | none |
| alaska | (55, 65) | 154 | (-2, 58.5) | `0.35k` | `(tx - 0.307k, ty + 0.201k)` | `tx - 0.425k … tx - 0.214k`; `ty + 0.120k … ty + 0.234k` |
| hawaii | (8, 18) | 157 | (-3, 19.9) | `k` | `(tx - 0.205k, ty + 0.212k)` | `tx - 0.214k … tx - 0.115k`; `ty + 0.166k … ty + 0.234k` |

The longitude wrap inside `project` is what carries the Aleutians across ±180° in one piece; `geometry` then runs `shapely.unary_union` on the feature's parts to dissolve the seam, and `clip_by_rect` for Alaska and Hawaii.

`build_topology` returns objects `counties` (one geometry per spine county, `id` = FIPS, no `properties`), `states` (counties dissolved by `state_fips`, `id` = state FIPS), `state_borders` (one MultiLineString: the union of state boundaries minus the nation's outer boundary buffered by 0.05) and `nation` (the union of states). Quantise and simplify so that a real build's file is at most 250,000 bytes gzipped (checked in Task 15); the mini build has no size requirement.

- [x] **Step 1: Write the failing tests**

```python
# Expected values are from d3-geo's own test suite (test/projection/albersUsa-test.js), which uses scale 1070, translate (480, 250).
# If one fails, check that file before changing the algorithm.
@pytest.mark.parametrize(
    "lon,lat,part,x,y",
    [
        (-122.4194, 37.7749, "lower48", 107.4, 214.1),
        (-74.0059, 40.7128, "lower48", 794.6, 176.5),
        (-95.9928, 36.1540, "lower48", 488.8, 298.0),
        (-149.9003, 61.2181, "alaska", 171.2, 446.9),
        (-157.8583, 21.3069, "hawaii", 298.5, 451.0),
    ],
)
def test_matches_d3(lon, lat, part, x, y):
    px, py = AlbersUsa(scale=1070.0, translate=(480.0, 250.0)).point(lon, lat, part)
    assert abs(px - x) <= 0.1 and abs(py - y) <= 0.1


def test_part_for():
    a = AlbersUsa()
    assert (a.part_for("02"), a.part_for("15"), a.part_for("51")) == ("alaska", "hawaii", "lower48")


def test_antimeridian_feature_stays_whole():
    a = AlbersUsa()
    (x1, y1), (x2, y2) = a.point(179.999, 51.5, "alaska"), a.point(-179.999, 51.5, "alaska")
    assert abs(x1 - x2) < 0.01 and abs(y1 - y2) < 0.01  # the two sides of ±180° land next to each other
    west = shapely.box(179.0, 51.0, 180.0, 52.0)
    east = shapely.box(-180.0, 51.0, -179.0, 52.0)
    g = a.geometry(shapely.MultiPolygon([west, east]), "02")
    assert len(getattr(g, "geoms", [g])) <= 1  # seam dissolved (or the whole shape clipped away)
    assert wgs84_bbox(shapely.MultiPolygon([west, east])) == [179.0, 51.0, -179.0, 52.0]


def test_topology_objects(mini_raw, mini_cfg):
    topo = build_topology(project_counties(load_boundaries(...), spine), spine)
    assert topo["type"] == "Topology" and set(topo["objects"]) == {
        "counties",
        "states",
        "state_borders",
        "nation",
    }
    assert [g["id"] for g in topo["objects"]["counties"]["geometries"]] == [
        "09110",
        "09170",
        "11001",
        "21067",
        "21111",
        "51013",
        "51059",
        "51600",
    ]
    assert [g["id"] for g in topo["objects"]["states"]["geometries"]] == ["09", "11", "21", "51"]
    assert all(
        "properties" not in g or g["properties"] in ({}, None)
        for g in topo["objects"]["counties"]["geometries"]
    )


def test_bounds(mini_raw, mini_cfg):
    b = jurisdiction_bounds(...)
    assert b["51059"]["bbox"] == [-77.5, 38.6, -77.17, 39.0]
    x, y, w, h = b["51059"]["albers"]
    assert 0 <= x <= 975 and 0 <= y <= 610 and w > 0 and h > 0
    assert b["51"]["bbox"] == [-77.6, 38.6, -77.12, 39.0]
```

- [x] **Step 2: Run `uv run pytest tests/test_albers_usa.py tests/test_topo.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `albers_usa.py` and `topo.py`.**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: project to Albers USA and build national TopoJSON"`.

---

### Task 11: Locator path data

**Status:** Done — issue #11

**Files:**
- Create: `pipeline/geo/locators.py`
- Test: `tests/test_locators.py`

**Interfaces:**
- Consumes: `project_counties` output, spine, neighbors.
- Produces:
  ```python
  def svg_path(geom, precision: int = 1) -> str                      # "M x,y L x,y … Z" per ring, rings concatenated; "" for an empty geometry
  def fit(bounds: tuple[float, float, float, float], width: float, height: float, padding: float) -> tuple[float, float, float]
      # (scale, dx, dy): uniform scale, content centred inside the padded box
  def county_locators(projected: GeoDataFrame, spine: pl.DataFrame, neighbors: dict[str, list[str]]) -> dict[str, dict]
      # state_fips → {"viewBox": "0 0 240 160", "paths": {county fips: d}, "outside": {out-of-state neighbor fips: d}}
  def state_locators(projected: GeoDataFrame, spine: pl.DataFrame) -> dict[str, dict]
      # state_fips → {"viewBox": "0 0 240 150", "focus": d, "backdrop": d}
  ```

Rules: `county_locators` fits the state's projected bounding box into 240×160 with padding 12, simplifies each shape with `shapely.simplify(tolerance=0.3, preserve_topology=True)` after scaling, and applies the same transform to every out-of-state county that neighbors any county of the state (these may extend past the viewBox). `state_locators` fits the nation's bounding box into 240×150 with padding 2; `backdrop` is the nation's `state_borders` plus outline as one path, identical in every state's entry; `focus` is that state's shape.

- [x] **Step 1: Write the failing tests**

```python
def test_svg_path():
    assert (
        svg_path(shapely.box(0, 0, 10, 5)) == "M10.0,0.0L10.0,5.0L0.0,5.0L0.0,0.0Z"
    )  # fixed 1 decimal; closing point replaced by Z
    assert svg_path(shapely.Polygon()) == ""


def test_fit_centres_and_preserves_aspect():
    s, dx, dy = fit((0, 0, 100, 100), 240, 160, 12)
    assert s == pytest.approx(1.36) and dx == pytest.approx(52.0) and dy == pytest.approx(12.0)


def test_county_locators(mini_all_geo):
    loc = county_locators(projected, spine, neighbors)
    assert loc["51"]["viewBox"] == "0 0 240 160"
    assert set(loc["51"]["paths"]) == {"51013", "51059", "51600"} and set(loc["51"]["outside"]) == {"11001"}
    assert set(loc["11"]["outside"]) == {"51013"} and loc["09"]["outside"] == {}
    assert all(d.startswith("M") and d.endswith("Z") for d in loc["51"]["paths"].values())
    xs = [float(n) for d in loc["51"]["paths"].values() for n in re.findall(r"-?\d+\.?\d*", d)]
    assert min(xs) >= 0 and max(xs) <= 240


def test_state_locators(mini_all_geo):
    loc = state_locators(projected, spine)
    assert set(loc) == {"09", "11", "21", "51"} and loc["09"]["viewBox"] == "0 0 240 150"
    assert loc["09"]["backdrop"] == loc["51"]["backdrop"] and loc["09"]["focus"] != loc["51"]["focus"]
```

- [x] **Step 2: Run `uv run pytest tests/test_locators.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `pipeline/geo/locators.py`; add the `mini_all_geo` fixture to `tests/conftest.py`.**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git commit -am "feat: generate SVG locator path data"`.

---

### Task 12: Runtime public artifacts and their schemas

**Status:** Done — issue #12

**Files:**
- Create: `pipeline/jsonio.py`, `pipeline/emit_public.py`, `schemas/catalog.schema.json`, `schemas/search-index.schema.json`, `schemas/jurisdictions.schema.json`, `schemas/metrics.schema.json`, `schemas/topology.schema.json`
- Test: `tests/test_jsonio.py`, `tests/test_emit_public.py`

**Interfaces:**
- Produces:
  ```python
  def write_json(path: Path, obj) -> None                 # the single JSON writer (see Global Constraints); creates parent folders
  def make_build_id(cfg: Config) -> str                   # f"{primary.label}+{backfill.label}-{cfg.config_hash[:8]}" → e.g. "2025+2024-1a2b3c4d"
  def emit_public(out_dir: Path, cfg, spine, obs, places: PlacesData, stats: dict, bounds: dict, topo: dict, build_id: str) -> None
  def validate(path: Path, schema_name: str) -> None      # in jsonio.py; loads schemas/<schema_name>.schema.json; raises jsonschema.ValidationError
  ```
- Files written under `out_dir/public/data/` (shapes are the contract for Subsystems 2 and 3):

```jsonc
// catalog.json
{"build_id": "...", "synthetic": false, "jurisdiction_count": 3195, "counts": {"states": 51, "counties": 3144, "measures": 32},
 "sources": {"places_primary": {"label": "2025", "dataset_id": "swc5-untb"}, "places_backfill": {...}, "brfss_crude": {"dataset_id": "..."},
             "brfss_age_adjusted": {...}, "boundaries": {"label": "2023"}, "popest": {"label": "Vintage 2023"}, "nchs": {"label": "2023"}, "adjacency": {"label": "2023"}},
 "provenance": {"places_us_row_derivation": "...", "places_us_row_derivation_url": "..."},
 "domains": [{"id": "chronic_conditions", "name": "Chronic Conditions", "measure_ids": ["diabetes", "..."]}],
 "measures": [{"id": "diabetes", "places_measure_id": "DIABETES", "name": "...", "short_name": "...", "domain": "...", "unit": "%", "polarity": "adverse",
               "default_flagship": true, "description": "...", "methodology_note": "...", "data_year": 2023,
               "state_published": true, "state_not_published_reason": null,
               "us": {"aa": [14.0, 13.8, 14.2], "cr": [15.0, 14.8, 15.2]}}]}
// search-index.json — places in jurisdiction index order
{"build_id": "...", "places": [["51059", "Fairfax", "Fairfax County", "VA", "fairfax-county", 1141878, 2]],
 "measures": [{"id": "diabetes", "name": "...", "short_name": "...", "domain": "...", "synonyms": ["..."]}]}
// geo/jurisdictions.json — rows in jurisdiction index order
{"build_id": "...", "jurisdiction_count": 3195,
 "columns": ["fips", "level", "name", "state_abbr", "slug", "state_slug", "pop", "nchs", "census_region", "bbox", "albers"],
 "rows": [["51059", "county", "Fairfax", "VA", "fairfax-county", "virginia", 1141878, 2, "south", [-77.5, 38.6, -77.17, 39.0], [x, y, w, h]]]}
// metrics/<measure_id>.json — rows in jurisdiction index order
{"build_id": "...", "jurisdiction_count": 3195, "measure_id": "diabetes", "data_year": 2023,
 "estimate_family": {"county": "places_modeled", "state": "brfss_survey"},      // state is null when not published
 "columns": ["aa_val", "aa_lo", "aa_hi", "cr_val", "cr_lo", "cr_hi", "aa_pct", "cr_pct", "aa_rank", "cr_rank", "yr_offset", "status"],
 "breaks": {...}, "summary": {...},                                              // exactly Task 8's breaks_and_summary()[measure_id]
 "rows": [[13.7, 12.2, 15.2, 14.7, 13.2, 16.2, 12, 12, 3, 3, 0, 0]]}
// geo/us-albers.topo.json — Task 10's topology dict, unchanged
```

Rules: `status` in a metrics row is the status code shared by the row's two observations. `yr_offset = data_year - headline_year`, null unless status is 0. `state_published` is false exactly when the measure has no BRFSS mapping. Schemas use draft 2020-12, set `additionalProperties: false` on every object above, fix the `columns` arrays with `const`, require metrics rows to have exactly 12 items and `status` in `[0, 1, 2]`, and require `build_id` in every file except the topology.

- [x] **Step 1: Write the failing tests**

```python
def test_write_json_is_canonical(tmp_path):
    write_json(tmp_path / "a" / "b.json", {"é": 1.0, "n": None})
    assert (tmp_path / "a" / "b.json").read_bytes() == '{"é":1.0,"n":null}\n'.encode()

def test_build_id(mini_cfg): assert re.fullmatch(r"fixture-a\+fixture-b-[0-9a-f]{8}", make_build_id(mini_cfg))

def test_public_files_and_schemas(mini_built):          # conftest fixture: full mini build into tmp_path, returns out_dir
    d = mini_built / "public" / "data"
    assert sorted(p.relative_to(d).as_posix() for p in d.rglob("*.json")) == sorted(
        ["catalog.json", "search-index.json", "geo/jurisdictions.json", "geo/us-albers.topo.json"] + [f"metrics/{m.id}.json" for m in cfg.measures])
    for name, schema in [("catalog.json", "catalog"), ("search-index.json", "search-index"), ("geo/jurisdictions.json", "jurisdictions"),
                         ("geo/us-albers.topo.json", "topology"), ("metrics/diabetes.json", "metrics")]:
        validate(d / name, schema)

def test_metrics_rows(mini_built):
    m = json.loads((d / "metrics/diabetes.json").read_text())
    assert len(m["rows"]) == m["jurisdiction_count"] == 12
    assert m["rows"][10] == [13.7, 12.2, 15.2, 14.7, 13.2, 16.2, 12, 12, 3, 3, 0, 0]          # 51059
    assert m["rows"][7] == [9.8, 8.3, 11.3, 10.8, 9.3, 12.3, 0, 0, 2, 2, -1, 0]               # 21067, backfilled one year
    assert m["rows"][3][6:10] == [None, None, 1, 1]                                            # state 51: no percentile, national rank 1
    s = json.loads((d / "metrics/stroke.json").read_text());      assert s["rows"][5] == [None] * 11 + [1]     # 09170 missing
    z = json.loads((d / "metrics/short-sleep.json").read_text()); assert z["rows"][0] == [None] * 11 + [2] and z["estimate_family"]["state"] is None

def test_catalog(mini_built):
    c = json.loads((d / "catalog.json").read_text())
    assert c["synthetic"] is True and c["counts"] == {"states": 4, "counties": 8, "measures": 32}
    dia = c["measures"][0]; assert dia["us"] == {"aa": [14.0, 13.8, 14.2], "cr": [15.0, 14.8, 15.2]} and dia["state_published"] is True
    assert [m["id"] for m in c["measures"] if not m["state_published"]] == ["short-sleep", "bp-medication", "any-disability"]

def test_schema_rejects_bad_metrics(mini_built, tmp_path):
    # copy metrics/diabetes.json; (a) set one row's status to 3, (b) drop one item from a row, (c) add an unknown top-level key
    # → validate(..., "metrics") raises jsonschema.ValidationError in each case
```

- [x] **Step 2: Run `uv run pytest tests/test_jsonio.py tests/test_emit_public.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `jsonio.py`, `emit_public.py`, the five schemas, and a first `pipeline/build.py` with `run_build(raw_dir, out_dir, cfg)` that calls Tasks 5–11 and `emit_public`; add the `mini_built` fixture (session-scoped).**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git add -A && git commit -m "feat: emit runtime data artifacts with JSON Schemas"`.

---

### Task 13: Build-only Factbook artifacts and their schemas

**Status:** Done — issue #13

**Files:**
- Create: `pipeline/emit_processed.py`, `schemas/processed-state.schema.json`, `schemas/processed-counties.schema.json`
- Modify: `pipeline/build.py`
- Test: `tests/test_emit_processed.py`

**Interfaces:**
- Produces: `def emit_processed(out_dir: Path, cfg, spine, obs, neighbors, peers, county_loc, state_loc, build_id: str) -> None`, writing under `out_dir/data/processed/`:

```jsonc
// states/<state_fips>.json
{"build_id": "...", "fips": "51", "name": "Virginia", "abbr": "VA", "slug": "virginia", "pop": 8715698, "land_area_sqmi": 567.6,
 "county_count": 3, "census_region": "south", "census_division": 5,
 "nchs_population": {"1": 234162, "2": 1167022, "3": 0, "4": 0, "5": 0, "6": 0},
 "locator": {"viewBox": "0 0 240 150", "focus": "M…Z", "backdrop": "M…Z"},
 "indicators": [{"measure_id": "diabetes", "status": "ok", "data_year": 2023, "backfilled": false,
                 "aa": {"value": 15.1, "lo": 14.1, "hi": 16.1, "rank": 1, "n_ranked": 4, "vs_us": "above"},
                 "cr": {"value": 16.1, "lo": 15.1, "hi": 17.1, "rank": 1, "n_ranked": 4, "vs_us": "above"}}],
 "counties": [{"fips": "51013", "name": "Arlington", "namelsad": "Arlington County", "slug": "arlington-county", "pop": 234162, "nchs": 1,
               "flagship": {"diabetes": 18.8, "obesity": 19.3, "smoking": 24.8, "routine-checkup": 26.8}}]}
// counties/<state_fips>.json
{"build_id": "...", "state_fips": "51",
 "locator": {"viewBox": "0 0 240 160", "paths": {"51013": "M…Z"}, "outside": {"11001": "M…Z"}},
 "counties": {"51059": {"fips": "51059", "name": "Fairfax", "namelsad": "Fairfax County", "slug": "fairfax-county",
     "state_fips": "51", "state_abbr": "VA", "state_slug": "virginia", "pop": 1141878, "land_area_sqmi": 509.7, "nchs": 2,
     "indicators": [{"measure_id": "diabetes", "status": "ok", "data_year": 2023, "backfilled": false,
                     "aa": {"value": 13.7, "lo": 12.2, "hi": 15.2, "rank": 3, "n_ranked": 3, "pct": 12, "vs_us": "similar"}, "cr": {…}}],
     "neighbors": [{"fips": "51013", "namelsad": "Arlington County", "state_abbr": "VA", "slug": "arlington-county", "state_slug": "virginia", "cross_state": false}],
     "peers": [{"fips": "51600", "namelsad": "Fairfax city", "state_abbr": "VA", "slug": "fairfax-city", "state_slug": "virginia", "pop": 25144, "basis": "state"}]}}}
```

Rules: `indicators` has 32 entries in catalog order. For a row that is not `ok`, `data_year` is null, `backfilled` is false, and `aa` and `cr` are null. For an `ok` row where one mode has no value, that mode is null. State `counties` are sorted by `namelsad` compared case-insensitively, then FIPS; `flagship` holds the age-adjusted value (or null) of each `default_flagship` measure. County neighbors are in FIPS order; peers keep Task 9's order. State indicator objects have no `pct` key. Schemas follow Task 12's conventions.

- [x] **Step 1: Write the failing tests**

```python
def test_files_and_schemas(mini_built):
    p = mini_built / "data" / "processed"
    assert sorted(f.name for f in (p / "states").iterdir()) == ["09.json", "11.json", "21.json", "51.json"]
    assert sorted(f.name for f in (p / "counties").iterdir()) == ["09.json", "11.json", "21.json", "51.json"]
    for f in (p / "states").iterdir():
        validate(f, "processed-state")
    for f in (p / "counties").iterdir():
        validate(f, "processed-counties")


def test_state_file(mini_built):
    va = json.loads((p / "states/51.json").read_text())
    assert va["county_count"] == 3 and va["nchs_population"] == {
        "1": 234162,
        "2": 1167022,
        "3": 0,
        "4": 0,
        "5": 0,
        "6": 0,
    }
    assert va["indicators"][0]["aa"] == {
        "value": 15.1,
        "lo": 14.1,
        "hi": 16.1,
        "rank": 1,
        "n_ranked": 4,
        "vs_us": "above",
    }
    sleep = next(i for i in va["indicators"] if i["measure_id"] == "short-sleep")
    assert sleep == {
        "measure_id": "short-sleep",
        "status": "not_published",
        "data_year": None,
        "backfilled": False,
        "aa": None,
        "cr": None,
    }
    assert [c["fips"] for c in va["counties"]] == [
        "51013",
        "51600",
        "51059",
    ]  # case-insensitive namelsad: Arlington County, Fairfax city, Fairfax County
    ky = json.loads((p / "states/21.json").read_text())
    assert (ky["indicators"][0]["data_year"], ky["indicators"][0]["backfilled"]) == (2022, True)


def test_county_file(mini_built):
    va = json.loads((p / "counties/51.json").read_text())
    fx = va["counties"]["51059"]
    assert fx["indicators"][0]["aa"] == {
        "value": 13.7,
        "lo": 12.2,
        "hi": 15.2,
        "rank": 3,
        "n_ranked": 3,
        "pct": 12,
        "vs_us": "similar",
    }
    assert [n["fips"] for n in fx["neighbors"]] == ["51013", "51600"]
    assert va["counties"]["51013"]["neighbors"][0] == {
        "fips": "11001",
        "namelsad": "District of Columbia",
        "state_abbr": "DC",
        "slug": "district-of-columbia",
        "state_slug": "district-of-columbia",
        "cross_state": True,
    }
    assert [(q["fips"], q["basis"]) for q in fx["peers"]] == [("51600", "state")]
    dc = json.loads((p / "counties/11.json").read_text())["counties"]["11001"]
    assert dc["indicators"][0]["aa"]["rank"] == 1 and dc["indicators"][0]["aa"]["n_ranked"] == 1
    assert [(q["fips"], q["basis"]) for q in dc["peers"]] == [("21111", "nation"), ("51013", "nation")]
    ct = json.loads((p / "counties/09.json").read_text())["counties"]["09170"]
    assert next(i for i in ct["indicators"] if i["measure_id"] == "stroke")["status"] == "missing"
```

- [x] **Step 2: Run `uv run pytest tests/test_emit_processed.py -v`** — expected: FAIL.
- [x] **Step 3: Implement `emit_processed.py` and the two schemas; call it from `run_build`.**
- [x] **Step 4: Run the same command** — expected: PASS.
- [x] **Step 5: Commit** — `git add -A && git commit -m "feat: emit build-only state and county Factbook data"`.

---

### Task 14: Build command, determinism, committed fixture

**Status:** Done — issue #14

**Files:**
- Modify: `pipeline/build.py`, `pipeline/cli.py`
- Create: `fixtures/mini/` (generated), `fixtures/mini/README.md`
- Test: `tests/test_build.py`

**Interfaces:**
- Produces:
  - `def run_build(raw_dir: Path, out_dir: Path, cfg: Config) -> str` — returns the `build_id`. Before writing, deletes `out_dir/public/data` and `out_dir/data/processed` if they exist. After writing, validates every output file against its schema. Raises `ConfigError` when `cfg.sources["synthetic"]` is false and `places.us_row_derivation` is empty.
  - `uv run pipeline build [--sources pipeline/config/sources.yaml] [--raw data/raw] [--out .]`, printing the `build_id` and the file count.
- `fixtures/mini/README.md`: three lines — the data is synthetic, it is generated by `uv run pipeline build --sources tests/raw_mini/sources.yaml --raw tests/raw_mini --out fixtures/mini`, and it must not be edited by hand.

- [x] **Step 1: Write the failing tests**

```python
def tree(root): return {p.relative_to(root).as_posix(): p.read_bytes() for p in sorted(root.rglob("*")) if p.is_file() and p.name != "README.md"}

def test_two_builds_are_byte_identical(mini_raw, mini_cfg, tmp_path):
    run_build(mini_raw, tmp_path / "a", mini_cfg); run_build(mini_raw, tmp_path / "b", mini_cfg)
    assert tree(tmp_path / "a") == tree(tmp_path / "b")

def test_committed_fixture_is_current(mini_raw, mini_cfg, tmp_path):
    run_build(mini_raw, tmp_path, mini_cfg)
    assert tree(tmp_path) == tree(Path("fixtures/mini"))

def test_build_removes_stale_output(mini_raw, mini_cfg, tmp_path):
    stale = tmp_path / "public" / "data" / "metrics" / "retired-measure.json"; stale.parent.mkdir(parents=True); stale.write_text("{}")
    keep = tmp_path / "public" / "other.txt"; keep.write_text("x")
    run_build(mini_raw, tmp_path, mini_cfg)
    assert not stale.exists() and keep.exists()

def test_real_build_requires_us_row_derivation(mini_raw, tmp_path):
    # mini sources.yaml copied with synthetic: false and us_row_derivation: "" → ConfigError mentioning "us_row_derivation"

def test_cli_build(tmp_path):
    r = subprocess.run(["uv", "run", "pipeline", "build", "--sources", "tests/raw_mini/sources.yaml", "--raw", "tests/raw_mini", "--out", str(tmp_path)], capture_output=True, text=True)
    assert r.returncode == 0 and "fixture-a+fixture-b-" in r.stdout
```

- [x] **Step 2: Run `uv run pytest tests/test_build.py -v`** — expected: FAIL (`fixtures/mini` missing, stale file kept).
- [x] **Step 3: Finish `run_build` and the CLI command, then generate the fixture** with the command in the README above and write `fixtures/mini/README.md`.
- [x] **Step 4: Run `uv run pytest -v`** (whole offline suite) — expected: PASS.
- [x] **Step 5: Commit** — `git add -A && git commit -m "feat: add build command and committed synthetic fixture"`.

---

### Task 15: Real build, invariants, CI

**Status:** Done — issue #15

**Files:**
- Create: `tests/test_real_invariants.py`, `.github/workflows/pipeline.yml`
- Modify: `README.md` (add a "Data pipeline" section: the three commands, what each needs, where output goes)

**Interfaces:**
- Consumes: a real build in the repository root (`data/processed/`, `public/data/`), produced by `uv run pipeline fetch && uv run pipeline build`.

- [x] **Step 1: Write the invariant tests** (all marked `@pytest.mark.real`; a module-level fixture skips them when `public/data/catalog.json` is absent). Load everything once, then assert each Section 5.9 item:

```python
def test_counts(real):            assert real.catalog["counts"] == {"states": 51, "counties": 3144, "measures": 32} and real.catalog["jurisdiction_count"] == 3195
def test_build_ids_agree(real):   # catalog, search-index, jurisdictions, all 32 metrics files, all 102 processed files share one build_id
def test_values_in_range(real):   # every ok metrics row: 0 <= lo <= val <= hi <= 100 for each non-null mode
def test_no_number_on_non_ok_rows(real):   # status 1 or 2 → the other 11 items are all None
def test_ranks_only_on_ok_rows(real):      # for each state and measure, county aa_rank values are a competition ranking of exactly the counties with an aa value
def test_percentiles(real):                # county aa_pct in 0..99; min is 0 for every measure
def test_kentucky_pennsylvania_backfill(real):
    # late = the measures whose catalog data_year equals the largest data_year in the catalog (27 expected)
    # for all 187 counties with fips starting "21" or "42": status 0 and yr_offset < 0 on every late measure, yr_offset == 0 on the other five
def test_slugs_unique_within_state(real)
def test_neighbors_and_peers_exist(real)   # every referenced fips is in jurisdictions.json; no county lists itself
def test_every_county_has_geometry(real)   # topology counties ids == spine county fips set; every arc list non-empty; decoded bbox within [0, 975] × [0, 610]
def test_state_not_published_matches_config(real)   # measures with state_published false ↔ every state row status 2, and no others
def test_size_budgets(real):
    files = [p for p in Path("public/data").rglob("*") if p.is_file()]
    assert len(files) < 40
    assert sum(len(gzip.compress(p.read_bytes(), 9)) for p in files) < 2 * 1024 * 1024
    assert len(gzip.compress(Path("public/data/geo/us-albers.topo.json").read_bytes(), 9)) <= 250_000
def test_us_row_derivation_recorded(real): assert real.catalog["provenance"]["places_us_row_derivation"].strip()
```

- [x] **Step 2: Run the real build** — `uv run pipeline fetch`, then `uv run pipeline build`. Expected: it prints a `build_id` beginning `2025+2024-` and a file count. If a `DataIntegrityError` or `SourceFormatError` appears, the upstream data has a case the mini inputs do not model: add that case to `tools/make_raw_mini.py` and a test in the owning task's test file before changing the loader.
- [x] **Step 3: Run `uv run pytest -m real -v`** — expected: PASS. Tune TopoJSON quantisation and simplification in `geo/topo.py` until `test_size_budgets` passes, then re-run `uv run pytest` to confirm the offline suite and the committed fixture are unchanged (regenerate and commit the fixture if the topology changed).
- [x] **Step 4: Run the build a second time into a temporary folder** — `uv run pipeline build --out /tmp/ea-second` — and confirm `diff -r public/data /tmp/ea-second/public/data && diff -r data/processed /tmp/ea-second/data/processed` prints nothing.
- [x] **Step 5: Add `.github/workflows/pipeline.yml`** with two jobs, using the current major versions of `actions/checkout`, `astral-sh/setup-uv` and `actions/cache`:
  - `test` — on `push` and `pull_request`: `uv sync --locked`, `uv run ruff check`, `uv run pytest`.
  - `full-build` — on `workflow_dispatch` and a weekly `schedule`: restore `data/raw/` from a cache keyed on `hashFiles('pipeline/config/sources.yaml')`, `uv run pipeline fetch`, `uv run pipeline build`, `uv run pytest -m real`.
- [x] **Step 6: Update `README.md` and commit** — `git add -A && git commit -m "ci: add pipeline tests, real-output invariants and workflows"`.

---

## Follow-up Tasks (from the whole-branch review)

The whole-branch review of pull request #16 left nine minor findings. They were triaged on 2026-12-04 by one question: does it need fixing before the next leg starts building on this one? Six do, because they concern the pipeline's own guarantees or the file contract the next legs read, and are Tasks 16–21 below. The rest wait for the plan they belong to:

| Finding | Belongs in | Issue |
| :--- | :--- | :--- |
| The runtime row has no within-state count for "Xth highest of N" | Leg 3 (Explorer design) | #23 |
| 15 counties have outlines that touch themselves after simplification | Leg 3 (Explorer hit-testing) | #24 |
| Download checksums are recorded but never read back | Leg 2 (deploy workflow) | #25 |
| Real-data tests hard-code facts about the 2025 release | The plan for adopting the next CDC release | #26 |

Each task below follows the same rules as Tasks 1–15: test first, watch it fail, then implement.

---

### Task 16: Name the county and measure on malformed upstream numbers

**Status:** Done — issue #17

**Files:**
- Modify: `pipeline/places.py`, `pipeline/brfss.py`
- Test: `tests/test_places.py`, `tests/test_brfss.py`

**Interfaces:**
- Produces: `pipeline.places.parse_number(text: str | None, where: str, column: str) -> float | None` and `parse_year(text: str | None, where: str) -> int`, both raising `DataIntegrityError(f"{where}: ...")`. `brfss.py` uses the same two functions. `to_number` is removed.

Rules: a blank number is `None`; anything else that is not a number raises. A year that is blank or not a whole number raises. A confidence limit below 0 or above 100 raises, like a value outside that range already does. `where` names the file, the location and the measure, as existing errors do.

- [x] **Step 1: Write the failing tests**

```python
# tests/test_places.py — each copies mini_raw, edits the 51059 / DIABETES / age-adjusted line of places_primary.csv
def test_non_numeric_value_names_the_county():        # data_value "13.7" -> "n/a"      => DataIntegrityError with "51059", "DIABETES", "n/a"
def test_blank_year_names_the_county():               # year "2023" -> ""               => DataIntegrityError with "51059" and "year"
def test_confidence_limit_below_zero_fails():         # low_confidence_limit "12.2" -> "-1.0" => DataIntegrityError with "51059"
def test_confidence_limit_above_hundred_fails():      # high_confidence_limit "15.2" -> "101.0" => DataIntegrityError with "51059"
# tests/test_brfss.py
def test_non_numeric_value_names_the_state():         # VA diabetes crude data_value "16.1" -> "*" => DataIntegrityError with "VA"
```

- [x] **Step 2: Run `uv run pytest tests/test_places.py tests/test_brfss.py -q`** — expected: the five new tests FAIL (four with `ValueError` or no error).
- [x] **Step 3: Implement the two parsing functions and use them in both loaders.**
- [x] **Step 4: Run `uv run pytest -q`** — expected: PASS.
- [x] **Step 5: Commit** — `fix: name the county and measure on malformed upstream numbers`.

---

### Task 17: Tighten the real-data and antimeridian tests

**Status:** Done — issue #18

**Files:**
- Modify: `tests/test_real_invariants.py`, `tests/test_albers_usa.py`

No pipeline code changes. Each new assertion must be shown to bite: before relying on it, break the thing it guards in a scratch copy (or reason from a value that would fail) and confirm the test fails.

- [x] **Step 1: Strengthen `tests/test_albers_usa.py::test_antimeridian_feature_stays_whole`** — replace the "at most one part" check with `assert not g.is_empty and g.geom_type == "Polygon"`.
- [x] **Step 2: In `tests/test_real_invariants.py`:**
  - `test_kentucky_pennsylvania_backfill`: for each later-year measure, all 187 counties share one `yr_offset`, it is `-1` or `-2`, and exactly four measures (the ones BRFSS asks in odd years only) have `-2`.
  - `test_ranks_only_on_ok_rows`: check `cr_rank` (row index 9 against values at index 3) exactly as `aa_rank` is checked.
  - new `test_percentiles_follow_the_formula`: for every measure and both modes, recompute each county's percentile as `min(100 * (number of strictly lower values) // N, 99)` with `bisect` on the sorted values, independent of `pipeline.stats`, and compare with the file.
  - new `test_aleutians_west_keeps_every_island_together` (changed during the task: the real boundary file cuts no island at ±180°, so a seam check could never fail): load `02016` from the real boundary file, confirm it has islands in both hemispheres, project it with `AlbersUsa`, and assert that no island is lost and that the projected chain is compact.
- [x] **Step 3: Run `uv run pytest -q` and `uv run pytest -m real -q`** — expected: PASS.
- [x] **Step 4: Commit** — `test: tighten real-data and antimeridian checks`.

---

### Task 18: Document the data contract in the schemas

**Status:** Done — issue #19

**Files:**
- Modify: all seven `schemas/*.schema.json`, `pipeline/emit_public.py`
- Test: `tests/test_schemas.py` (new), `tests/test_emit_public.py`

**Interfaces:**
- Produces: `search-index.json` gains `"columns": ["fips", "name", "namelsad", "state_abbr", "slug", "pop", "nchs"]`, fixed by `const` in its schema, between `build_id` and `places`. `pipeline.emit_public.SEARCH_COLUMNS` holds the list.

Rules: every schema has a top-level `description`, and every property directly under its top-level `properties` has one. Three behaviours must be stated in the description of the field they affect: (1) in `metrics` rows and in processed indicators, a row with status `ok` may have one adjustment mode null, because CDC sometimes withholds one mode; (2) in `jurisdictions`, a `bbox` has west greater than east when the area crosses the antimeridian (Alaska and Aleutians West), and `albers` x can be negative for Alaska; (3) in `metrics`, the meaning of each column, of the three status codes, and that a county's within-state rank count is the number of rows with a value in that state.

- [x] **Step 1: Write the failing tests**

```python
# tests/test_schemas.py
SCHEMAS = sorted(Path("schemas").glob("*.schema.json"))


def test_there_are_seven_schemas():
    assert len(SCHEMAS) == 7


@pytest.mark.parametrize("path", SCHEMAS, ids=lambda p: p.stem)
def test_schema_and_its_top_level_properties_are_described(path):
    schema = json.loads(path.read_text())
    assert len(schema.get("description", "")) > 40
    undocumented = [name for name, prop in schema["properties"].items() if not prop.get("description")]
    assert undocumented == []


def test_contract_surprises_are_written_down():
    text = lambda name: Path(f"schemas/{name}.schema.json").read_text()
    assert "antimeridian" in text("jurisdictions") and "negative" in text("jurisdictions")
    assert (
        "withholds" in text("metrics")
        and "withholds" in text("processed-counties")
        and "withholds" in text("processed-state")
    )


# tests/test_emit_public.py
def test_search_index_names_its_columns(data_dir):
    s = load(data_dir / "search-index.json")
    assert s["columns"] == ["fips", "name", "namelsad", "state_abbr", "slug", "pop", "nchs"]
    assert all(len(place) == len(s["columns"]) for place in s["places"])
```

- [x] **Step 2: Run `uv run pytest tests/test_schemas.py tests/test_emit_public.py -q`** — expected: FAIL.
- [x] **Step 3: Add the descriptions and the `columns` list; regenerate `fixtures/mini`; update spec Section 5.4 B's `search-index.json` entry.**
- [x] **Step 4: Run `uv run pytest -q`** — expected: PASS.
- [x] **Step 5: Commit** — `docs: describe the data contract in the schemas`.

---

### Task 19: Give jurisdictions.json the full county name

**Status:** Done — issue #20

**Files:**
- Modify: `pipeline/emit_public.py`, `schemas/jurisdictions.schema.json`
- Test: `tests/test_emit_public.py`, `tests/test_real_invariants.py`

**Interfaces:**
- Produces: `JURISDICTION_COLUMNS = ["fips", "level", "name", "namelsad", "state_abbr", "slug", "state_slug", "pop", "nchs", "census_region", "bbox", "albers"]` (12 columns; `namelsad` added after `name`). For a state row `namelsad` equals `name`.

- [x] **Step 1: Write the failing tests**

```python
# tests/test_emit_public.py
def test_jurisdictions_carry_the_full_name(data_dir):
    j = load(data_dir / "geo/jurisdictions.json")
    assert j["columns"][2:4] == ["name", "namelsad"]
    by_fips = {r[0]: dict(zip(j["columns"], r, strict=True)) for r in j["rows"]}
    assert (by_fips["51059"]["name"], by_fips["51059"]["namelsad"]) == ("Fairfax", "Fairfax County")
    assert (by_fips["51600"]["name"], by_fips["51600"]["namelsad"]) == ("Fairfax", "Fairfax city")
    assert by_fips["11"]["namelsad"] == "District of Columbia"


# tests/test_real_invariants.py
def test_full_names_are_unique_within_a_state(real):
    seen = set()
    for p in real.places:
        if p["level"] == "county":
            key = (p["fips"][:2], p["namelsad"])
            assert key not in seen, key
            seen.add(key)
```

- [x] **Step 2: Run `uv run pytest tests/test_emit_public.py -q`** — expected: the new test FAILS.
- [x] **Step 3: Add the column and update the schema (12 items; describe the new column); regenerate `fixtures/mini`; update spec Section 5.4 B's `jurisdictions.json` field list.**
- [x] **Step 4: Run `uv run pytest -q`; rebuild the real data and run `uv run pytest -m real -q`** — expected: PASS, with `public/data/` still under 2 MiB gzipped.
- [x] **Step 5: Commit** — `feat: add full county names to jurisdictions.json`.

---

### Task 20: Add a relative bar to the source verification

**Status:** Done — issue #21

**Files:**
- Modify: `pipeline/verify.py`, `pipeline/config/source_verification.json` (rewritten by the live run)
- Test: `tests/test_verify.py`

**Interfaces:**
- Produces:
  ```python
  MAX_RELATIVE_DIFF = 0.15
  def agreement(brfss_by_state, county_mean_by_state) -> dict
      # adds "median_state_value" (median of the BRFSS values over the common states, 2 dp) and
      # "relative_diff" (median_abs_diff / median_state_value, 3 dp; None when there are no common states)
  def verdict(n_states_cr: int, n_states_aa: int, median_abs_diff: float | None, relative_diff: float | None) -> str
      # "verified" needs coverage, median_abs_diff <= 2.0 AND relative_diff <= 0.15
  ```
- The report records `median_state_value` and `relative_diff` per measure, and `max_relative_diff` under `thresholds`.

Why 0.15: on the 2026-12-04 run the 29 verified mappings had relative differences up to 0.10 (All Teeth Lost), and the wrong angina-only heart disease mapping (2.31 points on a 4.0% measure) would be 0.58.

- [x] **Step 1: Write the failing tests**

```python
def test_agreement_reports_the_relative_difference():
    a = agreement({"OH": 4.0, "TX": 4.0, "CA": 4.0}, {"OH": 6.3, "TX": 6.3, "CA": 6.4})
    assert a == {"n_states": 3, "median_abs_diff": 2.3, "median_state_value": 4.0, "relative_diff": 0.575}


def test_verdict_needs_both_bars():
    assert verdict(49, 49, 1.9, 0.03) == "verified"  # a common measure: 1.9 points on about 60%
    assert verdict(49, 49, 1.9, 0.48) == "failed"  # the same gap on a 4% measure
    assert verdict(49, 49, 0.3, 0.15) == "verified" and verdict(49, 49, 0.3, 0.151) == "failed"
    assert verdict(49, 49, 2.1, 0.01) == "failed" and verdict(0, 0, None, None) == "failed"
```
  Update the existing `verdict` and `agreement` tests for the new signature and keys.

- [x] **Step 2: Run `uv run pytest tests/test_verify.py -q`** — expected: FAIL.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run `uv run pytest -q`** — expected: PASS.
- [x] **Step 5: Run `uv run pipeline verify-sources` live** — expected: 29 verified, 3 not_published, 0 failed. If a mapping that passed before now fails, do not loosen the bar to make it pass: read the question and measure definitions as in Task 2, Step 5, and **stop and report to the Partner** if it cannot be resolved.
- [x] **Step 6: Commit** — `feat: add a relative bar to the source verification`.

---

### Task 21: Keep the previous output when a build fails

**Status:** Done — issue #22

**Files:**
- Modify: `pipeline/build.py`
- Test: `tests/test_build.py`

**Interfaces:**
- `run_build(raw_dir, out_dir, cfg) -> str` is unchanged for callers. Internally it writes everything under `out_dir/.pipeline-staging/`, validates every file there, then replaces `out_dir/public/data` and `out_dir/data/processed` with the staged folders and removes the staging folder. On any error the staging folder is removed and the two output folders are left exactly as they were.

- [x] **Step 1: Write the failing tests**

```python
def test_failed_build_keeps_previous_output(mini_raw, mini_cfg, tmp_path):
    out = tmp_path / "out"
    run_build(mini_raw, out, mini_cfg)
    before = tree(out)
    raw = copy_raw(mini_raw, tmp_path)  # then duplicate one PLACES line so the build fails late
    edit_lines(
        raw / "places_primary.csv", lambda ln: [ln, ln] if ",51059," in ln and ",DIABETES," in ln else ln
    )
    with pytest.raises(DataIntegrityError):
        run_build(raw, out, mini_cfg)
    assert tree(out) == before and not (out / ".pipeline-staging").exists()


def test_successful_build_leaves_no_staging_folder(mini_raw, mini_cfg, tmp_path):
    run_build(mini_raw, tmp_path, mini_cfg)
    assert not (tmp_path / ".pipeline-staging").exists()


def test_leftover_staging_folder_is_cleared(mini_raw, mini_cfg, tmp_path):
    junk = tmp_path / ".pipeline-staging" / "public" / "data" / "junk.json"
    junk.parent.mkdir(parents=True)
    junk.write_text("{}")
    run_build(mini_raw, tmp_path, mini_cfg)
    assert (
        not (tmp_path / "public" / "data" / "junk.json").exists()
        and not (tmp_path / ".pipeline-staging").exists()
    )
```

- [x] **Step 2: Run `uv run pytest tests/test_build.py -q`** — expected: the first test FAILS (previous output was wiped).
- [x] **Step 3: Implement the staging folder.**
- [x] **Step 4: Run `uv run pytest -q`** — expected: PASS, including the existing stale-output and fixture tests.
- [x] **Step 5: Commit** — `fix: keep the previous output when a build fails`.

---

## Done When

Tasks 16–21 are complete, and every Subsystem 1 bullet in spec Section 5.9 holds: the real build succeeds and repeats byte-identically (Task 15, Steps 2 and 4); all outputs and `fixtures/mini/` validate against `schemas/` (Tasks 12–14); the invariants and size budgets pass (Task 15, Step 3); and `wave1_measures.yaml` plus `source_verification.json` and `catalog.json` record the verified mappings and the US row derivation (Task 2).
