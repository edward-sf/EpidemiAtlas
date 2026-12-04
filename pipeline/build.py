"""Run every stage in order and write all artifacts."""

from pathlib import Path

import polars as pl

from pipeline.brfss import load_brfss
from pipeline.config import Config
from pipeline.context import compute_peers, load_neighbors
from pipeline.emit_processed import emit_processed
from pipeline.emit_public import emit_public
from pipeline.geo.locators import county_locators, state_locators
from pipeline.geo.topo import build_topology, jurisdiction_bounds, project_counties
from pipeline.jsonio import make_build_id
from pipeline.places import load_places
from pipeline.spine import build_spine, load_boundaries
from pipeline.stats import add_stats, breaks_and_summary


def run_build(raw_dir: Path, out_dir: Path, cfg: Config) -> str:
    """Build every artifact from the files in raw_dir into out_dir; returns the build ID."""
    raw_dir, out_dir = Path(raw_dir), Path(out_dir)
    build_id = make_build_id(cfg)

    spine = build_spine(raw_dir, cfg)
    places = load_places(raw_dir, cfg, spine)
    states = load_brfss(raw_dir, cfg, spine, places.headline_year)
    obs = add_stats(pl.concat([states, places.county_obs]), spine, places.us)
    stats = breaks_and_summary(obs, spine)

    boundaries = load_boundaries(raw_dir, cfg)
    projected = project_counties(boundaries, spine)
    bounds = jurisdiction_bounds(boundaries, projected, spine)
    topo = build_topology(projected, spine)

    neighbors = load_neighbors(raw_dir, cfg, spine)
    peers = compute_peers(spine)
    county_loc = county_locators(projected, spine, neighbors)
    state_loc = state_locators(projected, spine)

    emit_public(out_dir, cfg, spine, obs, places, stats, bounds, topo, build_id)
    emit_processed(out_dir, cfg, spine, obs, neighbors, peers, county_loc, state_loc, build_id)
    return build_id
