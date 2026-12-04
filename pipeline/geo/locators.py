"""SVG path data for the small locator maps on Factbook pages."""

import geopandas as gpd
import polars as pl
import shapely
from shapely import affinity

from pipeline.geo.topo import dissolve_states, nation_and_borders

COUNTY_VIEW = (240, 160, 12)  # width, height, padding
STATE_VIEW = (240, 150, 2)
SIMPLIFY = 0.3  # view units


def _ring(coords, closed: bool, precision: int) -> str:
    points = list(coords)[:-1] if closed else list(coords)
    if len(points) < 2:
        return ""
    text = "L".join(f"{x:.{precision}f},{y:.{precision}f}" for x, y, *_ in points)
    return f"M{text}Z" if closed else f"M{text}"


def svg_path(geom, precision: int = 1) -> str:
    """Path data for a shape: one closed subpath per polygon ring, one open subpath per line."""
    if geom is None or geom.is_empty:
        return ""
    if geom.geom_type == "Polygon":
        rings = [geom.exterior, *geom.interiors]
        return "".join(_ring(ring.coords, True, precision) for ring in rings)
    if geom.geom_type in ("LineString", "LinearRing"):
        return _ring(geom.coords, geom.geom_type == "LinearRing", precision)
    if hasattr(geom, "geoms"):
        return "".join(svg_path(part, precision) for part in geom.geoms)
    return ""


def fit(bounds: tuple[float, float, float, float], width: float, height: float, padding: float):
    """(scale, dx, dy) centring `bounds` in the padded view, aspect ratio kept: x' = scale * x + dx."""
    minx, miny, maxx, maxy = bounds
    inner_w, inner_h = width - 2 * padding, height - 2 * padding
    span_w, span_h = max(maxx - minx, 1e-9), max(maxy - miny, 1e-9)
    scale = min(inner_w / span_w, inner_h / span_h)
    dx = padding + (inner_w - scale * span_w) / 2 - scale * minx
    dy = padding + (inner_h - scale * span_h) / 2 - scale * miny
    return scale, dx, dy


def _place(geom, transform: tuple[float, float, float]):
    scale, dx, dy = transform
    moved = affinity.affine_transform(geom, [scale, 0, 0, scale, dx, dy])
    return shapely.simplify(moved, SIMPLIFY, preserve_topology=True)


def county_locators(
    projected: gpd.GeoDataFrame, spine: pl.DataFrame, neighbors: dict[str, list[str]]
) -> dict:
    """state fips -> its counties' paths in a 240 x 160 view, plus out-of-state neighbours."""
    width, height, padding = COUNTY_VIEW
    out = {}
    states = spine.filter(pl.col("level") == "state")["fips"].to_list()
    for state_fips in states:
        members = list(projected.index[projected["state_fips"] == state_fips])
        transform = fit(tuple(projected.geometry[members].total_bounds), width, height, padding)
        outside = sorted({n for fips in members for n in neighbors.get(fips, []) if n[:2] != state_fips})
        out[state_fips] = {
            "viewBox": f"0 0 {width} {height}",
            "paths": {fips: svg_path(_place(projected.geometry[fips], transform)) for fips in members},
            "outside": {fips: svg_path(_place(projected.geometry[fips], transform)) for fips in outside},
        }
    return out


def state_locators(projected: gpd.GeoDataFrame, spine: pl.DataFrame) -> dict:
    """state fips -> its own shape and a shared national backdrop in a 240 x 150 view."""
    width, height, padding = STATE_VIEW
    states = dissolve_states(projected)
    nation, borders = nation_and_borders(states)
    transform = fit(tuple(projected.total_bounds), width, height, padding)
    backdrop = svg_path(_place(nation, transform)) + svg_path(_place(borders, transform))
    return {
        state_fips: {
            "viewBox": f"0 0 {width} {height}",
            "focus": svg_path(_place(states.geometry[state_fips], transform)),
            "backdrop": backdrop,
        }
        for state_fips in states.index
    }
