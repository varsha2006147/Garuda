import pytest

from app.services import routing
from app.services.geo import haversine, path_length, resample
from app.services.safety import OSMData, classify, open_at, poi_open, score_route

MON, SAT, SUN = 0, 5, 6


def line(lat0, lng0, lat1, lng1):
    return [(lat0, lng0), (lat1, lng1)]


def test_resample_spacing():
    coords = line(12.97, 77.59, 12.97, 77.60)  # ~1.08 km east
    pts = resample(coords, 40)
    gaps = [haversine(*a, *b) for a, b in zip(pts, pts[1:])]
    assert all(g <= 40.5 for g in gaps)
    assert abs(path_length(pts) - path_length(coords)) < 1


@pytest.mark.parametrize("oh,day,minute,expected", [
    ("24/7", MON, 3 * 60, True),
    ("Mo-Su 09:00-21:00", MON, 22 * 60, False),
    ("Mo-Su 09:00-21:00", MON, 10 * 60, True),
    ("Mo-Fr 09:00-13:00,14:00-18:00", MON, 13 * 60 + 30, False),
    ("Mo-Fr 09:00-13:00,14:00-18:00", MON, 15 * 60, True),
    ("Mo-Sa 10:00-22:00; Su off", SUN, 12 * 60, False),
    ("Mo-Su 09:00-21:00; Sa 10:00-12:00", SAT, 15 * 60, False),  # later rule overrides
    ("18:00-02:00", MON, 23 * 60, True),
    ("Fr 18:00-02:00", SAT, 60, True),  # Friday night spills into Saturday
    ("Fr 18:00-02:00", SUN, 60, False),
    ("sunrise-sunset", MON, 600, None),  # unsupported -> fall back to defaults
])
def test_opening_hours(oh, day, minute, expected):
    assert open_at(oh, day, minute) is expected


def test_classify_and_defaults():
    assert classify({"amenity": "police"}) == "police"
    assert classify({"shop": "convenience"}) == "grocery"
    assert classify({"highway": "bus_stop"}) == "bus_stop"
    assert classify({"leisure": "park"}) == "park"
    assert classify({"building": "yes"}) is None
    assert poi_open({}, "shop", 23, MON) is False
    assert poi_open({}, "police", 3, MON) is True
    assert poi_open({}, "nightlife", 0, MON) is True  # 18:00-01:00 default
    assert poi_open({"opening_hours": "24/7"}, "shop", 3, MON) is True


def _busy_street(osm: OSMData, lat: float, lng0: float, lng1: float, every: float = 0.0006, **tags):
    lng = lng0
    while lng <= lng1:
        osm.add_poi(lat + 0.0002, lng, tags or {"amenity": "restaurant", "opening_hours": "Mo-Su 08:00-23:30"})
        lng += every


def test_busy_street_beats_empty_street_at_night():
    osm = OSMData()
    busy = line(12.970, 77.590, 12.970, 77.600)
    empty = line(12.980, 77.590, 12.980, 77.600)
    _busy_street(osm, 12.970, 77.590, 77.600)
    osm.add_lit_way(busy, "yes")
    b = score_route(busy, osm, hour=22, weekday=MON)
    e = score_route(empty, osm, hour=22, weekday=MON)
    assert b.safety_score > 80 and e.safety_score < 20
    assert b.longest_quiet_stretch_m == 0 and e.longest_quiet_stretch_m > 1000
    assert b.lit_fraction == 1.0 and b.busy_fraction > 0.9


def test_closed_places_dont_count():
    osm = OSMData()
    street = line(12.970, 77.590, 12.970, 77.600)
    _busy_street(osm, 12.970, 77.590, 77.600, shop="clothes", opening_hours="Mo-Sa 10:00-20:00")
    assert score_route(street, osm, hour=14, weekday=MON).busy_fraction > 0.9
    assert score_route(street, osm, hour=23, weekday=MON).busy_fraction == 0


def test_one_dead_stretch_is_penalised():
    osm = OSMData()
    street = line(12.970, 77.590, 12.970, 77.610)
    _busy_street(osm, 12.970, 77.590, 77.598)
    _busy_street(osm, 12.970, 77.604, 77.610)  # ~600 m gap in the middle
    gappy = score_route(street, osm, hour=21, weekday=MON)
    assert 450 < gappy.longest_quiet_stretch_m < 750


def test_parse_overpass():
    data = {"elements": [
        {"type": "node", "lat": 12.97, "lon": 77.59, "tags": {"amenity": "police"}},
        {"type": "way", "center": {"lat": 12.971, "lon": 77.591}, "tags": {"shop": "supermarket"}},
        {"type": "way", "tags": {"highway": "primary", "lit": "yes"},
         "geometry": [{"lat": 12.97, "lon": 77.59}, {"lat": 12.97, "lon": 77.591}]},
        {"type": "node", "lat": 12.97, "lon": 77.59, "tags": {"building": "yes"}},
    ]}
    osm = routing.parse_overpass(data)
    assert sum(len(v) for v in osm.pois.buckets.values()) == 2
    assert sum(len(v) for v in osm.lit.buckets.values()) >= 2


def test_detours_are_on_both_sides():
    pts = routing.detour_points((12.97, 77.59), (12.97, 77.61))
    lats = sorted(p[0] for p in pts)
    assert lats[0] < 12.97 < lats[-1]


def test_dedupe_drops_near_duplicates_and_huge_detours():
    a = {"coords": line(12.97, 77.59, 12.97, 77.60), "distance_m": 1000, "duration_s": 700}
    b = {"coords": line(12.97, 77.59, 12.97, 77.60), "distance_m": 1010, "duration_s": 710}
    c = {"coords": line(12.98, 77.59, 12.98, 77.60), "distance_m": 1300, "duration_s": 900}
    d = {"coords": line(12.99, 77.59, 12.99, 77.60), "distance_m": 2500, "duration_s": 1800}
    assert routing.dedupe([b, a, c, d]) == [a, c]


def test_safest_endpoint_prefers_busier_longer_route(client, monkeypatch):
    fast = {"coords": line(12.980, 77.590, 12.980, 77.600), "distance_m": 1080, "duration_s": 780}
    busy = {"coords": [(12.980, 77.590), (12.970, 77.590), (12.970, 77.600), (12.980, 77.600)],
            "distance_m": 1700, "duration_s": 1200}

    async def fake_osrm(client_, points, alternatives):
        return [fast, busy] if alternatives else []

    async def fake_overpass(client_, routes):
        osm = OSMData()
        _busy_street(osm, 12.970, 77.590, 77.600)
        _busy_street(osm, 12.975, 77.5895, 77.5895)
        return osm

    monkeypatch.setattr(routing, "_osrm", fake_osrm)
    monkeypatch.setattr(routing, "_overpass", fake_overpass)
    r = client.post("/api/routes/safest", json={
        "origin": {"lat": 12.98, "lng": 77.59}, "destination": {"lat": 12.98, "lng": 77.60}, "hour": 22})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["is_night"] is True
    safest, other = body["routes"]
    assert safest["label"] == "safest" and other["label"] == "fastest"
    assert safest["distance_m"] == 1700
    assert safest["safety_score"] > other["safety_score"]
    assert "longer than the fastest" in safest["reasons"][0]
    assert safest["segments"] and all(0 <= s["safety"] <= 1 for s in safest["segments"])


def test_too_far_is_rejected(client):
    r = client.post("/api/routes/safest", json={
        "origin": {"lat": 12.97, "lng": 77.59}, "destination": {"lat": 13.5, "lng": 77.59}})
    assert r.status_code == 422
