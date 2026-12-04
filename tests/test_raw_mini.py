import subprocess
from pathlib import Path

import polars as pl


def read(path: Path) -> pl.DataFrame:
    return pl.read_csv(path, infer_schema_length=0)


def test_primary_shape(mini_raw):
    df = read(mini_raw / "places_primary.csv")
    assert df.columns[:4] == ["year", "stateabbr", "statedesc", "locationname"]
    assert "totalpop18plus" in df.columns
    ky = df.filter(pl.col("stateabbr") == "KY")
    assert sorted(ky["measureid"].unique()) == ["COLON_SCREEN", "DENTAL", "MAMMOUSE", "SLEEP", "TEETHLOST"]
    row = df.filter(
        (pl.col("locationid") == "51059")
        & (pl.col("measureid") == "DIABETES")
        & (pl.col("data_value_type") == "Age-adjusted prevalence")
    )
    assert row["data_value"][0] == "13.7"
    assert row["low_confidence_limit"][0] == "12.2"
    assert row["high_confidence_limit"][0] == "15.2"


def test_primary_has_missing_value_us_row_and_unknown_measure(mini_raw):
    df = read(mini_raw / "places_primary.csv")
    stroke = df.filter((pl.col("locationid") == "09170") & (pl.col("measureid") == "STROKE"))
    assert stroke.height == 2 and stroke["data_value"].to_list() == [None, None]
    us = df.filter((pl.col("locationid") == "59") & (pl.col("measureid") == "DIABETES"))
    assert sorted(us["data_value"].to_list()) == ["14.0", "15.0"]
    assert df.filter(pl.col("measureid") == "FOODINSECU").height > 0


def test_backfill_covers_kentucky_with_earlier_years(mini_raw):
    df = read(mini_raw / "places_backfill.csv")
    ky = df.filter(pl.col("locationid") == "21067")
    assert ky["measureid"].n_unique() == 32
    by_measure = dict(zip(ky["measureid"], ky["year"], strict=False))
    assert by_measure["DIABETES"] == "2022" and by_measure["BPHIGH"] == "2021"
    aa = ky.filter(
        (pl.col("measureid") == "DIABETES") & (pl.col("data_value_type") == "Age-adjusted prevalence")
    )
    assert aa["data_value"][0] == "9.8"
    assert df.filter((pl.col("locationid") == "09170") & (pl.col("measureid") == "STROKE")).height == 0


def test_brfss_tables(mini_raw):
    crude = read(mini_raw / "brfss_crude.csv")
    adjusted = read(mini_raw / "brfss_age_adjusted.csv")
    assert "questionid" in crude.columns and "responseid" in adjusted.columns
    va = adjusted.filter(
        (pl.col("locationabbr") == "VA")
        & (pl.col("questionid") == "DIABETE4")
        & (pl.col("responseid") == "RESP046")
        & (pl.col("break_out") == "Overall")
    )
    assert va["year"].to_list() == ["2023"] and va["data_value"].to_list() == ["15.1"]
    ky = adjusted.filter(
        (pl.col("locationabbr") == "KY")
        & (pl.col("questionid") == "DIABETE4")
        & (pl.col("responseid") == "RESP046")
    )
    assert ky["year"].to_list() == ["2022"] and ky["data_value"].to_list() == ["10.1"]
    assert {"US", "UW", "PR"} <= set(crude["locationabbr"])
    assert "Male" in set(crude["break_out"])
    assert not {"SLEEP", "_SLEPTIM"} & set(crude["questionid"])


def test_other_inputs(mini_raw):
    assert (mini_raw / "county_adjacency.txt").read_text().splitlines()[0] == (
        "County Name|County GEOID|Neighbor Name|Neighbor GEOID"
    )
    popest = read(mini_raw / "popest.csv")
    assert popest.columns == [
        "SUMLEV", "REGION", "DIVISION", "STATE", "COUNTY", "STNAME", "CTYNAME", "POPESTIMATE2023",
    ]  # fmt: skip
    assert read(mini_raw / "nchs.csv").columns == ["fips", "code"]


def test_generator_is_deterministic(tmp_path):
    subprocess.run(["uv", "run", "python", "tools/make_raw_mini.py", "--out", str(tmp_path)], check=True)
    committed = sorted(Path("tests/raw_mini").iterdir())
    assert len(committed) == 9
    for f in committed:
        assert (tmp_path / f.name).read_bytes() == f.read_bytes(), f.name
