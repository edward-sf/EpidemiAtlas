import pytest
import shapely

from pipeline.geo.albers_usa import AlbersUsa
from pipeline.geo.topo import wgs84_bbox

# Expected values are from d3-geo's own test suite (test/projection/albersUsa-test.js), which
# uses d3's defaults: scale 1070, translate (480, 250). If one fails, check that file before
# changing the algorithm.
D3_POINTS = [
    (-122.4194, 37.7749, "lower48", 107.4, 214.1),  # San Francisco
    (-74.0059, 40.7128, "lower48", 794.6, 176.5),  # New York
    (-95.9928, 36.1540, "lower48", 488.8, 298.0),  # Tulsa
    (-149.9003, 61.2181, "alaska", 171.2, 446.9),  # Anchorage
    (-157.8583, 21.3069, "hawaii", 298.5, 451.0),  # Honolulu
]


@pytest.mark.parametrize("lon,lat,part,x,y", D3_POINTS)
def test_matches_d3(lon, lat, part, x, y):
    px, py = AlbersUsa(scale=1070.0, translate=(480.0, 250.0)).point(lon, lat, part)
    assert abs(px - x) <= 0.1 and abs(py - y) <= 0.1


def test_default_frame_is_975_by_610():
    albers = AlbersUsa()
    for lon, lat, part in [(-124.7, 48.4, "lower48"), (-66.9, 44.8, "lower48"), (-80.9, 25.1, "lower48")]:
        x, y = albers.point(lon, lat, part)
        assert 0 <= x <= 975 and 0 <= y <= 610


def test_part_for():
    a = AlbersUsa()
    assert (a.part_for("02"), a.part_for("15"), a.part_for("51")) == ("alaska", "hawaii", "lower48")


def test_geometry_projects_every_vertex():
    a = AlbersUsa()
    box = shapely.box(-77.5, 38.6, -77.17, 39.0)
    projected = a.geometry(box, "51")
    assert projected.geom_type == "Polygon" and projected.is_valid
    x, y = a.point(-77.5, 38.6, "lower48")
    assert any(abs(px - x) < 1e-6 and abs(py - y) < 1e-6 for px, py in projected.exterior.coords)


def test_antimeridian_feature_stays_whole():
    a = AlbersUsa()
    (x1, y1), (x2, y2) = a.point(179.999, 51.5, "alaska"), a.point(-179.999, 51.5, "alaska")
    assert abs(x1 - x2) < 0.01 and abs(y1 - y2) < 0.01  # the two sides of ±180° land next to each other
    west = shapely.box(179.0, 51.0, 180.0, 52.0)
    east = shapely.box(-180.0, 51.0, -179.0, 52.0)
    g = a.geometry(shapely.MultiPolygon([west, east]), "02")
    assert not g.is_empty and g.geom_type == "Polygon"  # the two halves became one shape, and it survived
    assert wgs84_bbox(shapely.MultiPolygon([west, east])) == [179.0, 51.0, -179.0, 52.0]


def test_insets_are_clipped_like_d3():
    a = AlbersUsa()
    kure = shapely.box(-178.5, 28.2, -178.2, 28.5)  # far north-western Hawaiian atoll: outside d3's inset
    honolulu = shapely.box(-158.3, 21.2, -157.6, 21.7)
    assert a.geometry(kure, "15").is_empty
    assert not a.geometry(honolulu, "15").is_empty
    attu = shapely.box(172.5, 52.7, 173.5, 53.0)  # westernmost Aleutian island: still inside the Alaska inset
    assert not a.geometry(attu, "02").is_empty


def test_projected_coordinates_are_rounded_for_reproducibility():
    # sin/cos can differ in the last bit between platforms; six decimals is far finer than the
    # map needs and makes every later step see identical inputs everywhere
    projected = AlbersUsa().geometry(shapely.box(-77.5, 38.6, -77.17, 39.0), "51")
    assert all(round(v, 6) == v for xy in projected.exterior.coords for v in xy)
