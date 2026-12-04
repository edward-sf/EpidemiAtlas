"""County estimates from CDC PLACES: primary release, backfill release, and the US row."""

from dataclasses import dataclass
from pathlib import Path

import polars as pl

from pipeline.config import Config
from pipeline.errors import DataIntegrityError, SourceFormatError
from pipeline.model import ADJ, OBS_COLUMNS

REQUIRED_COLUMNS = [
    "year",
    "stateabbr",
    "locationid",
    "measureid",
    "data_value_type",
    "data_value",
    "low_confidence_limit",
    "high_confidence_limit",
]
ADJ_BY_TYPE = {"Age-adjusted prevalence": "aa", "Crude prevalence": "cr"}

OBS_SCHEMA = {
    "fips": pl.String,
    "measure_id": pl.String,
    "adj": pl.String,
    "value": pl.Float64,
    "lo": pl.Float64,
    "hi": pl.Float64,
    "data_year": pl.Int16,
    "backfilled": pl.Boolean,
    "status": pl.String,
}

# (locationid, measure_id, adj) -> (value, lo, hi, year); value is None when CDC left it blank
Estimates = dict[tuple[str, str, str], tuple[float | None, float | None, float | None, int]]


@dataclass(frozen=True)
class PlacesData:
    county_obs: pl.DataFrame
    us: dict[tuple[str, str], tuple[float, float, float]]
    headline_year: dict[str, int]


def read_string_table(path: Path, required: list[str]) -> pl.DataFrame:
    """Read a CSV with every column as text, failing clearly if a needed column is absent."""
    table = pl.read_csv(path, infer_schema_length=0)
    missing = [c for c in required if c not in table.columns]
    if missing:
        raise SourceFormatError(f"{path.name}: missing column(s) {', '.join(missing)}")
    return table


def parse_number(text: str | None, where: str, column: str) -> float | None:
    """A published number, or None when the cell is blank. Anything else is an upstream fault."""
    if text is None or text.strip() == "":
        return None
    try:
        return float(text)
    except ValueError:
        raise DataIntegrityError(f"{where}: {column} {text!r} is not a number") from None


def parse_year(text: str | None, where: str) -> int:
    if text is None or not text.strip().isdigit():
        raise DataIntegrityError(f"{where}: year {text!r} is not a year")
    return int(text)


def check_range(value: float, lo: float | None, hi: float | None, where: str) -> None:
    """A percentage and its limits must lie in 0-100, and the limits must bracket the value."""
    for label, number in (("value", value), ("lower limit", lo), ("upper limit", hi)):
        if number is not None and not 0 <= number <= 100:
            raise DataIntegrityError(f"{where}: {label} {number} is outside 0-100")
    if lo is not None and hi is not None and not lo <= value <= hi:
        raise DataIntegrityError(f"{where}: confidence interval {lo}-{hi} does not contain {value}")


def _parse(
    table: pl.DataFrame, filename: str, measure_by_places_id: dict[str, str]
) -> tuple[Estimates, set[str]]:
    """All catalog estimates in a release file, plus every location ID the file mentions."""
    estimates: Estimates = {}
    locations: set[str] = set()
    for row in table.select(REQUIRED_COLUMNS).iter_rows(named=True):
        location, places_id = row["locationid"], row["measureid"]
        locations.add(location)
        measure_id = measure_by_places_id.get(places_id)
        if measure_id is None:
            continue
        adj = ADJ_BY_TYPE.get(row["data_value_type"])
        if adj is None:  # dropping these silently would turn a relabelled column into missing data
            raise SourceFormatError(
                f"{filename}: unknown data_value_type {row['data_value_type']!r} for measure {places_id}; "
                f"expected one of {sorted(ADJ_BY_TYPE)}"
            )
        where = f"{filename}: location {location}, measure {places_id}, {row['data_value_type']}"
        key = (location, measure_id, adj)
        if key in estimates:
            raise DataIntegrityError(f"{where}: more than one row")
        value = parse_number(row["data_value"], where, "data_value")
        lo = parse_number(row["low_confidence_limit"], where, "low_confidence_limit")
        hi = parse_number(row["high_confidence_limit"], where, "high_confidence_limit")
        if value is not None:
            if lo is None or hi is None:
                raise DataIntegrityError(f"{where}: value {value} has no confidence interval")
            check_range(value, lo, hi, where)
        estimates[key] = (value, lo, hi, parse_year(row["year"], where))
    return estimates, locations


def _headline_years(primary: Estimates, cfg: Config) -> dict[str, int]:
    years: dict[str, set[int]] = {m.id: set() for m in cfg.measures}
    for (_location, measure_id, _adj), (_v, _lo, _hi, year) in primary.items():
        years[measure_id].add(year)
    headline = {}
    for measure_id, seen in years.items():
        if len(seen) != 1:
            raise DataIntegrityError(
                f"measure {measure_id}: expected one survey year in the primary release, found {sorted(seen)}"
            )
        headline[measure_id] = next(iter(seen))
    return headline


def _us_benchmarks(primary: Estimates, cfg: Config) -> dict[tuple[str, str], tuple[float, float, float]]:
    us_id = cfg.sources["places"]["us_location_id"]
    us = {}
    for measure in cfg.measures:
        for adj in ADJ:
            value, lo, hi, _year = primary.get((us_id, measure.id, adj), (None, None, None, 0))
            if value is None:
                raise DataIntegrityError(f"measure {measure.id} ({adj}): the primary release has no US value")
            us[(measure.id, adj)] = (value, lo, hi)
    return us


def _check_same_counties(spine_fips: list[str], file_locations: set[str], us_id: str) -> None:
    in_file = file_locations - {us_id}
    only_spine = sorted(set(spine_fips) - in_file)
    only_file = sorted(in_file - set(spine_fips))
    if only_spine or only_file:
        missing_from_places = ", ".join(only_spine) or "none"
        missing_from_spine = ", ".join(only_file) or "none"
        raise DataIntegrityError(
            f"county sets differ — in the boundary spine but not in PLACES: {missing_from_places}; "
            f"in PLACES but not in the spine: {missing_from_spine}"
        )


def _has_value(release: Estimates, fips: str, measure_id: str) -> bool:
    return any(release.get((fips, measure_id, adj), (None,))[0] is not None for adj in ADJ)


def _year_of(release: Estimates, fips: str, measure_id: str) -> int:
    return next(release[(fips, measure_id, adj)][3] for adj in ADJ if (fips, measure_id, adj) in release)


def _choose_release(primary: Estimates, backfill: Estimates, fips: str, measure_id: str):
    """Which release supplies both modes of one county measure: (release, backfilled), or (None, False).

    Both modes always come from the same release, so they share one survey year. A county whose
    primary rows exist but are blank was suppressed by CDC on purpose; it stays missing rather than
    showing the earlier release's figure. Only a county with no primary rows at all is backfilled.
    """
    if _has_value(primary, fips, measure_id):
        return primary, False
    in_primary = any((fips, measure_id, adj) in primary for adj in ADJ)
    if not in_primary and _has_value(backfill, fips, measure_id):
        return backfill, True
    return None, False


def load_places(raw_dir: Path, cfg: Config, spine: pl.DataFrame) -> PlacesData:
    places = cfg.sources["places"]
    measure_by_places_id = {m.places_measure_id: m.id for m in cfg.measures}
    primary_name, backfill_name = places["primary"]["filename"], places["backfill"]["filename"]
    primary, primary_locations = _parse(
        read_string_table(Path(raw_dir) / primary_name, REQUIRED_COLUMNS), primary_name, measure_by_places_id
    )
    backfill, _ = _parse(
        read_string_table(Path(raw_dir) / backfill_name, REQUIRED_COLUMNS),
        backfill_name,
        measure_by_places_id,
    )

    counties = spine.filter(pl.col("level") == "county")["fips"].to_list()
    _check_same_counties(counties, primary_locations, places["us_location_id"])

    rows = []
    for fips in counties:  # the grid comes from the spine, never from the file's rows
        for measure in cfg.measures:
            release, backfilled = _choose_release(primary, backfill, fips, measure.id)
            for adj in ADJ:
                value, lo, hi, year = (release or {}).get((fips, measure.id, adj), (None, None, None, 0))
                if release is None:
                    rows.append((fips, measure.id, adj, None, None, None, None, False, "missing"))
                else:
                    year = year or _year_of(release, fips, measure.id)
                    rows.append((fips, measure.id, adj, value, lo, hi, year, backfilled, "ok"))

    return PlacesData(
        county_obs=pl.DataFrame(rows, schema=OBS_SCHEMA, orient="row").select(OBS_COLUMNS),
        us=_us_benchmarks(primary, cfg),
        headline_year=_headline_years(primary, cfg),
    )
