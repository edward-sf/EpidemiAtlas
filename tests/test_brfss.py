import dataclasses

import polars as pl
import pytest
from helpers import cell, copy_raw, edit_lines

from pipeline.brfss import load_brfss
from pipeline.errors import ConfigError, DataIntegrityError, SourceFormatError
from pipeline.model import OBS_COLUMNS
from pipeline.places import load_places
from pipeline.spine import build_spine


def load_from(raw, cfg) -> pl.DataFrame:
    spine = build_spine(raw, cfg)
    return load_brfss(raw, cfg, spine, load_places(raw, cfg, spine).headline_year)


@pytest.fixture(scope="module")
def obs(mini_raw, mini_cfg):
    return load_from(mini_raw, mini_cfg)


def is_diabetes_yes(line: str, state: str) -> bool:
    return f",{state}," in line and "DIABETE4,RESP046" in line and ",Overall," in line


def test_grid_and_headline_values(obs):
    assert obs.columns == OBS_COLUMNS
    assert obs.height == 4 * 32 * 2
    assert obs["fips"].str.len_chars().unique().to_list() == [2]
    va = cell(obs, "51", "diabetes", "aa")
    assert (va["value"], va["lo"], va["hi"], va["data_year"], va["backfilled"], va["status"]) == (
        15.1, 14.1, 16.1, 2023, False, "ok",
    )  # fmt: skip
    assert cell(obs, "51", "diabetes", "cr")["value"] == 16.1


def test_kentucky_falls_back(obs):
    ky = cell(obs, "21", "diabetes", "aa")
    assert (ky["value"], ky["data_year"], ky["backfilled"]) == (10.1, 2022, True)
    assert cell(obs, "21", "high-blood-pressure", "aa")["data_year"] == 2021
    assert cell(obs, "21", "cancer", "aa")["status"] == "ok"  # found under the older question id
    dental = cell(obs, "21", "dental-visit", "aa")  # a 2022 measure: Kentucky has its headline year
    assert (dental["data_year"], dental["backfilled"]) == (2022, False)


def test_response_filter(obs):
    # base("09") with m = 14; the mapped RESP054 row, not the RESP046 one beside it
    assert cell(obs, "09", "physical-inactivity", "aa")["value"] == 17.9


def test_ignores_breakouts_territories_and_medians(obs):
    # the "Male" row for Virginia diabetes carries 55.5; territories and median rows have no spine state
    assert cell(obs, "51", "diabetes", "aa")["value"] == 15.1
    assert set(obs["fips"]) == {"09", "11", "21", "51"}


def test_not_published(obs):
    c = cell(obs, "51", "short-sleep", "aa")
    assert (c["value"], c["lo"], c["hi"], c["data_year"], c["backfilled"], c["status"]) == (
        None, None, None, None, False, "not_published",
    )  # fmt: skip
    assert obs.filter(pl.col("status") == "not_published").height == 4 * 3 * 2


def test_missing_when_no_year_within_window(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    for name in ("brfss_crude.csv", "brfss_age_adjusted.csv"):
        edit_lines(raw / name, lambda ln: None if ",KY," in ln and ",DIABETE4," in ln else ln)
    c = cell(load_from(raw, mini_cfg), "21", "diabetes", "cr")
    assert (c["value"], c["data_year"], c["backfilled"], c["status"]) == (None, None, False, "missing")


def test_fallback_years_must_all_be_downloaded(mini_raw, mini_cfg):
    # 2022 measures look back to 2020 and 2023 measures to 2021; a later first year would cut that short
    brfss = {**mini_cfg.sources["brfss"], "years": [2022, 2023]}
    cfg = dataclasses.replace(mini_cfg, sources={**mini_cfg.sources, "brfss": brfss})
    with pytest.raises(ConfigError, match=r"brfss\.years.*2020, 2021"):
        load_from(mini_raw, cfg)


def test_one_mode_absent_keeps_ok(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(raw / "brfss_age_adjusted.csv", lambda ln: None if is_diabetes_yes(ln, "VA") else ln)
    obs = load_from(raw, mini_cfg)
    aa, cr = cell(obs, "51", "diabetes", "aa"), cell(obs, "51", "diabetes", "cr")
    assert (aa["value"], aa["lo"], aa["hi"], aa["status"], aa["data_year"]) == (None, None, None, "ok", 2023)
    assert (cr["value"], cr["status"], cr["data_year"], cr["backfilled"]) == (16.1, "ok", 2023, False)


def test_blank_value_counts_as_absent(mini_raw, mini_cfg, tmp_path):
    # CDC withholds a figure by leaving data_value blank (Nevada, age-adjusted stroke, 2023)
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "brfss_age_adjusted.csv",
        lambda ln: ln.replace(",15.1,14.1,16.1,", ",,,,") if is_diabetes_yes(ln, "VA") else ln,
    )
    aa = cell(load_from(raw, mini_cfg), "51", "diabetes", "aa")
    assert (aa["value"], aa["status"], aa["data_year"]) == (None, "ok", 2023)


def test_missing_column_names_file_and_column(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    path = raw / "brfss_crude.csv"
    pl.read_csv(path, infer_schema_length=0).drop("responseid").write_csv(path)
    with pytest.raises(SourceFormatError) as excinfo:
        load_from(raw, mini_cfg)
    assert "brfss_crude.csv" in str(excinfo.value) and "responseid" in str(excinfo.value)


def test_duplicate_row_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(raw / "brfss_crude.csv", lambda ln: [ln, ln] if is_diabetes_yes(ln, "VA") else ln)
    with pytest.raises(DataIntegrityError, match="VA"):
        load_from(raw, mini_cfg)


def test_out_of_range_value_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "brfss_crude.csv",
        lambda ln: ln.replace(",16.1,15.1,17.1,", ",116.1,115.1,117.1,") if is_diabetes_yes(ln, "VA") else ln,
    )
    with pytest.raises(DataIntegrityError, match="VA"):
        load_from(raw, mini_cfg)


def test_relabelled_breakout_fails_instead_of_blanking_every_state(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    for name in ("brfss_crude.csv", "brfss_age_adjusted.csv"):
        edit_lines(raw / name, lambda ln: ln.replace(",Overall,Overall,", ",All,All,"))
    with pytest.raises(DataIntegrityError, match="states"):
        load_from(raw, mini_cfg)


def test_renamed_question_fails_and_names_the_measure(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    for name in ("brfss_crude.csv", "brfss_age_adjusted.csv"):
        edit_lines(raw / name, lambda ln: ln.replace(",DIABETE4,", ",DIABETE5,"))
    with pytest.raises(DataIntegrityError) as excinfo:
        load_from(raw, mini_cfg)
    assert "diabetes" in str(excinfo.value) and "DIABETE4" in str(excinfo.value)


def test_non_numeric_value_names_the_state(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "brfss_crude.csv",
        lambda ln: ln.replace(",16.1,15.1,17.1,", ",*,15.1,17.1,") if is_diabetes_yes(ln, "VA") else ln,
    )
    with pytest.raises(DataIntegrityError) as excinfo:
        load_from(raw, mini_cfg)
    assert "VA" in str(excinfo.value) and "brfss_crude.csv" in str(excinfo.value)


def test_blank_year_names_the_state(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "brfss_crude.csv",
        lambda ln: ln.replace("2023,VA,", ",VA,") if is_diabetes_yes(ln, "VA") else ln,
    )
    with pytest.raises(DataIntegrityError) as excinfo:
        load_from(raw, mini_cfg)
    assert "VA" in str(excinfo.value) and "year" in str(excinfo.value)
