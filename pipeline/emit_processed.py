"""Build-only files the site reads to pre-render Factbook pages.

One state file and one counties file per state.
"""

from pathlib import Path

import polars as pl

from pipeline.config import Config
from pipeline.jsonio import write_json
from pipeline.model import ADJ

NCHS_CODES = ("1", "2", "3", "4", "5", "6")


def _mode(row: dict, with_percentile: bool) -> dict | None:
    """One adjustment mode of an indicator, or None when it has no value."""
    if row["value"] is None:
        return None
    out = {
        "value": row["value"],
        "lo": row["lo"],
        "hi": row["hi"],
        "rank": row["rank"],
        "n_ranked": row["n_ranked"],
    }
    if with_percentile:
        out["pct"] = row["pct"]
    out["vs_us"] = row["vs_us"]
    return out


def _indicators(fips: str, cfg: Config, by_key: dict, with_percentile: bool) -> list[dict]:
    """All catalog measures for one jurisdiction, in catalog order."""
    out = []
    for measure in cfg.measures:
        rows = {adj: by_key[(fips, measure.id, adj)] for adj in ADJ}
        first = rows["aa"]
        ok = first["status"] == "ok"
        out.append(
            {
                "measure_id": measure.id,
                "status": first["status"],
                "data_year": first["data_year"] if ok else None,
                "backfilled": bool(first["backfilled"]) if ok else False,
                **{adj: _mode(rows[adj], with_percentile) if ok else None for adj in ADJ},
            }
        )
    return out


def _link(place: dict) -> dict:
    """What a page needs to name and link another county."""
    return {
        "fips": place["fips"],
        "namelsad": place["namelsad"],
        "state_abbr": place["state_abbr"],
        "slug": place["slug"],
        "state_slug": place["state_slug"],
    }


def _state_document(
    state: dict, counties: list[dict], cfg: Config, by_key: dict, locator: dict, build_id: str
):
    flagship = [m.id for m in cfg.measures if m.default_flagship]
    by_class = dict.fromkeys(NCHS_CODES, 0)
    for county in counties:
        by_class[str(county["nchs"])] += county["pop"]
    directory = sorted(counties, key=lambda c: (c["namelsad"].casefold(), c["fips"]))
    return {
        "build_id": build_id,
        "fips": state["fips"],
        "name": state["name"],
        "abbr": state["state_abbr"],
        "slug": state["slug"],
        "pop": state["pop"],
        "land_area_sqmi": state["land_area_sqmi"],
        "county_count": len(counties),
        "census_region": state["census_region"],
        "census_division": state["census_division"],
        "nchs_population": by_class,
        "locator": locator,
        "indicators": _indicators(state["fips"], cfg, by_key, with_percentile=False),
        "counties": [
            {
                "fips": c["fips"],
                "name": c["name"],
                "namelsad": c["namelsad"],
                "slug": c["slug"],
                "pop": c["pop"],
                "nchs": c["nchs"],
                "flagship": {m: by_key[(c["fips"], m, "aa")]["value"] for m in flagship},
            }
            for c in directory
        ],
    }


def _counties_document(
    state: dict,
    counties: list[dict],
    places: dict[str, dict],
    cfg: Config,
    by_key: dict,
    neighbors: dict[str, list[str]],
    peers: dict[str, list[tuple[str, str]]],
    locator: dict,
    build_id: str,
) -> dict:
    entries = {}
    for county in counties:
        fips = county["fips"]
        entries[fips] = {
            "fips": fips,
            "name": county["name"],
            "namelsad": county["namelsad"],
            "slug": county["slug"],
            "state_fips": county["state_fips"],
            "state_abbr": county["state_abbr"],
            "state_slug": county["state_slug"],
            "pop": county["pop"],
            "land_area_sqmi": county["land_area_sqmi"],
            "nchs": county["nchs"],
            "indicators": _indicators(fips, cfg, by_key, with_percentile=True),
            "neighbors": [
                {**_link(places[n]), "cross_state": places[n]["state_fips"] != county["state_fips"]}
                for n in neighbors.get(fips, [])
            ],
            "peers": [
                {**_link(places[p]), "pop": places[p]["pop"], "basis": basis}
                for p, basis in peers.get(fips, [])
            ],
        }
    return {"build_id": build_id, "state_fips": state["fips"], "locator": locator, "counties": entries}


def emit_processed(
    out_dir: Path,
    cfg: Config,
    spine: pl.DataFrame,
    obs: pl.DataFrame,
    neighbors: dict[str, list[str]],
    peers: dict[str, list[tuple[str, str]]],
    county_loc: dict,
    state_loc: dict,
    build_id: str,
) -> None:
    processed = Path(out_dir) / "data" / "processed"
    by_key = {(r["fips"], r["measure_id"], r["adj"]): r for r in obs.to_dicts()}
    places = {record["fips"]: record for record in spine.to_dicts()}
    states = [p for p in places.values() if p["level"] == "state"]
    for state in states:
        fips = state["fips"]
        counties = [p for p in places.values() if p["level"] == "county" and p["state_fips"] == fips]
        write_json(
            processed / "states" / f"{fips}.json",
            _state_document(state, counties, cfg, by_key, state_loc[fips], build_id),
        )
        write_json(
            processed / "counties" / f"{fips}.json",
            _counties_document(
                state, counties, places, cfg, by_key, neighbors, peers, county_loc[fips], build_id
            ),
        )
