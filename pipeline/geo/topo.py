"""The national map file (TopoJSON in the Albers USA frame) and per-jurisdiction bounds."""

import json

import geopandas as gpd
import pandas as pd
import polars as pl
import shapely
import topojson

from pipeline.geo.albers_usa import AlbersUsa

# Chosen against the real national file: a 10,000-step grid (what us-atlas uses) and a quarter of a
# frame unit of simplification give about 190 KB gzipped, with every county keeping a shape.
QUANTIZATION = 1e4
SIMPLIFY_TOLERANCE = 0.25
OBJECT_ORDER = ("counties", "states", "state_borders", "nation")


def project_counties(boundaries: gpd.GeoDataFrame, spine: pl.DataFrame) -> gpd.GeoDataFrame:
    """County shapes in the Albers USA frame, indexed by FIPS in spine order."""
    albers = AlbersUsa()
    by_fips = boundaries.set_index("GEOID")
    counties = spine.filter(pl.col("level") == "county").select(["fips", "state_fips"])
    geometries = [albers.geometry(by_fips.geometry[fips], state) for fips, state in counties.iter_rows()]
    return gpd.GeoDataFrame(
        {"state_fips": counties["state_fips"].to_list()},
        geometry=geometries,
        index=pd.Index(counties["fips"].to_list(), name="fips"),
    )


def _only_polygons(geom):
    """Dissolves can leave stray lines or points behind; keep the areas."""
    if geom.geom_type in ("Polygon", "MultiPolygon"):
        return geom
    polygons = [g for g in getattr(geom, "geoms", []) if g.geom_type in ("Polygon", "MultiPolygon")]
    return shapely.unary_union(polygons) if polygons else shapely.Polygon()


def _only_lines(geom):
    if geom.geom_type in ("LineString", "MultiLineString"):
        return geom
    lines = [g for g in getattr(geom, "geoms", []) if g.geom_type in ("LineString", "MultiLineString")]
    return shapely.unary_union(lines) if lines else shapely.MultiLineString()


def dissolve_states(projected: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """State shapes made by merging their counties, indexed by state FIPS in order."""
    merged = projected.groupby("state_fips").geometry.agg(
        lambda g: _only_polygons(shapely.unary_union(list(g)))
    )
    return gpd.GeoDataFrame(geometry=merged.sort_index())


def nation_and_borders(states: gpd.GeoDataFrame):
    """The national outline, and the borders that two states share (each once)."""
    shapes = list(states.geometry)
    nation = _only_polygons(shapely.unary_union(shapes))
    tree = shapely.STRtree(shapes)
    shared = []
    for i, shape in enumerate(shapes):
        for j in tree.query(shape, predicate="intersects"):
            if j > i:  # each pair once; neighbouring states share exact vertices, so this is exact
                piece = _only_lines(shape.boundary.intersection(shapes[j].boundary))
                if not piece.is_empty:
                    shared.append(piece)
    borders = shapely.line_merge(shapely.unary_union(shared)) if shared else shapely.MultiLineString()
    return nation, borders


def merge_states(projected: gpd.GeoDataFrame):
    """(states, nation, borders): computed once per build and shared by the map and the locators."""
    states = dissolve_states(projected)
    return (states, *nation_and_borders(states))


def _layer(geometries: list) -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(geometry=list(geometries))


def build_topology(projected: gpd.GeoDataFrame, spine: pl.DataFrame, merged=None) -> dict:
    """TopoJSON with counties and states keyed by FIPS, interior state borders, and the nation outline."""
    county_ids = list(projected.index)
    states, nation, borders = merged or merge_states(projected)
    state_ids = list(states.index)

    layers = {"counties": projected.geometry, "states": states.geometry, "nation": [nation]}
    if not borders.is_empty:  # the library cannot take an empty layer; one is added back below
        layers["state_borders"] = [borders]
    topology = topojson.Topology(
        [_layer(shapes) for shapes in layers.values()],
        object_name=list(layers),
        prequantize=QUANTIZATION,
        toposimplify=SIMPLIFY_TOLERANCE or False,
        prevent_oversimplify=True,
    )
    topo = json.loads(topology.to_json())

    for name, ids in (("counties", county_ids), ("states", state_ids)):
        geometries = topo["objects"][name]["geometries"]
        if len(geometries) != len(ids):
            raise ValueError(f"topology lost or added {name}: {len(geometries)} shapes for {len(ids)} ids")
        topo["objects"][name]["geometries"] = [
            {"type": g["type"], "arcs": g.get("arcs", []), "id": fips}
            for g, fips in zip(geometries, ids, strict=True)
        ]
    topo["objects"].setdefault("state_borders", {"type": "GeometryCollection", "geometries": []})
    topo["objects"] = {name: topo["objects"][name] for name in OBJECT_ORDER}
    for name in ("state_borders", "nation"):
        topo["objects"][name]["geometries"] = [
            {"type": g["type"], "arcs": g.get("arcs", [])} for g in topo["objects"][name]["geometries"]
        ]
    return topo


def wgs84_bbox(geom) -> list[float]:
    """[west, south, east, north] in degrees; west > east when the shape crosses ±180°."""
    west, south, east, north = geom.bounds
    if east - west > 180:  # spans the antimeridian: measure with longitudes in 0-360
        shifted = shapely.transform(geom, lambda c: c + [360.0, 0.0] * (c[:, [0]] < 0))
        west, south, east, north = shifted.bounds
        east -= 360
    return [round(float(v), 4) for v in (west, south, east, north)]


def _albers_box(bounds) -> list[float]:
    minx, miny, maxx, maxy = (float(v) for v in bounds)
    return [round(minx, 1), round(miny, 1), round(maxx - minx, 1), round(maxy - miny, 1)]


def jurisdiction_bounds(
    boundaries: gpd.GeoDataFrame, projected: gpd.GeoDataFrame, spine: pl.DataFrame
) -> dict:
    """fips -> {"bbox": WGS84 box, "albers": [x, y, width, height]} for every state and county."""
    lonlat = boundaries.set_index("GEOID").geometry
    bounds: dict[str, dict] = {}
    for fips, level, state_fips in spine.select(["fips", "level", "state_fips"]).iter_rows():
        if level == "county":
            bounds[fips] = {
                "bbox": wgs84_bbox(lonlat[fips]),
                "albers": _albers_box(projected.geometry[fips].bounds),
            }
        else:
            members = projected.index[projected["state_fips"] == state_fips]
            collection = shapely.GeometryCollection(list(lonlat[members]))
            bounds[fips] = {
                "bbox": wgs84_bbox(collection),
                "albers": _albers_box(projected.geometry[members].total_bounds),
            }
    return bounds
