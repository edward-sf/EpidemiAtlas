"""Invariants of a full real build (spec Section 5.9, Subsystem 1).

Run after `uv run pipeline fetch && uv run pipeline build`:

    uv run pytest -m real

Skipped when the repository root holds no real build.
"""

import bisect
import gzip
import json
from collections import defaultdict
from pathlib import Path
from types import SimpleNamespace

import pytest

from pipeline.config import load_config
from pipeline.jsonio import validate

pytestmark = pytest.mark.real

PUBLIC = Path("public/data")
PROCESSED = Path("data/processed")
BACKFILLED_STATES = ("21", "42")  # Kentucky and Pennsylvania missed the later survey year
LEFT_EDGE = -65.1  # where d3's Alaska inset is clipped; see test_every_county_has_geometry


def load(path: Path):
    return json.loads(path.read_text())


@pytest.fixture(scope="module")
def real():
    if not (PUBLIC / "catalog.json").exists():
        pytest.skip("no real build in public/data; run `uv run pipeline fetch && uv run pipeline build`")
    catalog = load(PUBLIC / "catalog.json")
    if catalog["synthetic"]:
        pytest.skip("public/data holds a synthetic build, not a real one")
    jurisdictions = load(PUBLIC / "geo/jurisdictions.json")
    places = [dict(zip(jurisdictions["columns"], row, strict=True)) for row in jurisdictions["rows"]]
    return SimpleNamespace(
        cfg=load_config(),
        catalog=catalog,
        jurisdictions=jurisdictions,
        places=places,
        fips=[p["fips"] for p in places],
        metrics={m["id"]: load(PUBLIC / f"metrics/{m['id']}.json") for m in catalog["measures"]},
        states={p.stem: load(p) for p in sorted((PROCESSED / "states").glob("*.json"))},
        counties={p.stem: load(p) for p in sorted((PROCESSED / "counties").glob("*.json"))},
        topo=load(PUBLIC / "geo/us-albers.topo.json"),
    )


def test_counts(real):
    assert real.catalog["counts"] == {"states": 51, "counties": 3144, "measures": 32}
    assert real.catalog["jurisdiction_count"] == 3195 == len(real.places)
    assert [p["level"] for p in real.places] == ["state"] * 51 + ["county"] * 3144
    assert real.fips[:51] == sorted(real.fips[:51]) and real.fips[51:] == sorted(real.fips[51:])
    assert len(real.states) == 51 and len(real.counties) == 51


def test_build_ids_agree(real):
    ids = {
        real.catalog["build_id"],
        real.jurisdictions["build_id"],
        load(PUBLIC / "search-index.json")["build_id"],
    }
    ids |= {m["build_id"] for m in real.metrics.values()}
    ids |= {s["build_id"] for s in real.states.values()} | {c["build_id"] for c in real.counties.values()}
    assert len(ids) == 1
    assert all(m["jurisdiction_count"] == 3195 and len(m["rows"]) == 3195 for m in real.metrics.values())


def test_every_output_matches_its_schema(real):
    validate(PUBLIC / "catalog.json", "catalog")
    validate(PUBLIC / "search-index.json", "search-index")
    validate(PUBLIC / "geo/jurisdictions.json", "jurisdictions")
    validate(PUBLIC / "geo/us-albers.topo.json", "topology")
    for measure_id in real.metrics:
        validate(PUBLIC / f"metrics/{measure_id}.json", "metrics")
    for state_fips in real.states:
        validate(PROCESSED / f"states/{state_fips}.json", "processed-state")
        validate(PROCESSED / f"counties/{state_fips}.json", "processed-counties")


def test_values_in_range(real):
    for measure_id, doc in real.metrics.items():
        for fips, row in zip(real.fips, doc["rows"], strict=True):
            if row[11] != 0:
                continue
            for value, lo, hi in (row[0:3], row[3:6]):
                if value is None:
                    continue
                assert 0 <= value <= 100, (measure_id, fips, value)
                if lo is not None and hi is not None:
                    assert 0 <= lo <= value <= hi <= 100, (measure_id, fips, lo, value, hi)


def test_no_number_on_non_ok_rows(real):
    for measure_id, doc in real.metrics.items():
        for fips, row in zip(real.fips, doc["rows"], strict=True):
            if row[11] != 0:
                assert row[:11] == [None] * 11, (measure_id, fips)
            else:
                assert row[0] is not None or row[3] is not None, (measure_id, fips)


def test_county_values_are_always_present_or_missing_never_unpublished(real):
    for measure_id, doc in real.metrics.items():
        statuses = {row[11] for row in doc["rows"][51:]}
        assert statuses <= {0, 1}, measure_id


def expected_ranks(values: list[float]) -> list[int]:
    """Competition ranking, 1 = highest, worked out here rather than taken from the pipeline."""
    return [1 + sum(1 for other in values if other > value) for value in values]


@pytest.mark.parametrize("mode,value_at,rank_at", [("aa", 0, 8), ("cr", 3, 9)])
def test_ranks_only_on_ok_rows(real, mode, value_at, rank_at):
    for measure_id, doc in real.metrics.items():
        by_state: dict[str, list[tuple[float, int]]] = defaultdict(list)
        for fips, row in zip(real.fips[51:], doc["rows"][51:], strict=True):
            if row[value_at] is None:
                assert row[rank_at] is None, (measure_id, mode, fips)
            else:
                by_state[fips[:2]].append((row[value_at], row[rank_at]))
        for state_fips, pairs in by_state.items():
            values, ranks = [v for v, _ in pairs], [r for _, r in pairs]
            assert ranks == expected_ranks(values), (measure_id, mode, state_fips)
        state_pairs = [(row[value_at], row[rank_at]) for row in doc["rows"][:51] if row[value_at] is not None]
        assert [r for _, r in state_pairs] == expected_ranks([v for v, _ in state_pairs]), (measure_id, mode)
        missing_rank = [row for row in doc["rows"][:51] if row[value_at] is None and row[rank_at] is not None]
        assert not missing_rank, (measure_id, mode)


def test_percentiles(real):
    for measure_id, doc in real.metrics.items():
        county = [row[6] for row in doc["rows"][51:] if row[0] is not None]
        assert min(county) == 0 and max(county) <= 99, measure_id
        assert all(row[6] is None and row[7] is None for row in doc["rows"][:51]), measure_id


@pytest.mark.parametrize("mode,value_at,pct_at", [("aa", 0, 6), ("cr", 3, 7)])
def test_percentiles_follow_the_formula(real, mode, value_at, pct_at):
    # spec 5.3: floor(100 x (counties with a strictly lower value) / N), capped at 99
    for measure_id, doc in real.metrics.items():
        county_rows = [row for row in doc["rows"][51:] if row[value_at] is not None]
        ordered = sorted(row[value_at] for row in county_rows)
        n = len(ordered)
        for row in county_rows:
            expected = min(100 * bisect.bisect_left(ordered, row[value_at]) // n, 99)
            assert row[pct_at] == expected, (measure_id, mode, row[value_at], row[pct_at], expected)
        assert all(row[pct_at] is None for row in doc["rows"][51:] if row[value_at] is None), (
            measure_id,
            mode,
        )


def test_kentucky_pennsylvania_backfill(real):
    years = {m["id"]: m["data_year"] for m in real.catalog["measures"]}
    latest = max(years.values())
    late = {measure_id for measure_id, year in years.items() if year == latest}
    assert len(late) == 27 and len(years) - len(late) == 5
    affected = [
        (i, fips) for i, fips in enumerate(real.fips) if len(fips) == 5 and fips[:2] in BACKFILLED_STATES
    ]
    assert len(affected) == 187
    for measure_id, doc in real.metrics.items():
        for i, fips in affected:
            row = doc["rows"][i]
            assert row[11] == 0, (measure_id, fips)
            if measure_id not in late:
                assert row[10] == 0, (measure_id, fips, row[10])
    # Every county of the two states steps back the same distance for a given measure: one survey
    # year for most, two for the four measures BRFSS asks in odd years only.
    offsets = {}
    for measure_id in late:
        found = {real.metrics[measure_id]["rows"][i][10] for i, _fips in affected}
        assert len(found) == 1, (measure_id, found)
        offsets[measure_id] = found.pop()
    assert set(offsets.values()) == {-1, -2}
    assert sorted(m for m, offset in offsets.items() if offset == -2) == [
        "bp-medication", "cholesterol-screening", "high-blood-pressure", "high-cholesterol",
    ]  # fmt: skip


def test_only_those_two_states_are_backfilled(real):
    for measure_id, doc in real.metrics.items():
        for fips, row in zip(real.fips, doc["rows"], strict=True):
            if len(fips) == 5 and fips[:2] not in BACKFILLED_STATES:
                assert row[10] in (0, None), (measure_id, fips)


def test_counties_cdc_suppressed_are_missing_not_backfilled(real):
    # CDC blanks a county it considers too small to estimate (in the 2025 release: Loving County,
    # Texas, population under 50, on every measure). Those cells are missing; the earlier release's
    # figures are not shown in their place, and they take no part in ranks.
    missing: dict[str, int] = defaultdict(int)
    for doc in real.metrics.values():
        for fips, row in zip(real.fips[51:], doc["rows"][51:], strict=True):
            if row[11] == 1:
                missing[fips] += 1
    assert len(missing) <= 5, sorted(missing)
    assert all(fips[:2] not in BACKFILLED_STATES for fips in missing)
    assert all(count == 32 for count in missing.values()), dict(missing)


def test_slugs_unique_within_state(real):
    seen: dict[tuple[str, str], str] = {}
    for place in real.places:
        if place["level"] != "county":
            continue
        key = (place["fips"][:2], place["slug"])
        assert key not in seen, (place["fips"], seen.get(key))
        seen[key] = place["fips"]
    state_slugs = [p["slug"] for p in real.places if p["level"] == "state"]
    assert len(set(state_slugs)) == 51
    by_fips = {p["fips"]: p for p in real.places}
    assert by_fips["51059"]["slug"] == "fairfax-county" and by_fips["51600"]["slug"] == "fairfax-city"
    assert by_fips["24510"]["slug"] == "baltimore-city" and by_fips["29510"]["slug"] == "st-louis-city"
    assert by_fips["11"]["slug"] == by_fips["11001"]["slug"] == "district-of-columbia"
    assert by_fips["09110"]["slug"] == "capitol-planning-region"


def test_full_names_are_unique_within_a_state(real):
    seen = set()
    for place in real.places:
        if place["level"] == "county":
            key = (place["fips"][:2], place["namelsad"])
            assert key not in seen, key
            seen.add(key)
    # the bare name alone is not enough: Virginia has a Fairfax County and a Fairfax city
    bare = [(p["fips"][:2], p["name"]) for p in real.places if p["level"] == "county"]
    assert len(set(bare)) < len(bare)


def test_neighbors_and_peers_exist(real):
    known = set(real.fips)
    without_neighbors = []
    for state in real.counties.values():
        for fips, county in state["counties"].items():
            linked = [n["fips"] for n in county["neighbors"]] + [p["fips"] for p in county["peers"]]
            assert set(linked) <= known and fips not in linked, fips
            assert len(county["peers"]) <= 6
            assert all(n["cross_state"] == (n["fips"][:2] != fips[:2]) for n in county["neighbors"])
            if not county["neighbors"]:
                without_neighbors.append(fips)
    # only islands have no bordering county (Hawaii, Nantucket, San Juan and the like)
    assert len(without_neighbors) < 15, without_neighbors
    dc_peers = real.counties["11"]["counties"]["11001"]["peers"]
    assert len(dc_peers) == 6 and {p["basis"] for p in dc_peers} == {"nation"}


def test_every_county_has_geometry(real):
    counties = real.topo["objects"]["counties"]["geometries"]
    assert [g["id"] for g in counties] == real.fips[51:]
    assert all(g["arcs"] for g in counties)
    assert [g["id"] for g in real.topo["objects"]["states"]["geometries"]] == real.fips[:51]
    assert real.topo["objects"]["state_borders"]["geometries"][0]["arcs"]
    # The frame is 975 x 610, except that Alaska's inset runs past the left edge: d3 clips it at
    # x = 487.5 - 0.425 * 1300 = -65, and the Aleutians reach about -57.7 (the same as us-atlas).
    west, south, east, north = real.topo["bbox"]
    assert LEFT_EDGE <= west < 0 < east <= 975 and 0 <= south < north <= 610
    for place in real.places:
        x, y, w, h = place["albers"]
        assert LEFT_EDGE <= x and x + w <= 975.1 and 0 <= y and y + h <= 610.1 and w > 0 and h > 0, place[
            "fips"
        ]
    outside_frame = {p["fips"][:2] for p in real.places if p["albers"][0] < 0}
    assert outside_frame == {"02"}
    for state in real.counties.values():
        assert all(path.startswith("M") for path in state["locator"]["paths"].values()), state["state_fips"]


def test_aleutians_west_keeps_every_island_together(real):
    # Aleutians West (02016) has islands on both sides of the antimeridian. The real file does not
    # cut any island at +/-180, so there is no seam to look for; what can go wrong is the eastern-
    # hemisphere islands being projected to the far side of the map and clipped away.
    import geopandas as gpd

    from pipeline.geo.albers_usa import AlbersUsa

    by_fips = {p["fips"]: p for p in real.places}
    west, _south, east, _north = by_fips["02016"]["bbox"]
    assert west > 0 > east
    boundaries = gpd.read_file(Path("data/raw") / real.cfg.sources["boundaries"]["filename"]).to_crs(4326)
    shape = boundaries[boundaries["GEOID"] == "02016"].geometry.iloc[0]
    assert any(p.bounds[0] > 0 for p in shape.geoms) and any(p.bounds[2] < 0 for p in shape.geoms)
    projected = AlbersUsa().geometry(shape, "02")
    assert len(projected.geoms) == len(shape.geoms)  # no island lost
    _x, _y, width, height = by_fips["02016"]["albers"]
    assert width < 200 and height < 100, (width, height)  # one compact chain, not two ends of the map


def test_state_not_published_matches_config(real):
    unpublished = {m.id for m in real.cfg.measures if m.brfss is None}
    assert unpublished == {m["id"] for m in real.catalog["measures"] if not m["state_published"]}
    for measure_id, doc in real.metrics.items():
        statuses = {row[11] for row in doc["rows"][:51]}
        if measure_id in unpublished:
            assert statuses == {2}, measure_id
            assert doc["estimate_family"]["state"] is None
        else:
            assert 2 not in statuses, measure_id


def test_state_figures_cover_nearly_every_state(real):
    for measure_id, doc in real.metrics.items():
        if doc["estimate_family"]["state"] is None:
            continue
        with_value = sum(1 for row in doc["rows"][:51] if row[11] == 0)
        assert with_value >= 50, (measure_id, with_value)


def test_size_budgets(real):
    files = [p for p in PUBLIC.rglob("*") if p.is_file()]
    assert len(files) < 40
    assert sum(len(gzip.compress(p.read_bytes(), 9)) for p in files) < 2 * 1024 * 1024
    assert len(gzip.compress((PUBLIC / "geo/us-albers.topo.json").read_bytes(), 9)) <= 250_000


def test_us_row_derivation_recorded(real):
    assert real.catalog["provenance"]["places_us_row_derivation"].strip()
    assert all(len(m["us"]["aa"]) == 3 and len(m["us"]["cr"]) == 3 for m in real.catalog["measures"])
