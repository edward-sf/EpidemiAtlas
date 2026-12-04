"""Ranks, percentiles, US comparison badges, quantile breaks and summary statistics.

Everything here is computed separately for age-adjusted and crude values, and
only rows that carry a value take part.
"""

from collections import defaultdict

import numpy as np
import polars as pl

from pipeline.model import ADJ


def competition_rank(values: list[float]) -> list[int]:
    """1 = highest; ties share a rank and the next rank is skipped (1, 2, 2, 4)."""
    return [1 + sum(1 for other in values if other > value) for value in values]


def percentile_ranks(values: list[float]) -> list[int]:
    """Whole-number percentile 0-99: the share of values strictly lower."""
    ordered = sorted(values)
    n = len(values)
    return [min((100 * int(np.searchsorted(ordered, value, side="left"))) // n, 99) for value in values]


def vs_us(value: float, lo: float | None, hi: float | None, us_value: float) -> str:
    """Position against the US value. "similar" means the 95% CI contains it; never a significance claim."""
    low, high = (value, value) if lo is None or hi is None else (lo, hi)
    if low <= us_value <= high:
        return "similar"
    return "above" if value > us_value else "below"


def quantile_breaks(values: list[float], k: int) -> list[float]:
    """The k-1 cut points that split the values into k equal-count groups."""
    cuts = np.quantile(np.asarray(values, dtype=float), [i / k for i in range(1, k)], method="linear")
    return [round(float(c), 2) for c in cuts]


def _levels(spine: pl.DataFrame) -> dict[str, tuple[str, str]]:
    """fips -> (level, state_fips)."""
    return {f: (lvl, st) for f, lvl, st in spine.select(["fips", "level", "state_fips"]).iter_rows()}


def add_stats(obs: pl.DataFrame, spine: pl.DataFrame, us: dict) -> pl.DataFrame:
    """Add rank, n_ranked, pct and vs_us columns; rows without a value get nulls."""
    levels = _levels(spine)
    records = obs.to_dicts()

    rank_groups: dict[tuple, list[int]] = defaultdict(list)  # counties within a state; states together
    pct_groups: dict[tuple, list[int]] = defaultdict(list)  # counties nationally
    for i, record in enumerate(records):
        record.update(rank=None, n_ranked=None, pct=None, vs_us=None)
        if record["value"] is None:
            continue
        level, state_fips = levels[record["fips"]]
        scope = state_fips if level == "county" else "all-states"
        rank_groups[(record["measure_id"], record["adj"], level, scope)].append(i)
        if level == "county":
            pct_groups[(record["measure_id"], record["adj"])].append(i)
        us_value = us[(record["measure_id"], record["adj"])][0]
        record["vs_us"] = vs_us(record["value"], record["lo"], record["hi"], us_value)

    for members in rank_groups.values():
        ranks = competition_rank([records[i]["value"] for i in members])
        for i, rank in zip(members, ranks, strict=True):
            records[i]["rank"], records[i]["n_ranked"] = rank, len(members)
    for members in pct_groups.values():
        percentiles = percentile_ranks([records[i]["value"] for i in members])
        for i, pct in zip(members, percentiles, strict=True):
            records[i]["pct"] = pct

    schema = {**obs.schema, "rank": pl.Int32, "n_ranked": pl.Int32, "pct": pl.Int8, "vs_us": pl.String}
    return pl.DataFrame(records, schema=schema)


def _summary(values: list[float]) -> dict:
    return {
        "min": min(values),
        "max": max(values),
        "median": round(float(np.median(values)), 2),
        "n_valid": len(values),
    }


def breaks_and_summary(obs: pl.DataFrame, spine: pl.DataFrame) -> dict:
    """Per measure: quantile breaks and summary statistics, by level and adjustment mode.

    A mode with no values is None; a level with no values in either mode is None.
    """
    levels = _levels(spine)
    measure_ids = obs["measure_id"].unique(maintain_order=True).to_list()
    values: dict[tuple, list[float]] = defaultdict(list)
    for fips, measure_id, adj, value in obs.select(["fips", "measure_id", "adj", "value"]).iter_rows():
        if value is not None:
            values[(measure_id, levels[fips][0], adj)].append(value)

    out = {}
    for measure_id in measure_ids:
        breaks: dict = {}
        summary: dict = {}
        for level, quantiles in (("county", {"q5": 5, "q10": 10}), ("state", {"q5": 5})):
            level_breaks, level_summary = {}, {}
            for adj in ADJ:
                found = values.get((measure_id, level, adj), [])
                level_breaks[adj] = (
                    {n: quantile_breaks(found, k) for n, k in quantiles.items()} if found else None
                )
                level_summary[adj] = _summary(found) if found else None
            has_any = any(level_summary.values())
            breaks[level] = level_breaks if has_any else None
            summary[level] = level_summary if has_any else None
        out[measure_id] = {"breaks": breaks, "summary": summary}
    return out
