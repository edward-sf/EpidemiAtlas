"""Where a county sits among others: the counties it borders and its urban-rural peers."""

from pathlib import Path

import polars as pl

from pipeline.config import Config
from pipeline.errors import SourceFormatError

MAX_PEERS = 6
MIN_IN_STATE_PEERS = 3
ADJACENCY_COLUMNS = ("County GEOID", "Neighbor GEOID")


def load_neighbors(raw_dir: Path, cfg: Config, spine: pl.DataFrame) -> dict[str, list[str]]:
    """county fips -> bordering county fips (any state), sorted; only counties in the spine."""
    filename = cfg.sources["adjacency"]["filename"]
    lines = (Path(raw_dir) / filename).read_text(encoding="utf-8", errors="replace").splitlines()
    header = [cell.strip() for cell in lines[0].split("|")]
    if any(column not in header for column in ADJACENCY_COLUMNS):
        raise SourceFormatError(f"{filename}: expected pipe-delimited columns {', '.join(ADJACENCY_COLUMNS)}")
    county_at, neighbor_at = (header.index(column) for column in ADJACENCY_COLUMNS)

    counties = set(spine.filter(pl.col("level") == "county")["fips"])
    neighbors: dict[str, set[str]] = {fips: set() for fips in counties}
    for line in lines[1:]:
        cells = line.split("|")
        if len(cells) <= max(county_at, neighbor_at):
            continue
        county, neighbor = cells[county_at].strip(), cells[neighbor_at].strip()
        if county != neighbor and county in counties and neighbor in counties:
            neighbors[county].add(neighbor)
    return {fips: sorted(found) for fips, found in sorted(neighbors.items())}


def compute_peers(spine: pl.DataFrame) -> dict[str, list[tuple[str, str]]]:
    """county fips -> up to six (peer fips, basis) pairs in the same NCHS urban-rural class.

    Peers are the closest in population: from the same state first, then, when
    fewer than three exist there, from the same Census division. A county that
    is its state's only county draws from the whole country instead.
    """
    counties = spine.filter(pl.col("level") == "county").select(
        ["fips", "state_fips", "pop", "nchs", "census_division"]
    )
    records = counties.to_dicts()
    per_state: dict[str, int] = {}
    for record in records:
        per_state[record["state_fips"]] = per_state.get(record["state_fips"], 0) + 1

    def closest(me: dict, candidates: list[dict], limit: int) -> list[str]:
        ordered = sorted(candidates, key=lambda c: (abs(c["pop"] - me["pop"]), c["fips"]))
        return [c["fips"] for c in ordered[:limit]]

    peers: dict[str, list[tuple[str, str]]] = {}
    for me in records:
        same_class = [c for c in records if c["nchs"] == me["nchs"] and c["fips"] != me["fips"]]
        if per_state[me["state_fips"]] == 1:
            peers[me["fips"]] = [(fips, "nation") for fips in closest(me, same_class, MAX_PEERS)]
            continue
        in_state = [c for c in same_class if c["state_fips"] == me["state_fips"]]
        found = [(fips, "state") for fips in closest(me, in_state, MAX_PEERS)]
        if len(found) < MIN_IN_STATE_PEERS:
            in_division = [
                c
                for c in same_class
                if c["state_fips"] != me["state_fips"] and c["census_division"] == me["census_division"]
            ]
            found += [(fips, "division") for fips in closest(me, in_division, MAX_PEERS - len(found))]
        peers[me["fips"]] = found
    return dict(sorted(peers.items()))
