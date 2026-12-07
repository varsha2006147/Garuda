"""Crowd-and-light safety scoring for walking routes.

Idea: a street is safer at a given hour when there are many places *open at that hour*
near it (shops, eateries, bus stops, fuel pumps, police), and when it is lit. The worst
quiet stretch matters more than the average, so it is penalised separately.

Everything here is pure (no network), so it is unit-testable and explainable.
"""

import re
from dataclasses import dataclass, field

from .geo import PointIndex, path_length, resample

SAMPLE_STEP_M = 40
POI_RADIUS_M = 75
LIT_RADIUS_M = 25
SEGMENT_SAMPLES = 5  # ~200 m display segments
QUIET_PENALTY_FULL_M = 600  # a 600 m quiet stretch removes the whole "no dead zones" component


def is_night(hour: int) -> bool:
    return hour >= 20 or hour < 6


# ---- what counts as "people around" -------------------------------------------

# (weight, default open window [start, end) in local hours; end may exceed 24 to mean past midnight)
ALWAYS = (0, 24)
CATEGORY_RULES: dict[str, tuple[float, tuple[int, int]]] = {
    "police": (3.0, ALWAYS),
    "hospital": (2.0, ALWAYS),
    "hotel": (1.5, ALWAYS),
    "fuel": (2.0, (6, 23)),
    "metro_station": (2.0, (5, 23)),
    "bus_stop": (1.2, (6, 22)),
    "eatery": (1.5, (8, 23)),
    "nightlife": (0.6, (18, 25)),
    "grocery": (1.2, (7, 22)),
    "pharmacy": (1.5, (8, 22)),
    "shop": (1.0, (10, 21)),
    "atm": (0.5, ALWAYS),
    "daytime": (0.6, (8, 18)),  # schools, offices, banks
    "worship": (0.6, (6, 21)),
    "park": (0.5, (6, 19)),  # empty parks at night are not safe -> zero outside these hours
    "other": (0.4, (9, 20)),
}

AMENITY_MAP = {
    "police": "police", "hospital": "hospital", "clinic": "pharmacy", "pharmacy": "pharmacy",
    "fuel": "fuel", "restaurant": "eatery", "fast_food": "eatery", "cafe": "eatery",
    "food_court": "eatery", "ice_cream": "eatery", "bar": "nightlife", "pub": "nightlife",
    "nightclub": "nightlife", "atm": "atm", "bank": "daytime", "school": "daytime",
    "college": "daytime", "university": "daytime", "post_office": "daytime",
    "place_of_worship": "worship", "bus_station": "metro_station", "cinema": "nightlife",
}


def classify(tags: dict) -> str | None:
    if tags.get("amenity") in AMENITY_MAP:
        return AMENITY_MAP[tags["amenity"]]
    if tags.get("railway") in ("station", "subway_entrance") or tags.get("station") == "subway":
        return "metro_station"
    if tags.get("highway") == "bus_stop" or tags.get("public_transport") in ("platform", "stop_position", "station"):
        return "bus_stop"
    if "shop" in tags:
        return "grocery" if tags["shop"] in ("supermarket", "convenience", "bakery", "general") else "shop"
    if tags.get("tourism") in ("hotel", "hostel", "guest_house"):
        return "hotel"
    if tags.get("leisure") in ("park", "garden", "playground"):
        return "park"
    if "amenity" in tags or "tourism" in tags or "leisure" in tags or "office" in tags:
        return "other"
    return None


# ---- opening_hours (common subset of the OSM syntax) --------------------------

DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
_RULE = re.compile(r"^(?:(?P<days>[A-Za-z,\- ]+?)\s+)?(?P<times>off|closed|[\d:,\-+ ]+)$")


def _expand_days(spec: str) -> set[int]:
    out: set[int] = set()
    for part in spec.replace(" ", "").split(","):
        if "-" in part:
            a, b = part.split("-", 1)
            if a not in DAYS or b not in DAYS:
                raise ValueError(part)
            i, j = DAYS.index(a), DAYS.index(b)
            out.update(range(i, j + 1) if i <= j else list(range(i, 7)) + list(range(0, j + 1)))
        elif part in DAYS:
            out.add(DAYS.index(part))
        else:
            raise ValueError(part)
    return out


def _to_min(t: str) -> int:
    h, m = t.strip().split(":")
    return int(h) * 60 + int(m)


def open_at(opening_hours: str, weekday: int, minute_of_day: int) -> bool | None:
    """True/False if the OSM opening_hours string can be understood, else None."""
    oh = opening_hours.strip()
    if oh == "24/7":
        return True
    result: bool | None = None
    try:
        for rule in [r.strip() for r in oh.split(";") if r.strip()]:
            m = _RULE.match(rule)
            if not m:
                return None
            days = _expand_days(m["days"]) if m["days"] else set(range(7))
            prev_day = (weekday - 1) % 7
            times = m["times"].strip()
            if times in ("off", "closed"):
                if weekday in days:
                    result = False
                continue
            ranges = []
            for rng in times.split(","):
                a, b = rng.strip().rstrip("+").split("-")
                ranges.append((_to_min(a), _to_min(b)))
            if weekday in days:  # a later rule for the same day overrides earlier ones (OSM semantics)
                result = any(
                    (s <= minute_of_day < e) if e > s else minute_of_day >= s for s, e in ranges
                )
            if prev_day in days and any(e <= s and minute_of_day < e for s, e in ranges):
                result = True  # yesterday's late-night hours spill past midnight
        return bool(result)  # parsed fine but no rule covers this day -> closed
    except (ValueError, KeyError):
        return None


def poi_open(tags: dict, category: str, hour: int, weekday: int) -> bool:
    if "opening_hours" in tags:
        known = open_at(tags["opening_hours"], weekday, hour * 60 + 30)
        if known is not None:
            return known
    start, end = CATEGORY_RULES[category][1]
    return start <= hour < end or (end > 24 and hour < end - 24)


# ---- scoring -----------------------------------------------------------------

@dataclass
class OSMData:
    pois: PointIndex = field(default_factory=PointIndex)
    lit: PointIndex = field(default_factory=lambda: PointIndex(cell_deg=0.001))

    def add_poi(self, lat: float, lng: float, tags: dict) -> None:
        cat = classify(tags)
        if cat:
            self.pois.add(lat, lng, (cat, tags))

    def add_lit_way(self, geometry: list[tuple[float, float]], lit_value: str) -> None:
        value = 1.0 if lit_value in ("yes", "24/7", "automatic", "limited") else 0.0 if lit_value == "no" else None
        if value is None:
            return
        for lat, lng in resample(geometry, 15):
            self.lit.add(lat, lng, value)


@dataclass
class RouteMetrics:
    safety_score: int
    busy_fraction: float
    lit_fraction: float
    lit_known_fraction: float
    longest_quiet_stretch_m: float
    police_nearby: int
    open_places_nearby: int
    sample_safety: list[float]
    samples: list[tuple[float, float]]


UNKNOWN_LIGHT = 0.4


def score_route(coords: list[tuple[float, float]], osm: OSMData, hour: int, weekday: int) -> RouteMetrics:
    night = is_night(hour)
    samples = resample(coords, SAMPLE_STEP_M)
    seen_open: set[int] = set()
    police: set[int] = set()
    safety, quiet_run, longest_quiet = [], 0.0, 0.0
    busy = lit_yes = lit_known = 0

    for lat, lng in samples:
        activity = 0.0
        for _, (cat, tags) in osm.pois.near(lat, lng, POI_RADIUS_M):
            if poi_open(tags, cat, hour, weekday):
                activity += CATEGORY_RULES[cat][0]
                seen_open.add(id(tags))
                if cat == "police":
                    police.add(id(tags))
        act = min(1.0, activity / 4.0)

        light = None
        for d, v in sorted(osm.lit.near(lat, lng, LIT_RADIUS_M), key=lambda x: x[0])[:1]:
            light = v
        if light is not None:
            lit_known += 1
            lit_yes += light >= 1
        light_val = UNKNOWN_LIGHT if light is None else light

        s = (0.6 * act + 0.4 * light_val) if night else (0.85 * act + 0.15 * light_val)
        safety.append(s)
        if act >= 0.25:
            busy += 1
        quiet = act < 0.15 and (light_val < 1.0 if night else True)
        quiet_run = quiet_run + SAMPLE_STEP_M if quiet else 0.0
        longest_quiet = max(longest_quiet, quiet_run)

    n = max(1, len(samples))
    mean = sum(safety) / n
    dead_zone = max(0.0, 1 - longest_quiet / QUIET_PENALTY_FULL_M)
    score = round(100 * (0.65 * mean + 0.35 * dead_zone))
    return RouteMetrics(
        safety_score=max(0, min(100, score)),
        busy_fraction=round(busy / n, 3),
        lit_fraction=round(lit_yes / lit_known, 3) if lit_known else 0.0,
        lit_known_fraction=round(lit_known / n, 3),
        longest_quiet_stretch_m=round(min(longest_quiet, path_length(coords)), 1),
        police_nearby=len(police),
        open_places_nearby=len(seen_open),
        sample_safety=safety,
        samples=samples,
    )


def segments(metrics: RouteMetrics) -> list[dict]:
    out = []
    pts, vals = metrics.samples, metrics.sample_safety
    for i in range(0, max(1, len(pts) - 1), SEGMENT_SAMPLES):
        chunk = pts[i : i + SEGMENT_SAMPLES + 1]
        v = vals[i : i + SEGMENT_SAMPLES + 1]
        if len(chunk) >= 2:
            out.append({"coords": [[a, b] for a, b in chunk], "safety": round(sum(v) / len(v), 3)})
    return out


def reasons(m: RouteMetrics, night: bool) -> list[str]:
    r = [
        f"{round(m.busy_fraction * 100)}% of the way has people/open places around",
        f"Passes {m.open_places_nearby} places open at this hour",
    ]
    if m.longest_quiet_stretch_m >= 80:
        r.append(f"Longest quiet stretch: {int(m.longest_quiet_stretch_m)} m")
    else:
        r.append("No long empty stretches")
    if m.police_nearby:
        r.append(f"{m.police_nearby} police station(s) along the way")
    if night and m.lit_known_fraction >= 0.2:
        r.append(f"{round(m.lit_fraction * 100)}% of mapped street lighting is lit")
    return r
