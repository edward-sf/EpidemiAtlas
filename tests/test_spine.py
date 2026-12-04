import dataclasses
import json
import shutil

import polars as pl
import pytest

from pipeline.errors import DataIntegrityError
from pipeline.model import SPINE_COLUMNS
from pipeline.spine import STATE_FIPS, build_spine, load_boundaries


def row(spine: pl.DataFrame, fips: str) -> dict:
    return spine.row(by_predicate=pl.col("fips") == fips, named=True)


def copy_raw(mini_raw, tmp_path):
    dest = tmp_path / "raw"
    shutil.copytree(mini_raw, dest)
    return dest


def test_state_fips_is_the_fifty_states_and_dc():
    assert len(STATE_FIPS) == 51
    assert {"01", "11", "56"} <= STATE_FIPS
    assert not {"03", "07", "14", "43", "52", "60", "66", "69", "72", "78"} & STATE_FIPS


def test_boundaries_drop_territories(mini_raw, mini_cfg):
    gdf = load_boundaries(mini_raw, mini_cfg)
    assert sorted(gdf["GEOID"]) == ["09110", "09170", "11001", "21067", "21111", "51013", "51059", "51600"]
    assert gdf.crs.to_epsg() == 4326


def test_spine_order_and_levels(mini_raw, mini_cfg):
    s = build_spine(mini_raw, mini_cfg)
    assert s.columns == SPINE_COLUMNS
    assert s["fips"].to_list() == [
        "09", "11", "21", "51",
        "09110", "09170", "11001", "21067", "21111", "51013", "51059", "51600",
    ]  # fmt: skip
    assert s["idx"].to_list() == list(range(12))
    assert s["level"].to_list() == ["state"] * 4 + ["county"] * 8


def test_spine_values(mini_raw, mini_cfg):
    s = build_spine(mini_raw, mini_cfg)
    fx = row(s, "51600")
    assert (fx["name"], fx["namelsad"], fx["slug"], fx["state_slug"], fx["state_abbr"]) == (
        "Fairfax", "Fairfax city", "fairfax-city", "virginia", "VA",
    )  # fmt: skip
    assert (fx["pop"], fx["nchs"], fx["census_region"], fx["census_division"]) == (25144, 2, "south", 5)
    assert (fx["state_fips"], fx["state_name"]) == ("51", "Virginia")
    dc = row(s, "11")
    assert (dc["level"], dc["name"], dc["namelsad"], dc["slug"], dc["pop"], dc["nchs"]) == (
        "state", "District of Columbia", "District of Columbia", "district-of-columbia", 678972, None,
    )  # fmt: skip
    assert row(s, "51059")["slug"] == "fairfax-county"
    assert row(s, "09")["census_region"] == "northeast"


def test_land_area(mini_raw, mini_cfg):
    s = build_spine(mini_raw, mini_cfg)
    # 51059 is 0.33 x 0.40 degrees -> ALAND 1.32e9 m2 -> 509.7 sq mi
    assert row(s, "51059")["land_area_sqmi"] == 509.7
    # Virginia: (1.32e9 + 5e7 + 1e8) m2 converted once -> 567.6 sq mi
    assert row(s, "51")["land_area_sqmi"] == 567.6


def test_nchs_fips_from_two_columns(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    lines = (raw / "nchs.csv").read_text().splitlines()[1:]
    split = ["STFIPS,CTYFIPS,CODE2023"] + [
        f"{int(f[:2])},{int(f[2:5])},{c}" for f, c in (x.split(",") for x in lines)
    ]
    (raw / "nchs.csv").write_text("\n".join(split) + "\n")
    sources = json.loads(json.dumps(mini_cfg.sources))
    sources["nchs"] = {
        "filename": "nchs.csv",
        "state_fips_column": "STFIPS",
        "county_fips_column": "CTYFIPS",
        "code_column": "CODE2023",
    }
    s = build_spine(raw, dataclasses.replace(mini_cfg, sources=sources))
    assert row(s, "09110")["nchs"] == 2 and row(s, "51600")["nchs"] == 2


def test_missing_population_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    kept = [ln for ln in (raw / "popest.csv").read_text().splitlines() if ",51,600," not in ln]
    (raw / "popest.csv").write_text("\n".join(kept) + "\n")
    with pytest.raises(DataIntegrityError, match="51600"):
        build_spine(raw, mini_cfg)


def test_missing_nchs_code_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    kept = [ln for ln in (raw / "nchs.csv").read_text().splitlines() if not ln.startswith("21067")]
    (raw / "nchs.csv").write_text("\n".join(kept) + "\n")
    with pytest.raises(DataIntegrityError, match="21067"):
        build_spine(raw, mini_cfg)


def test_slug_collision_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    doc = json.loads((raw / "cb_county.geojson").read_text())
    for feature in doc["features"]:
        if feature["properties"]["GEOID"] == "51600":
            feature["properties"]["NAMELSAD"] = "Fairfax County"
    (raw / "cb_county.geojson").write_text(json.dumps(doc))
    with pytest.raises(DataIntegrityError) as excinfo:
        build_spine(raw, mini_cfg)
    assert "51059" in str(excinfo.value) and "51600" in str(excinfo.value)
