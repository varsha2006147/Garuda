import math
from collections import defaultdict

EARTH_R = 6_371_000.0


def haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_R * math.asin(math.sqrt(a))


def path_length(coords: list[tuple[float, float]]) -> float:
    return sum(haversine(*coords[i], *coords[i + 1]) for i in range(len(coords) - 1))


def resample(coords: list[tuple[float, float]], step_m: float) -> list[tuple[float, float]]:
    """Points every `step_m` metres along a polyline (always includes both ends)."""
    if len(coords) < 2:
        return list(coords)
    out = [coords[0]]
    carry = 0.0
    for (a_lat, a_lng), (b_lat, b_lng) in zip(coords, coords[1:]):
        seg = haversine(a_lat, a_lng, b_lat, b_lng)
        if seg == 0:
            continue
        pos = step_m - carry
        while pos <= seg:
            t = pos / seg
            out.append((a_lat + (b_lat - a_lat) * t, a_lng + (b_lng - a_lng) * t))
            pos += step_m
        carry = seg - (pos - step_m)
    if out[-1] != coords[-1]:
        out.append(coords[-1])
    return out


def offset_point(lat: float, lng: float, north_m: float, east_m: float) -> tuple[float, float]:
    dlat = north_m / 111_320.0
    dlng = east_m / (111_320.0 * math.cos(math.radians(lat)) or 1e-9)
    return lat + dlat, lng + dlng


class PointIndex:
    """Grid bucket index for 'what is within R metres of this point' queries."""

    def __init__(self, cell_deg: float = 0.002):
        self.cell = cell_deg
        self.buckets: dict[tuple[int, int], list] = defaultdict(list)

    def _key(self, lat: float, lng: float) -> tuple[int, int]:
        return int(math.floor(lat / self.cell)), int(math.floor(lng / self.cell))

    def add(self, lat: float, lng: float, item) -> None:
        self.buckets[self._key(lat, lng)].append((lat, lng, item))

    def near(self, lat: float, lng: float, radius_m: float):
        ki, kj = self._key(lat, lng)
        span = int(math.ceil(radius_m / (self.cell * 111_000))) + 1
        for i in range(ki - span, ki + span + 1):
            for j in range(kj - span, kj + span + 1):
                for p_lat, p_lng, item in self.buckets.get((i, j), ()):
                    d = haversine(lat, lng, p_lat, p_lng)
                    if d <= radius_m:
                        yield d, item
