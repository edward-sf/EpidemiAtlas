import polars as pl
import pytest
from helpers import cell, copy_raw, edit_lines

from pipeline.errors import DataIntegrityError, SourceFormatError
from pipeline.model import OBS_COLUMNS
from pipeline.places import load_places
from pipeline.spine import build_spine


@pytest.fixture(scope="module")
def places(mini_raw, mini_cfg):
    return load_places(mini_raw, mini_cfg, build_spine(mini_raw, mini_cfg))


def load_from(raw, mini_cfg):
    return load_places(raw, mini_cfg, build_spine(raw, mini_cfg))


def test_grid_is_complete(places):
    obs = places.county_obs
    assert obs.columns == OBS_COLUMNS
    assert obs.height == 8 * 32 * 2
    assert obs.select(["fips", "measure_id", "adj"]).is_unique().all()
    assert set(obs["adj"]) == {"aa", "cr"}
    assert obs["fips"].str.len_chars().unique().to_list() == [5]


def test_primary_value(places):
    c = cell(places.county_obs, "51059", "diabetes", "aa")
    assert (c["value"], c["lo"], c["hi"], c["data_year"], c["backfilled"], c["status"]) == (
        13.7, 12.2, 15.2, 2023, False, "ok",
    )  # fmt: skip
    assert cell(places.county_obs, "51059", "diabetes", "cr")["value"] == 14.7


def test_kentucky_backfill(places):
    c = cell(places.county_obs, "21067", "diabetes", "aa")
    assert (c["value"], c["lo"], c["hi"], c["data_year"], c["backfilled"], c["status"]) == (
        9.8, 8.3, 11.3, 2022, True, "ok",
    )  # fmt: skip
    assert cell(places.county_obs, "21067", "high-blood-pressure", "aa")["data_year"] == 2021
    d = cell(places.county_obs, "21067", "dental-visit", "aa")  # a 2022 measure: present in primary
    assert (d["data_year"], d["backfilled"]) == (2022, False)


def test_primary_wins_over_backfill(places):
    # 51059 has a value in both releases; the primary one (13.7) is used, not the backfill (11.7)
    c = cell(places.county_obs, "51059", "diabetes", "aa")
    assert c["value"] == 13.7 and c["backfilled"] is False


def test_missing_cell_has_nulls(places):
    c = cell(places.county_obs, "09170", "stroke", "aa")
    assert (c["value"], c["lo"], c["hi"], c["data_year"], c["backfilled"], c["status"]) == (
        None, None, None, None, False, "missing",
    )  # fmt: skip
    assert places.county_obs.filter(pl.col("status") == "missing").height == 2


def test_us_row_and_headline_year(places):
    assert places.us[("diabetes", "aa")] == (14.0, 13.8, 14.2)
    assert places.us[("diabetes", "cr")] == (15.0, 14.8, 15.2)
    assert len(places.us) == 64
    assert places.headline_year["diabetes"] == 2023
    assert places.headline_year["mammography"] == 2022
    assert len(places.headline_year) == 32


def test_missing_column_names_file_and_column(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    path = raw / "places_primary.csv"
    pl.read_csv(path, infer_schema_length=0).drop("low_confidence_limit").write_csv(path)
    with pytest.raises(SourceFormatError) as excinfo:
        load_from(raw, mini_cfg)
    assert "places_primary.csv" in str(excinfo.value) and "low_confidence_limit" in str(excinfo.value)


def test_spine_mismatch_lists_fips(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(raw / "places_primary.csv", lambda ln: None if ",51600," in ln else ln)
    with pytest.raises(DataIntegrityError, match="51600"):
        load_from(raw, mini_cfg)


def is_fairfax_diabetes_aa(line: str) -> bool:
    return ",51059," in line and ",DIABETES," in line and "Age-adjusted" in line


def test_duplicate_row_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(raw / "places_primary.csv", lambda ln: [ln, ln] if is_fairfax_diabetes_aa(ln) else ln)
    with pytest.raises(DataIntegrityError) as excinfo:
        load_from(raw, mini_cfg)
    assert "51059" in str(excinfo.value) and "DIABETES" in str(excinfo.value)


def test_out_of_range_value_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "places_primary.csv",
        lambda ln: (
            ln.replace(",13.7,,,12.2,15.2,", ",140.0,,,139.0,141.0,") if is_fairfax_diabetes_aa(ln) else ln
        ),
    )
    with pytest.raises(DataIntegrityError) as excinfo:
        load_from(raw, mini_cfg)
    assert "51059" in str(excinfo.value) and "DIABETES" in str(excinfo.value)


def test_ci_not_bracketing_value_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "places_primary.csv",
        lambda ln: (
            ln.replace(",13.7,,,12.2,15.2,", ",13.7,,,14.2,15.2,") if is_fairfax_diabetes_aa(ln) else ln
        ),
    )
    with pytest.raises(DataIntegrityError, match="51059"):
        load_from(raw, mini_cfg)


def test_missing_us_value_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "places_primary.csv",
        lambda ln: None if ",59," in ln and ",DIABETES," in ln else ln,
    )
    with pytest.raises(DataIntegrityError, match="diabetes"):
        load_from(raw, mini_cfg)


def blank_fairfax_diabetes(line: str) -> str:
    if ",51059," in line and ",DIABETES," in line:
        return line.replace(",13.7,,,12.2,15.2,", ",,,,,,").replace(",14.7,,,13.2,16.2,", ",,,,,,")
    return line


def test_value_cdc_blanked_stays_missing_even_when_the_earlier_release_has_one(mini_raw, mini_cfg, tmp_path):
    # CDC suppresses a county by publishing its row with a blank value (Loving County, Texas, in the
    # 2025 release: "Estimates suppressed for population less than 50"). That is a decision not to
    # publish, so the earlier release's figure must not be shown in its place.
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(raw / "places_primary.csv", blank_fairfax_diabetes)
    obs = load_from(raw, mini_cfg).county_obs
    for adj in ("aa", "cr"):
        c = cell(obs, "51059", "diabetes", adj)
        assert (c["value"], c["lo"], c["hi"], c["data_year"], c["backfilled"], c["status"]) == (
            None, None, None, None, False, "missing",
        )  # fmt: skip


def test_both_modes_come_from_the_same_release(mini_raw, mini_cfg, tmp_path):
    # the age-adjusted row is gone from the primary release but the crude row is there: the county is
    # "in" the primary release, so the age-adjusted figure is absent, not borrowed from the earlier one
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(raw / "places_primary.csv", lambda ln: None if is_fairfax_diabetes_aa(ln) else ln)
    obs = load_from(raw, mini_cfg).county_obs
    aa, cr = cell(obs, "51059", "diabetes", "aa"), cell(obs, "51059", "diabetes", "cr")
    assert (aa["value"], aa["status"], aa["data_year"], aa["backfilled"]) == (None, "ok", 2023, False)
    assert (cr["value"], cr["status"], cr["data_year"], cr["backfilled"]) == (14.7, "ok", 2023, False)


def test_backfilled_modes_share_the_earlier_year(places):
    aa, cr = (
        cell(places.county_obs, "21067", "diabetes", "aa"),
        cell(places.county_obs, "21067", "diabetes", "cr"),
    )
    assert (aa["data_year"], aa["backfilled"], cr["data_year"], cr["backfilled"]) == (2022, True, 2022, True)


def test_unknown_value_type_fails_instead_of_dropping_rows(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(
        raw / "places_backfill.csv",
        lambda ln: ln.replace("Age-adjusted prevalence", "Age-Adjusted Prevalence"),
    )
    with pytest.raises(SourceFormatError) as excinfo:
        load_from(raw, mini_cfg)
    assert "places_backfill.csv" in str(excinfo.value) and "Age-Adjusted Prevalence" in str(excinfo.value)


def edit_fairfax_diabetes_aa(raw, old: str, new: str) -> None:
    edit_lines(
        raw / "places_primary.csv", lambda ln: ln.replace(old, new) if is_fairfax_diabetes_aa(ln) else ln
    )


def test_non_numeric_value_names_the_county(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_fairfax_diabetes_aa(raw, ",13.7,,,12.2,15.2,", ",n/a,,,12.2,15.2,")
    with pytest.raises(DataIntegrityError) as excinfo:
        load_from(raw, mini_cfg)
    assert all(part in str(excinfo.value) for part in ("51059", "DIABETES", "n/a", "places_primary.csv"))


def test_blank_year_names_the_county(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_fairfax_diabetes_aa(raw, "2023,VA,", ",VA,")
    with pytest.raises(DataIntegrityError) as excinfo:
        load_from(raw, mini_cfg)
    assert "51059" in str(excinfo.value) and "year" in str(excinfo.value)


def test_confidence_limit_below_zero_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_fairfax_diabetes_aa(raw, ",13.7,,,12.2,15.2,", ",13.7,,,-1.0,15.2,")
    with pytest.raises(DataIntegrityError, match="51059"):
        load_from(raw, mini_cfg)


def test_confidence_limit_above_hundred_fails(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    edit_fairfax_diabetes_aa(raw, ",13.7,,,12.2,15.2,", ",13.7,,,12.2,101.0,")
    with pytest.raises(DataIntegrityError, match="51059"):
        load_from(raw, mini_cfg)


def test_same_year_value_from_the_earlier_release_is_not_flagged(mini_raw, mini_cfg, tmp_path):
    # "backfilled" means an earlier survey year, as it does for states. Dental visits are a 2022
    # measure in both releases, so a county taken from the earlier release is still the headline year.
    raw = copy_raw(mini_raw, tmp_path)
    edit_lines(raw / "places_primary.csv", lambda ln: None if ",51059," in ln and ",DENTAL," in ln else ln)
    obs = load_from(raw, mini_cfg).county_obs
    c = cell(obs, "51059", "dental-visit", "aa")
    assert (c["status"], c["data_year"], c["backfilled"]) == ("ok", 2022, False)
    assert (
        c["value"]
        == cell(load_from(mini_raw, mini_cfg).county_obs, "51059", "dental-visit", "aa")["value"] - 2.0
    )
