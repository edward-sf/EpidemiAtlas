import polars as pl
from helpers import cell

from pipeline.model import OBS_COLUMNS
from pipeline.stats import (
    add_stats,
    breaks_and_summary,
    competition_rank,
    percentile_ranks,
    quantile_breaks,
    vs_us,
)


def test_competition_rank():
    assert competition_rank([30.0, 20.0, 20.0, 10.0]) == [1, 2, 2, 4]
    assert competition_rank([10.0, 30.0, 20.0, 20.0]) == [4, 1, 2, 2]
    assert competition_rank([]) == []


def test_percentile_ranks():
    assert percentile_ranks([1.0, 2.0, 2.0, 4.0]) == [0, 25, 25, 75]
    assert percentile_ranks([5.0]) == [0]
    assert max(percentile_ranks([float(i) for i in range(200)])) == 99
    assert percentile_ranks([4.0, 1.0]) == [50, 0]


def test_vs_us():
    assert vs_us(13.7, 12.2, 15.2, 14.0) == "similar"
    assert vs_us(19.3, 17.8, 20.8, 14.0) == "above"
    assert vs_us(9.8, 8.3, 11.3, 14.0) == "below"
    assert vs_us(15.5, 14.0, 17.0, 14.0) == "similar"  # a bound equal to the US value contains it


def test_vs_us_without_an_interval_compares_the_point():
    assert vs_us(15.0, None, None, 14.0) == "above"
    assert vs_us(14.0, None, None, 14.0) == "similar"


def test_quantile_breaks():
    values = [float(i) for i in range(1, 11)]
    assert quantile_breaks(values, 5) == [2.8, 4.6, 6.4, 8.2]
    assert len(quantile_breaks(values, 10)) == 9


def test_add_stats_keeps_rows_and_adds_columns(mini_all):
    assert mini_all.obs.columns == OBS_COLUMNS + ["rank", "n_ranked", "pct", "vs_us"]
    assert mini_all.obs.height == (4 + 8) * 32 * 2


def test_mini_county_stats(mini_all):
    obs = mini_all.obs
    got = {}
    for fips in ["51600", "51013", "51059", "21111", "21067", "09110", "09170", "11001"]:
        c = cell(obs, fips, "diabetes", "aa")
        got[fips] = (c["rank"], c["n_ranked"], c["pct"])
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
    assert cell(obs, "51600", "diabetes", "aa")["vs_us"] == "above"
    assert cell(obs, "21067", "diabetes", "aa")["vs_us"] == "below"
    assert cell(obs, "51059", "diabetes", "aa")["vs_us"] == "similar"


def test_mini_state_stats(mini_all):
    obs = mini_all.obs
    assert [cell(obs, f, "diabetes", "aa")["rank"] for f in ["51", "11", "09", "21"]] == [1, 2, 3, 4]
    va = cell(obs, "51", "diabetes", "aa")
    assert va["pct"] is None and va["n_ranked"] == 4 and va["vs_us"] == "above"


def test_missing_and_not_published_are_excluded(mini_all):
    obs = mini_all.obs
    capitol = cell(obs, "09110", "stroke", "aa")
    assert (capitol["rank"], capitol["n_ranked"]) == (1, 1)
    m = cell(obs, "09170", "stroke", "aa")
    assert (m["rank"], m["n_ranked"], m["pct"], m["vs_us"]) == (None, None, None, None)
    s = cell(obs, "51", "short-sleep", "aa")
    assert (s["rank"], s["n_ranked"], s["pct"], s["vs_us"]) == (None, None, None, None)
    # seven valid counties for stroke: percentiles are out of 7, not 8
    assert cell(obs, "51600", "stroke", "aa")["pct"] == (100 * 6) // 7


def test_breaks_and_summary(mini_all):
    stats = breaks_and_summary(mini_all.obs, mini_all.spine)
    assert set(stats) == {m.id for m in mini_all.cfg.measures}
    diabetes = stats["diabetes"]
    assert diabetes["summary"]["county"]["aa"] == {"min": 9.8, "max": 19.3, "median": 14.7, "n_valid": 8}
    assert diabetes["summary"]["state"]["aa"] == {"min": 10.1, "max": 15.1, "median": 11.0, "n_valid": 4}
    assert len(diabetes["breaks"]["county"]["aa"]["q5"]) == 4
    assert len(diabetes["breaks"]["county"]["cr"]["q10"]) == 9
    assert list(diabetes["breaks"]["state"]["aa"]) == ["q5"]
    assert stats["short-sleep"]["breaks"]["state"] is None
    assert stats["short-sleep"]["summary"]["state"] is None
    assert stats["short-sleep"]["breaks"]["county"]["aa"]["q5"]
    assert stats["stroke"]["summary"]["county"]["aa"]["n_valid"] == 7


def test_one_mode_without_values_gets_none_for_that_mode():
    spine = pl.DataFrame({"fips": ["01", "02"], "level": ["state", "state"], "state_fips": ["01", "02"]})
    obs = pl.DataFrame(
        {
            "fips": ["01", "01", "02", "02"],
            "measure_id": ["m"] * 4,
            "adj": ["aa", "cr", "aa", "cr"],
            "value": [None, 10.0, None, 20.0],
            "lo": [None, 9.0, None, 19.0],
            "hi": [None, 11.0, None, 21.0],
            "data_year": [2023] * 4,
            "backfilled": [False] * 4,
            "status": ["ok"] * 4,
        }
    )
    with_stats = add_stats(obs, spine, {("m", "aa"): (15.0, 14.0, 16.0), ("m", "cr"): (15.0, 14.0, 16.0)})
    assert (
        cell(with_stats, "02", "m", "cr")["rank"] == 1 and cell(with_stats, "02", "m", "aa")["rank"] is None
    )
    stats = breaks_and_summary(with_stats, spine)["m"]
    assert stats["breaks"]["state"] == {"aa": None, "cr": {"q5": [12.0, 14.0, 16.0, 18.0]}}
    assert stats["breaks"]["county"] is None
