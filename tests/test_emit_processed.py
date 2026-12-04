import json

import jsonschema
import pytest

from pipeline.jsonio import validate, write_json


@pytest.fixture(scope="module")
def processed(mini_built):
    return mini_built / "data" / "processed"


def load(path):
    return json.loads(path.read_text())


def indicator(entry: dict, measure_id: str) -> dict:
    return next(i for i in entry["indicators"] if i["measure_id"] == measure_id)


def test_files_and_schemas(processed):
    assert sorted(f.name for f in (processed / "states").iterdir()) == [
        "09.json",
        "11.json",
        "21.json",
        "51.json",
    ]
    assert sorted(f.name for f in (processed / "counties").iterdir()) == [
        "09.json",
        "11.json",
        "21.json",
        "51.json",
    ]
    for f in (processed / "states").iterdir():
        validate(f, "processed-state")
    for f in (processed / "counties").iterdir():
        validate(f, "processed-counties")


def test_state_file(processed, mini_cfg):
    va = load(processed / "states/51.json")
    assert (va["fips"], va["name"], va["abbr"], va["slug"]) == ("51", "Virginia", "VA", "virginia")
    assert (va["pop"], va["land_area_sqmi"], va["census_region"], va["census_division"]) == (
        8715698,
        567.6,
        "south",
        5,
    )
    assert va["county_count"] == 3
    assert va["nchs_population"] == {"1": 234162, "2": 1167022, "3": 0, "4": 0, "5": 0, "6": 0}
    assert [i["measure_id"] for i in va["indicators"]] == [m.id for m in mini_cfg.measures]
    assert va["indicators"][0] == {
        "measure_id": "diabetes",
        "status": "ok",
        "data_year": 2023,
        "backfilled": False,
        "aa": {"value": 15.1, "lo": 14.1, "hi": 16.1, "rank": 1, "n_ranked": 4, "vs_us": "above"},
        "cr": {"value": 16.1, "lo": 15.1, "hi": 17.1, "rank": 1, "n_ranked": 4, "vs_us": "above"},
    }
    assert indicator(va, "short-sleep") == {
        "measure_id": "short-sleep",
        "status": "not_published",
        "data_year": None,
        "backfilled": False,
        "aa": None,
        "cr": None,
    }
    # case-insensitive namelsad order: Arlington County, Fairfax city, Fairfax County
    assert [c["fips"] for c in va["counties"]] == ["51013", "51600", "51059"]
    assert va["counties"][0] == {
        "fips": "51013",
        "name": "Arlington",
        "namelsad": "Arlington County",
        "slug": "arlington-county",
        "pop": 234162,
        "nchs": 1,
        "flagship": {"diabetes": 18.8, "obesity": 19.3, "smoking": 24.8, "routine-checkup": 26.8},
    }
    assert va["locator"]["viewBox"] == "0 0 240 150" and va["locator"]["focus"].startswith("M")


def test_state_backfill_and_flagship_gap(processed):
    ky = load(processed / "states/21.json")
    assert (ky["indicators"][0]["data_year"], ky["indicators"][0]["backfilled"]) == (2022, True)
    ct = load(processed / "states/09.json")
    assert set(ct["counties"][0]["flagship"]) == {"diabetes", "obesity", "smoking", "routine-checkup"}


def test_county_file(processed):
    va = load(processed / "counties/51.json")
    assert va["state_fips"] == "51" and set(va["counties"]) == {"51013", "51059", "51600"}
    assert set(va["locator"]["paths"]) == {"51013", "51059", "51600"} and set(va["locator"]["outside"]) == {
        "11001"
    }
    fx = va["counties"]["51059"]
    assert (fx["name"], fx["namelsad"], fx["slug"], fx["state_slug"], fx["state_abbr"]) == (
        "Fairfax", "Fairfax County", "fairfax-county", "virginia", "VA",
    )  # fmt: skip
    assert (fx["pop"], fx["land_area_sqmi"], fx["nchs"]) == (1141878, 509.7, 2)
    assert fx["indicators"][0]["aa"] == {
        "value": 13.7, "lo": 12.2, "hi": 15.2, "rank": 3, "n_ranked": 3, "pct": 12, "vs_us": "similar",
    }  # fmt: skip
    assert [n["fips"] for n in fx["neighbors"]] == ["51013", "51600"]
    assert va["counties"]["51013"]["neighbors"][0] == {
        "fips": "11001",
        "namelsad": "District of Columbia",
        "state_abbr": "DC",
        "slug": "district-of-columbia",
        "state_slug": "district-of-columbia",
        "cross_state": True,
    }
    assert fx["peers"] == [
        {
            "fips": "51600",
            "namelsad": "Fairfax city",
            "state_abbr": "VA",
            "slug": "fairfax-city",
            "state_slug": "virginia",
            "pop": 25144,
            "basis": "state",
        }
    ]


def test_dc_backfill_and_missing_in_county_files(processed):
    dc = load(processed / "counties/11.json")["counties"]["11001"]
    assert dc["indicators"][0]["aa"]["rank"] == 1 and dc["indicators"][0]["aa"]["n_ranked"] == 1
    assert [(q["fips"], q["basis"]) for q in dc["peers"]] == [("21111", "nation"), ("51013", "nation")]
    fayette = load(processed / "counties/21.json")["counties"]["21067"]
    assert (fayette["indicators"][0]["data_year"], fayette["indicators"][0]["backfilled"]) == (2022, True)
    ct = load(processed / "counties/09.json")["counties"]["09170"]
    assert indicator(ct, "stroke") == {
        "measure_id": "stroke",
        "status": "missing",
        "data_year": None,
        "backfilled": False,
        "aa": None,
        "cr": None,
    }


def test_schema_rejects_a_number_on_a_missing_row(processed, tmp_path):
    doc = load(processed / "counties/09.json")
    indicator(doc["counties"]["09170"], "stroke")["aa"] = {
        "value": 0, "lo": 0, "hi": 0, "rank": 1, "n_ranked": 1, "pct": 0, "vs_us": "below",
    }  # fmt: skip
    write_json(tmp_path / "bad.json", doc)
    with pytest.raises(jsonschema.ValidationError):
        validate(tmp_path / "bad.json", "processed-counties")


def test_schema_rejects_unknown_keys(processed, tmp_path):
    doc = load(processed / "states/51.json")
    doc["indicators"][0]["aa"]["pct"] = 50  # states have no percentile
    write_json(tmp_path / "bad.json", doc)
    with pytest.raises(jsonschema.ValidationError):
        validate(tmp_path / "bad.json", "processed-state")
