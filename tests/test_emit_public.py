import json

import jsonschema
import pytest

from pipeline.jsonio import validate, write_json


@pytest.fixture(scope="module")
def data_dir(mini_built):
    return mini_built / "public" / "data"


def load(path):
    return json.loads(path.read_text())


def test_public_files_and_schemas(data_dir, mini_cfg):
    found = sorted(p.relative_to(data_dir).as_posix() for p in data_dir.rglob("*") if p.is_file())
    expected = ["catalog.json", "search-index.json", "geo/jurisdictions.json", "geo/us-albers.topo.json"]
    expected += [f"metrics/{m.id}.json" for m in mini_cfg.measures]
    assert found == sorted(expected)
    validate(data_dir / "catalog.json", "catalog")
    validate(data_dir / "search-index.json", "search-index")
    validate(data_dir / "geo/jurisdictions.json", "jurisdictions")
    validate(data_dir / "geo/us-albers.topo.json", "topology")
    for measure in mini_cfg.measures:
        validate(data_dir / f"metrics/{measure.id}.json", "metrics")


def test_every_file_carries_the_same_build_id(data_dir, mini_cfg):
    ids = {
        load(data_dir / name)["build_id"]
        for name in ("catalog.json", "search-index.json", "geo/jurisdictions.json")
    }
    ids |= {load(data_dir / f"metrics/{m.id}.json")["build_id"] for m in mini_cfg.measures}
    assert len(ids) == 1 and next(iter(ids)).startswith("fixture-a+fixture-b-")


def test_metrics_rows(data_dir):
    m = load(data_dir / "metrics/diabetes.json")
    assert len(m["rows"]) == m["jurisdiction_count"] == 12
    assert m["measure_id"] == "diabetes" and m["data_year"] == 2023
    assert m["estimate_family"] == {"county": "places_modeled", "state": "brfss_survey"}
    assert m["rows"][10] == [13.7, 12.2, 15.2, 14.7, 13.2, 16.2, 12, 12, 3, 3, 0, 0]  # 51059
    assert m["rows"][7] == [9.8, 8.3, 11.3, 10.8, 9.3, 12.3, 0, 0, 2, 2, -1, 0]  # 21067, backfilled a year
    assert m["rows"][3][6:10] == [None, None, 1, 1]  # state 51: no percentile, national rank 1
    assert m["rows"][2][10] == -1  # Kentucky's state figure is from the earlier survey year
    assert m["summary"]["county"]["aa"] == {"min": 9.8, "max": 19.3, "median": 14.7, "n_valid": 8}
    assert len(m["breaks"]["county"]["aa"]["q10"]) == 9 and len(m["breaks"]["state"]["cr"]["q5"]) == 4


def test_metrics_missing_and_not_published(data_dir):
    stroke = load(data_dir / "metrics/stroke.json")
    assert stroke["rows"][5] == [None] * 11 + [1]  # 09170 has no value in either release
    sleep = load(data_dir / "metrics/short-sleep.json")
    assert sleep["rows"][0] == [None] * 11 + [2]
    assert sleep["estimate_family"]["state"] is None
    assert sleep["breaks"]["state"] is None and sleep["summary"]["state"] is None
    assert sleep["data_year"] == 2022 and sleep["rows"][10][11] == 0


def test_catalog(data_dir):
    c = load(data_dir / "catalog.json")
    assert c["synthetic"] is True
    assert c["counts"] == {"states": 4, "counties": 8, "measures": 32} and c["jurisdiction_count"] == 12
    dia = c["measures"][0]
    assert dia["id"] == "diabetes" and dia["data_year"] == 2023 and dia["polarity"] == "adverse"
    assert dia["us"] == {"aa": [14.0, 13.8, 14.2], "cr": [15.0, 14.8, 15.2]}
    assert dia["state_published"] is True and dia["state_not_published_reason"] is None
    unpublished = [m for m in c["measures"] if not m["state_published"]]
    assert [m["id"] for m in unpublished] == ["short-sleep", "bp-medication", "any-disability"]
    assert all(m["state_not_published_reason"] for m in unpublished)
    assert [d["id"] for d in c["domains"]][0] == "chronic_conditions" and len(
        c["domains"][0]["measure_ids"]
    ) == 12
    assert c["provenance"]["places_us_row_derivation"] == "Synthetic fixture value."
    assert c["sources"]["places_primary"]["label"] == "fixture-a"


def test_search_index_and_jurisdictions(data_dir):
    s = load(data_dir / "search-index.json")
    assert s["places"][10] == ["51059", "Fairfax", "Fairfax County", "VA", "fairfax-county", 1141878, 2]
    assert s["places"][1] == [
        "11",
        "District of Columbia",
        "District of Columbia",
        "DC",
        "district-of-columbia",
        678972,
        None,
    ]
    assert "hypertension" in next(m for m in s["measures"] if m["id"] == "high-blood-pressure")["synonyms"]
    j = load(data_dir / "geo/jurisdictions.json")
    assert len(j["rows"]) == j["jurisdiction_count"] == 12
    assert [r[0] for r in j["rows"]] == [p[0] for p in s["places"]]
    row = dict(zip(j["columns"], j["rows"][10], strict=True))
    assert row["fips"] == "51059" and row["level"] == "county" and row["state_slug"] == "virginia"
    assert row["bbox"] == [-77.5, 38.6, -77.17, 39.0] and len(row["albers"]) == 4
    assert row["census_region"] == "south"


def test_topology_file_is_the_projected_map(data_dir):
    topo = load(data_dir / "geo/us-albers.topo.json")
    assert set(topo["objects"]) == {"counties", "states", "state_borders", "nation"}
    assert len(topo["objects"]["counties"]["geometries"]) == 8


def bad_status(doc):
    doc["rows"][0][11] = 3


def short_row(doc):
    doc["rows"][0] = doc["rows"][0][:11]


def unknown_key(doc):
    doc["extra"] = True


def renamed_column(doc):
    doc["columns"][0] = "value"


def percentile_out_of_range(doc):
    doc["rows"][10][6] = 100


@pytest.mark.parametrize(
    "damage", [bad_status, short_row, unknown_key, renamed_column, percentile_out_of_range]
)
def test_schema_rejects_bad_metrics(data_dir, tmp_path, damage):
    doc = load(data_dir / "metrics/diabetes.json")
    damage(doc)
    write_json(tmp_path / "bad.json", doc)
    with pytest.raises(jsonschema.ValidationError):
        validate(tmp_path / "bad.json", "metrics")


def test_schema_rejects_catalog_without_build_id(data_dir, tmp_path):
    doc = load(data_dir / "catalog.json")
    del doc["build_id"]
    write_json(tmp_path / "bad.json", doc)
    with pytest.raises(jsonschema.ValidationError):
        validate(tmp_path / "bad.json", "catalog")


def test_search_index_names_its_columns(data_dir):
    s = load(data_dir / "search-index.json")
    assert s["columns"] == ["fips", "name", "namelsad", "state_abbr", "slug", "pop", "nchs"]
    assert list(s)[:3] == ["build_id", "columns", "places"]
    assert all(len(place) == len(s["columns"]) for place in s["places"])


def test_jurisdictions_carry_the_full_name(data_dir):
    j = load(data_dir / "geo/jurisdictions.json")
    assert j["columns"][2:4] == ["name", "namelsad"] and len(j["columns"]) == 12
    by_fips = {r[0]: dict(zip(j["columns"], r, strict=True)) for r in j["rows"]}
    assert (by_fips["51059"]["name"], by_fips["51059"]["namelsad"]) == ("Fairfax", "Fairfax County")
    assert (by_fips["51600"]["name"], by_fips["51600"]["namelsad"]) == ("Fairfax", "Fairfax city")
    assert by_fips["11"]["namelsad"] == "District of Columbia"
    validate(data_dir / "geo/jurisdictions.json", "jurisdictions")
