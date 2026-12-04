from pathlib import Path

import pytest

from pipeline.config import load_config

RAW_MINI = Path("tests/raw_mini")


@pytest.fixture(scope="session")
def mini_raw() -> Path:
    return RAW_MINI


@pytest.fixture(scope="session")
def mini_cfg():
    return load_config(sources_path=RAW_MINI / "sources.yaml")


@pytest.fixture(scope="session")
def mini_all(mini_raw, mini_cfg):
    """Spine, observations with statistics, and PLACES data for the synthetic inputs."""
    from types import SimpleNamespace

    import polars as pl

    from pipeline.brfss import load_brfss
    from pipeline.places import load_places
    from pipeline.spine import build_spine
    from pipeline.stats import add_stats

    spine = build_spine(mini_raw, mini_cfg)
    places = load_places(mini_raw, mini_cfg, spine)
    states = load_brfss(mini_raw, mini_cfg, spine, places.headline_year)
    obs = add_stats(pl.concat([states, places.county_obs]), spine, places.us)
    return SimpleNamespace(spine=spine, obs=obs, us=places.us, places=places, cfg=mini_cfg)


@pytest.fixture(scope="session")
def mini_all_geo(mini_raw, mini_cfg, mini_all):
    """Projected county shapes and neighbours for the synthetic inputs."""
    from types import SimpleNamespace

    from pipeline.context import load_neighbors
    from pipeline.geo.topo import project_counties
    from pipeline.spine import load_boundaries

    boundaries = load_boundaries(mini_raw, mini_cfg)
    return SimpleNamespace(
        spine=mini_all.spine,
        boundaries=boundaries,
        projected=project_counties(boundaries, mini_all.spine),
        neighbors=load_neighbors(mini_raw, mini_cfg, mini_all.spine),
    )


@pytest.fixture(scope="session")
def mini_built(mini_raw, mini_cfg, tmp_path_factory):
    """A full build of the synthetic inputs; returns the output folder."""
    from pipeline.build import run_build

    out_dir = tmp_path_factory.mktemp("built")
    run_build(mini_raw, out_dir, mini_cfg)
    return out_dir
