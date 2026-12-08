"""State survey estimates from the BRFSS Prevalence & Trends tables, with fallback to earlier years."""

from pathlib import Path

import polars as pl

from pipeline.config import Config
from pipeline.errors import ConfigError, DataIntegrityError
from pipeline.model import OBS_COLUMNS
from pipeline.places import OBS_SCHEMA, check_range, parse_number, parse_year, read_string_table

REQUIRED_COLUMNS = [
    "year",
    "locationabbr",
    "break_out",
    "questionid",
    "responseid",
    "data_value",
    "confidence_limit_low",
    "confidence_limit_high",
]

# (state abbr, measure_id, year) -> (value, lo, hi)
Estimates = dict[tuple[str, str, int], tuple[float, float | None, float | None]]


def _parse(path: Path, measure_by_question: dict[tuple[str, str], str], states: set[str]) -> Estimates:
    """Published overall figures for the catalog's questions; blank values are skipped."""
    estimates: Estimates = {}
    seen: set[tuple[str, str, int]] = set()
    table = read_string_table(path, REQUIRED_COLUMNS)
    for row in table.select(REQUIRED_COLUMNS).iter_rows(named=True):
        measure_id = measure_by_question.get((row["questionid"], row["responseid"]))
        state = row["locationabbr"]
        if measure_id is None or state not in states or row["break_out"] != "Overall":
            continue
        where = f"{path.name}: {state}, {row['questionid']}/{row['responseid']}, {row['year']}"
        key = (state, measure_id, parse_year(row["year"], where))
        if key in seen:
            raise DataIntegrityError(f"{where}: more than one row")
        seen.add(key)
        value = parse_number(row["data_value"], where, "data_value")
        if value is None:
            continue  # CDC withholds a figure by leaving it blank
        lo = parse_number(row["confidence_limit_low"], where, "confidence_limit_low")
        hi = parse_number(row["confidence_limit_high"], where, "confidence_limit_high")
        check_range(value, lo, hi, where)
        estimates[key] = (value, lo, hi)
    return estimates


def _check_headline_coverage(
    cfg: Config, by_mode: dict, states: set[str], headline_year: dict[str, int]
) -> None:
    """Fail when a mapped measure has a headline-year figure for fewer than half the states.

    One or two states missing a survey year is normal and handled by fallback. Most of them
    missing means the question ID, the break_out label or the survey year changed upstream.
    """
    for measure in cfg.measures:
        if measure.brfss is None:
            continue
        year = headline_year[measure.id]
        covered = {
            state
            for estimates in by_mode.values()
            for (state, measure_id, y) in estimates
            if measure_id == measure.id and y == year
        }
        if 2 * len(covered) < len(states):
            question = "/".join(measure.brfss.question_ids)
            raise DataIntegrityError(
                f"measure {measure.id}: only {len(covered)} of {len(states)} states have a BRFSS figure for "
                f"{year} (question {question}, response {measure.brfss.response_id}). "
                "Has the question ID, the break_out label or the survey year changed upstream?"
            )


def load_brfss(
    raw_dir: Path, cfg: Config, spine: pl.DataFrame, headline_year: dict[str, int]
) -> pl.DataFrame:
    """One row per (state, measure, adjustment mode), in spine then catalog order."""
    brfss = cfg.sources["brfss"]
    states = spine.filter(pl.col("level") == "state").select(["fips", "state_abbr"])
    abbreviations = set(states["state_abbr"])
    measure_by_question = {
        (question_id, m.brfss.response_id): m.id
        for m in cfg.measures
        if m.brfss is not None
        for question_id in m.brfss.question_ids
    }
    by_mode = {
        "aa": _parse(Path(raw_dir) / brfss["age_adjusted"]["filename"], measure_by_question, abbreviations),
        "cr": _parse(Path(raw_dir) / brfss["crude"]["filename"], measure_by_question, abbreviations),
    }
    fallback = int(brfss["max_fallback_years"])
    # A year outside brfss.years is never downloaded, so the look-back would stop short without saying so.
    needed = {
        year
        for m in cfg.measures
        if m.brfss is not None
        for year in range(headline_year[m.id] - fallback, headline_year[m.id] + 1)
    }
    absent = sorted(needed - {int(year) for year in brfss["years"]})
    if absent:
        raise ConfigError(
            f"brfss.years in sources.yaml lacks {', '.join(map(str, absent))}: with max_fallback_years "
            f"{fallback}, a state figure may come from those survey years, so they must be downloaded"
        )
    _check_headline_coverage(cfg, by_mode, abbreviations, headline_year)

    rows = []
    for fips, abbr in states.iter_rows():
        for measure in cfg.measures:
            if measure.brfss is None:
                rows += [
                    (fips, measure.id, adj, None, None, None, None, False, "not_published") for adj in by_mode
                ]
                continue
            headline = headline_year[measure.id]
            # one year for both modes: the most recent in which either has a figure
            year = next(
                (
                    y
                    for y in range(headline, headline - fallback - 1, -1)
                    if any((abbr, measure.id, y) in estimates for estimates in by_mode.values())
                ),
                None,
            )
            if year is None:
                rows += [(fips, measure.id, adj, None, None, None, None, False, "missing") for adj in by_mode]
                continue
            for adj, estimates in by_mode.items():
                value, lo, hi = estimates.get((abbr, measure.id, year), (None, None, None))
                rows.append((fips, measure.id, adj, value, lo, hi, year, year != headline, "ok"))
    return pl.DataFrame(rows, schema=OBS_SCHEMA, orient="row").select(OBS_COLUMNS)
