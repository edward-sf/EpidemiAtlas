"""The Albers USA composite projection, matching d3.geoAlbersUsa.

Three equal-area conic projections share one frame: the lower 48 states, and
Alaska and Hawaii as insets at the lower left. Which one applies is decided by
state FIPS, so a whole feature always lands in one piece.
"""

import math

import numpy as np
import shapely

COORD_DECIMALS = 6


def _conic_equal_area(parallels: tuple[float, float], rotate_lon: float, center: tuple[float, float]):
    p0, p1 = math.radians(parallels[0]), math.radians(parallels[1])
    n = (math.sin(p0) + math.sin(p1)) / 2
    c = 1 + math.sin(p0) * (2 * n - math.sin(p0))
    r0 = math.sqrt(c) / n

    def raw(lam, phi):
        r = np.sqrt(c - 2 * n * np.sin(phi)) / n
        return r * np.sin(lam * n), r0 - r * np.cos(lam * n)

    cx, cy = raw(math.radians(center[0]), math.radians(center[1]))

    def project(lonlat: np.ndarray, k: float, tx: float, ty: float) -> np.ndarray:
        # wrapping the rotated longitude is what carries the Aleutians across ±180° in one piece
        lam = np.radians(((lonlat[:, 0] + rotate_lon + 180) % 360) - 180)
        x, y = raw(lam, np.radians(lonlat[:, 1]))
        return np.column_stack([tx + k * (x - cx), ty - k * (y - cy)])

    return project


_LOWER48 = _conic_equal_area((29.5, 45.5), 96, (-0.6, 38.7))
_ALASKA = _conic_equal_area((55, 65), 154, (-2, 58.5))
_HAWAII = _conic_equal_area((8, 18), 157, (-3, 19.9))


class AlbersUsa:
    """Defaults give the 975 x 610 frame the site draws in (d3's own defaults are 1070 and (480, 250))."""

    def __init__(self, scale: float = 1300.0, translate: tuple[float, float] = (487.5, 305.0)):
        k, (tx, ty) = scale, translate
        # part -> (projection, scale, translate x, translate y, clip rectangle or None)
        self._parts = {
            "lower48": (_LOWER48, k, tx, ty, None),
            "alaska": (
                _ALASKA,
                0.35 * k,
                tx - 0.307 * k,
                ty + 0.201 * k,
                (tx - 0.425 * k, ty + 0.120 * k, tx - 0.214 * k, ty + 0.234 * k),
            ),
            "hawaii": (
                _HAWAII,
                k,
                tx - 0.205 * k,
                ty + 0.212 * k,
                (tx - 0.214 * k, ty + 0.166 * k, tx - 0.115 * k, ty + 0.234 * k),
            ),
        }

    def part_for(self, state_fips: str) -> str:
        return {"02": "alaska", "15": "hawaii"}.get(state_fips, "lower48")

    def _project(self, lonlat: np.ndarray, part: str) -> np.ndarray:
        project, k, tx, ty, _clip = self._parts[part]
        return project(np.asarray(lonlat, dtype=float), k, tx, ty)

    def point(self, lon: float, lat: float, part: str) -> tuple[float, float]:
        x, y = self._project(np.array([[lon, lat]]), part)[0]
        return float(x), float(y)

    def geometry(self, geom, state_fips: str):
        """Project a longitude/latitude shape; insets are clipped to their rectangle like d3 does."""
        part = self.part_for(state_fips)
        # rounded so that last-bit differences in sin/cos between platforms cannot change any output
        projected = shapely.transform(
            geom, lambda coords: np.round(self._project(coords, part), COORD_DECIMALS)
        )
        clip = self._parts[part][4]
        if clip is not None:
            projected = shapely.clip_by_rect(projected, *clip)
        # parts that met at ±180° now touch; merge them into one shape
        return shapely.make_valid(shapely.unary_union(projected))
