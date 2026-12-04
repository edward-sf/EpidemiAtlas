import pytest

from pipeline.geo.topo import build_topology, jurisdiction_bounds, project_counties
from pipeline.spine import build_spine, load_boundaries


@pytest.fixture(scope="module")
def geo(mini_raw, mini_cfg):
    spine = build_spine(mini_raw, mini_cfg)
    boundaries = load_boundaries(mini_raw, mini_cfg)
    projected = project_counties(boundaries, spine)
    return spine, boundaries, projected


def test_project_counties(geo):
    _spine, _boundaries, projected = geo
    assert list(projected.index) == ["09110", "09170", "11001", "21067", "21111", "51013", "51059", "51600"]
    assert projected.loc["51059", "state_fips"] == "51"
    minx, miny, maxx, maxy = projected.total_bounds
    assert 0 <= minx and maxx <= 975 and 0 <= miny and maxy <= 610


def test_topology_objects(geo):
    spine, _boundaries, projected = geo
    topo = build_topology(projected, spine)
    assert topo["type"] == "Topology"
    assert set(topo["objects"]) == {"counties", "states", "state_borders", "nation"}
    counties = topo["objects"]["counties"]["geometries"]
    assert [g["id"] for g in counties] == [
        "09110",
        "09170",
        "11001",
        "21067",
        "21111",
        "51013",
        "51059",
        "51600",
    ]
    assert [g["id"] for g in topo["objects"]["states"]["geometries"]] == ["09", "11", "21", "51"]
    for name in ("counties", "states"):
        assert all(set(g) <= {"type", "arcs", "id"} for g in topo["objects"][name]["geometries"])
        assert all(g["arcs"] for g in topo["objects"][name]["geometries"])
    assert topo["arcs"]


def test_topology_is_plain_json(geo):
    import json

    spine, _boundaries, projected = geo
    topo = build_topology(projected, spine)
    assert json.loads(json.dumps(topo)) == topo


def test_state_borders_are_interior_lines(geo):
    spine, _boundaries, projected = geo
    topo = build_topology(projected, spine)
    borders = topo["objects"]["state_borders"]["geometries"]
    assert len(borders) == 1 and borders[0]["type"] in {"MultiLineString", "LineString"}
    nation = topo["objects"]["nation"]["geometries"]
    assert len(nation) == 1 and nation[0]["type"] in {"MultiPolygon", "Polygon"}


def test_bounds(geo):
    spine, boundaries, projected = geo
    b = jurisdiction_bounds(boundaries, projected, spine)
    assert set(b) == set(spine["fips"])
    assert b["51059"]["bbox"] == [-77.5, 38.6, -77.17, 39.0]
    x, y, w, h = b["51059"]["albers"]
    assert 0 <= x <= 975 and 0 <= y <= 610 and w > 0 and h > 0
    assert b["51"]["bbox"] == [-77.6, 38.6, -77.12, 39.0]
    sx, sy, sw, sh = b["51"]["albers"]
    assert sx <= x and sy <= y and sw >= w and sh >= h


def test_state_borders_list_each_arc_once(geo):
    spine, _boundaries, projected = geo
    borders = build_topology(projected, spine)["objects"]["state_borders"]["geometries"][0]
    flat = [arc if arc >= 0 else ~arc for arc in _flatten(borders["arcs"])]
    assert len(flat) == len(set(flat))


def test_synthetic_neighbours_share_border_vertices(geo):
    # real Census shapes repeat the same vertices on both sides of a border; the synthetic ones must too
    _spine, boundaries, _projected = geo
    shapes = boundaries.set_index("GEOID").geometry
    for a, b in [("11001", "51013"), ("51013", "51059"), ("51059", "51600"), ("09110", "09170")]:
        shared = shapes[a].boundary.intersection(shapes[b].boundary)
        ends = {c for c in shared.coords} if shared.geom_type == "LineString" else set()
        assert shared.length > 0 and ends <= set(shapes[a].exterior.coords) & set(
            shapes[b].exterior.coords
        ), (a, b)


def test_state_border_between_dc_and_virginia(geo):
    spine, _boundaries, projected = geo
    topo = build_topology(projected, spine)
    borders = topo["objects"]["state_borders"]["geometries"]
    assert len(borders) == 1 and borders[0]["arcs"]
    arc = borders[0]["arcs"][0] if borders[0]["type"] == "LineString" else borders[0]["arcs"][0][0]
    index = arc if arc >= 0 else ~arc
    used_by_states = [
        abs(a) if a >= 0 else ~a for g in topo["objects"]["states"]["geometries"] for a in _flatten(g["arcs"])
    ]
    assert used_by_states.count(index) == 2  # the border is the very arc DC and Virginia share


def _flatten(arcs):
    for item in arcs:
        if isinstance(item, list):
            yield from _flatten(item)
        else:
            yield item


def test_topology_without_any_shared_state_border(geo):
    spine, _boundaries, projected = geo
    import polars as pl

    apart = projected.loc[["09110", "21067"]]
    topo = build_topology(apart, spine.filter(pl.col("fips").is_in(["09", "21", "09110", "21067"])))
    assert topo["objects"]["state_borders"]["geometries"] == []
    assert [g["id"] for g in topo["objects"]["states"]["geometries"]] == ["09", "21"]
