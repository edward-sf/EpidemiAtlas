"""The jurisdiction spine: 51 states then their counties, in the order every artifact uses."""

from collections import defaultdict
from pathlib import Path

import geopandas as gpd
import polars as pl

from pipeline.config import Config
from pipeline.errors import DataIntegrityError, SourceFormatError
from pipeline.model import SPINE_COLUMNS
from pipeline.slugs import slugify

# FIPS state codes 01-56 skip five numbers; everything above 56 is a territory.
STATE_FIPS = frozenset(f"{n:02d}" for n in range(1, 57)) - {"03", "07", "14", "43", "52"}

SQ_METERS_PER_SQ_MILE = 2_589_988.110336
REGIONS = {1: "northeast", 2: "midwest", 3: "south", 4: "west"}
BOUNDARY_FIELDS = ["GEOID", "STATEFP", "NAME", "NAMELSAD", "STUSPS", "STATE_NAME", "ALAND"]


def _require(columns, needed: list[str], filename: str) -> None:
    missing = [c for c in needed if c not in columns]
    if missing:
        raise SourceFormatError(f"{filename}: missing column(s) {', '.join(missing)}")


def load_boundaries(raw_dir: Path, cfg: Config) -> gpd.GeoDataFrame:
    """County shapes for the 50 states + DC, in longitude/latitude, sorted by FIPS."""
    filename = cfg.sources["boundaries"]["filename"]
    gdf = gpd.read_file(Path(raw_dir) / filename)
    _require(gdf.columns, BOUNDARY_FIELDS, filename)
    gdf = gdf[gdf["STATEFP"].isin(STATE_FIPS)].to_crs(4326)
    return gdf.sort_values("GEOID").reset_index(drop=True)


def _read_text_table(path: Path) -> pl.DataFrame:
    return pl.read_csv(path, infer_schema_length=0, encoding="latin1")


def _load_population(raw_dir: Path, cfg: Config) -> dict[str, dict]:
    """fips (2 or 5 chars) -> population, Census region and division."""
    source = cfg.sources["popest"]
    pop_column = f"POPESTIMATE{source['year']}"
    table = _read_text_table(Path(raw_dir) / source["filename"])
    _require(
        table.columns, ["SUMLEV", "REGION", "DIVISION", "STATE", "COUNTY", pop_column], source["filename"]
    )
    out: dict[str, dict] = {}
    for record in table.iter_rows(named=True):
        level = int(record["SUMLEV"])
        state = f"{int(record['STATE']):02d}"
        if level not in (40, 50) or state not in STATE_FIPS:
            continue
        fips = state if level == 40 else f"{state}{int(record['COUNTY']):03d}"
        out[fips] = {
            "pop": int(record[pop_column]),
            "census_region": REGIONS[int(record["REGION"])],
            "census_division": int(record["DIVISION"]),
        }
    return out


def _load_nchs(raw_dir: Path, cfg: Config) -> dict[str, int]:
    """county fips -> NCHS urban-rural code 1-6. FIPS may be one column or a state/county pair."""
    source = cfg.sources["nchs"]
    table = _read_text_table(Path(raw_dir) / source["filename"])
    code_column = source["code_column"]
    if source.get("fips_column"):
        _require(table.columns, [source["fips_column"], code_column], source["filename"])
        fips = [str(v).zfill(5) for v in table[source["fips_column"]]]
    else:
        state_column, county_column = source["state_fips_column"], source["county_fips_column"]
        _require(table.columns, [state_column, county_column, code_column], source["filename"])
        fips = [
            f"{int(s):02d}{int(c):03d}"
            for s, c in zip(table[state_column], table[county_column], strict=True)
        ]
    return {f: int(code) for f, code in zip(fips, table[code_column], strict=True) if code not in (None, "")}


def _check_unique_slugs(counties: list[dict]) -> None:
    by_slug: dict[tuple[str, str], list[str]] = defaultdict(list)
    for county in counties:
        by_slug[(county["state_fips"], county["slug"])].append(county["fips"])
    clashes = [
        f"{slug!r} in state {state}: {', '.join(fips)}"
        for (state, slug), fips in by_slug.items()
        if len(fips) > 1
    ]
    if clashes:
        raise DataIntegrityError("county slugs collide within a state — " + "; ".join(clashes))


def build_spine(raw_dir: Path, cfg: Config, boundaries: gpd.GeoDataFrame | None = None) -> pl.DataFrame:
    boundaries = load_boundaries(raw_dir, cfg) if boundaries is None else boundaries
    population = _load_population(raw_dir, cfg)
    nchs = _load_nchs(raw_dir, cfg)

    counties: list[dict] = []
    state_info: dict[str, dict] = {}
    for feature in boundaries[BOUNDARY_FIELDS].to_dict("records"):
        state_fips = feature["STATEFP"]
        info = state_info.setdefault(
            state_fips,
            {"abbr": feature["STUSPS"], "name": feature["STATE_NAME"], "aland": 0},
        )
        info["aland"] += int(feature["ALAND"])
        counties.append(
            {
                "fips": feature["GEOID"],
                "level": "county",
                "name": feature["NAME"],
                "namelsad": feature["NAMELSAD"],
                "state_fips": state_fips,
                "state_abbr": info["abbr"],
                "state_name": info["name"],
                "slug": slugify(feature["NAMELSAD"]),
                "state_slug": slugify(info["name"]),
                "aland": int(feature["ALAND"]),
                "nchs": nchs.get(feature["GEOID"]),
            }
        )

    no_population = sorted(c["fips"] for c in counties if c["fips"] not in population)
    no_population += sorted(s for s in state_info if s not in population)
    if no_population:
        raise DataIntegrityError(f"no population estimate for: {', '.join(no_population)}")
    no_nchs = sorted(c["fips"] for c in counties if c["nchs"] is None)
    if no_nchs:
        raise DataIntegrityError(f"no NCHS urban-rural code for: {', '.join(no_nchs)}")
    _check_unique_slugs(counties)

    states = [
        {
            "fips": state_fips,
            "level": "state",
            "name": info["name"],
            "namelsad": info["name"],
            "state_fips": state_fips,
            "state_abbr": info["abbr"],
            "state_name": info["name"],
            "slug": slugify(info["name"]),
            "state_slug": slugify(info["name"]),
            "aland": info["aland"],
            "nchs": None,
        }
        for state_fips, info in sorted(state_info.items())
    ]

    rows = []
    for idx, entry in enumerate(states + sorted(counties, key=lambda c: c["fips"])):
        aland = entry.pop("aland")
        rows.append(
            {
                "idx": idx,
                **entry,
                **population[entry["fips"]],
                "land_area_sqmi": round(aland / SQ_METERS_PER_SQ_MILE, 1),
            }
        )
    schema = {
        "idx": pl.Int32,
        "pop": pl.Int64,
        "land_area_sqmi": pl.Float64,
        "nchs": pl.Int8,
        "census_division": pl.Int8,
    }
    return pl.DataFrame(rows, schema_overrides=schema, infer_schema_length=None).select(SPINE_COLUMNS)
