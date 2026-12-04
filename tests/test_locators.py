import re

import pytest
import shapely

from pipeline.geo.locators import county_locators, fit, state_locators, svg_path

NUMBER = re.compile(r"-?\d+\.\d")


def numbers(path: str) -> list[float]:
    return [float(n) for n in NUMBER.findall(path)]


def test_svg_path():
    # fixed 1 decimal; each ring's closing point is replaced by Z
    assert svg_path(shapely.box(0, 0, 10, 5)) == "M10.0,0.0L10.0,5.0L0.0,5.0L0.0,0.0Z"
    assert svg_path(shapely.Polygon()) == ""


def test_svg_path_handles_holes_multipolygons_and_lines():
    donut = shapely.box(0, 0, 10, 10).difference(shapely.box(4, 4, 6, 6))
    assert svg_path(donut).count("M") == 2 and svg_path(donut).count("Z") == 2
    two = shapely.MultiPolygon([shapely.box(0, 0, 1, 1), shapely.box(5, 5, 6, 6)])
    assert svg_path(two).count("M") == 2
    line = shapely.LineString([(0, 0), (1.26, 2)])
    assert svg_path(line) == "M0.0,0.0L1.3,2.0"  # open lines are not closed


def test_fit_centres_and_preserves_aspect():
    s, dx, dy = fit((0, 0, 100, 100), 240, 160, 12)
    assert s == pytest.approx(1.36) and dx == pytest.approx(52.0) and dy == pytest.approx(12.0)
    s, dx, dy = fit((10, 20, 110, 70), 240, 160, 12)  # 100 wide, 50 tall
    assert s == pytest.approx(2.16)
    assert s * 10 + dx == pytest.approx(12.0) and s * 20 + dy == pytest.approx(12 + (136 - 108) / 2)


def test_county_locators(mini_all_geo):
    g = mini_all_geo
    loc = county_locators(g.projected, g.spine, g.neighbors)
    assert set(loc) == {"09", "11", "21", "51"}
    assert loc["51"]["viewBox"] == "0 0 240 160"
    assert set(loc["51"]["paths"]) == {"51013", "51059", "51600"}
    assert set(loc["51"]["outside"]) == {"11001"}
    assert set(loc["11"]["outside"]) == {"51013"} and loc["09"]["outside"] == {}
    assert all(d.startswith("M") and d.endswith("Z") for d in loc["51"]["paths"].values())
    xs = [n for d in loc["51"]["paths"].values() for n in numbers(d)]
    assert min(xs) >= 0 and max(xs) <= 240
    assert min(xs) == pytest.approx(12.0, abs=0.11) or max(xs) == pytest.approx(228.0, abs=0.11)


def test_state_locators(mini_all_geo):
    g = mini_all_geo
    loc = state_locators(g.projected, g.spine)
    assert set(loc) == {"09", "11", "21", "51"}
    assert loc["09"]["viewBox"] == "0 0 240 150"
    assert loc["09"]["backdrop"] == loc["51"]["backdrop"] and loc["09"]["focus"] != loc["51"]["focus"]
    assert loc["51"]["focus"].startswith("M") and loc["51"]["focus"].endswith("Z")
    values = numbers(loc["51"]["backdrop"])
    assert min(values) >= 0 and max(values) <= 240
