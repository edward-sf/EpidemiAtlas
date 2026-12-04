"""Run every stage in order and write all artifacts."""

import shutil
from pathlib import Path

import polars as pl

from pipeline.brfss import load_brfss
from pipeline.config import Config
from pipeline.context import compute_peers, load_neighbors
from pipeline.emit_processed import emit_processed
from pipeline.emit_public import emit_public
from pipeline.errors import ConfigError
from pipeline.geo.locators import county_locators, state_locators
from pipeline.geo.topo import build_topology, jurisdiction_bounds, merge_states, project_counties
from pipeline.jsonio import make_build_id, validate
from pipeline.places import load_places
from pipeline.spine import build_spine, load_boundaries
from pipeline.stats import add_stats, breaks_and_summary

# The only folders a build writes to, and so the only ones it empties first.
PUBLIC_DATA = Path("public") / "data"
PROCESSED = Path("data") / "processed"
STAGING = ".pipeline-staging"


def output_files(out_dir: Path) -> list[Path]:
    """Every file a build wrote, in a stable order."""
    return sorted(p for owned in (PUBLIC_DATA, PROCESSED) for p in (Path(out_dir) / owned).rglob("*.json"))


def _schema_for(path: Path, out_dir: Path) -> str:
    relative = path.relative_to(out_dir).as_posix()
    if relative.startswith("public/data/metrics/"):
        return "metrics"
    if relative.startswith("data/processed/states/"):
        return "processed-state"
    if relative.startswith("data/processed/counties/"):
        return "processed-counties"
    return {
        "public/data/catalog.json": "catalog",
        "public/data/search-index.json": "search-index",
        "public/data/geo/jurisdictions.json": "jurisdictions",
        "public/data/geo/us-albers.topo.json": "topology",
    }[relative]


def run_build(raw_dir: Path, out_dir: Path, cfg: Config) -> str:
    """Build every artifact from the files in raw_dir into out_dir; returns the build ID."""
    raw_dir, out_dir = Path(raw_dir), Path(out_dir)
    if not cfg.sources["synthetic"] and not cfg.sources["places"]["us_row_derivation"].strip():
        raise ConfigError(
            "places.us_row_derivation is empty in sources.yaml: record how the PLACES US row is derived "
            "(run `pipeline verify-sources` and see the plan's Task 2) before a real build"
        )
    build_id = make_build_id(cfg, raw_dir)  # reads every raw file, so a missing one fails first

    # Everything is written and checked in a staging folder; the real output is replaced only at
    # the end, so a build that fails leaves the previous output exactly as it was.
    staging = out_dir / STAGING
    shutil.rmtree(staging, ignore_errors=True)
    try:
        _build_into(staging, raw_dir, cfg, build_id)
        for path in output_files(staging):
            validate(path, _schema_for(path, staging))
        for owned in (PUBLIC_DATA, PROCESSED):  # nothing stale survives from an earlier build
            target = out_dir / owned
            if target.exists():
                shutil.rmtree(target)
            target.parent.mkdir(parents=True, exist_ok=True)
            (staging / owned).replace(target)
    finally:
        shutil.rmtree(staging, ignore_errors=True)
    return build_id


def _build_into(out_dir: Path, raw_dir: Path, cfg: Config, build_id: str) -> None:
    boundaries = load_boundaries(raw_dir, cfg)
    spine = build_spine(raw_dir, cfg, boundaries)
    places = load_places(raw_dir, cfg, spine)
    states = load_brfss(raw_dir, cfg, spine, places.headline_year)
    obs = add_stats(pl.concat([states, places.county_obs]), spine, places.us)
    stats = breaks_and_summary(obs, spine)

    projected = project_counties(boundaries, spine)
    bounds = jurisdiction_bounds(boundaries, projected, spine)
    merged = merge_states(projected)
    topo = build_topology(projected, spine, merged)

    neighbors = load_neighbors(raw_dir, cfg, spine)
    peers = compute_peers(spine)
    county_loc = county_locators(projected, spine, neighbors)
    state_loc = state_locators(projected, spine, merged)

    emit_public(out_dir, cfg, spine, obs, places, stats, bounds, topo, build_id)
    emit_processed(out_dir, cfg, spine, obs, neighbors, peers, county_loc, state_loc, build_id)
