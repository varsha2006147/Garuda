"""Builds candidate walking routes and ranks them by crowd/light safety, not speed.

1. OSRM (OpenStreetMap routing) gives the fastest route + its alternatives.
2. We add detour candidates by forcing the route through points offset to each side
   of the straight line, so there are real choices even when OSRM returns only one.
3. One Overpass query fetches every POI and lit street in the area.
4. safety.score_route ranks them.
"""

import asyncio
import math
from datetime import datetime, timedelta, timezone

import httpx

from ..config import get_settings
from .geo import haversine, offset_point, path_length
from .safety import OSMData, is_night, reasons, score_route, segments

IST = timezone(timedelta(hours=5, minutes=30))


class RoutingError(Exception):
    pass


async def _osrm(client: httpx.AsyncClient, points: list[tuple[float, float]], alternatives: bool) -> list[dict]:
    s = get_settings()
    coord_str = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in points)
    url = f"{s.osrm_url.rstrip('/')}/route/v1/driving/{coord_str}"
    params = {"overview": "full", "geometries": "geojson", "alternatives": "3" if alternatives else "false"}
    r = await client.get(url, params=params)
    if r.status_code != 200:
        return []
    data = r.json()
    if data.get("code") != "Ok":
        return []
    return [
        {
            "coords": [(lat, lng) for lng, lat in route["geometry"]["coordinates"]],
            "distance_m": route["distance"],
            "duration_s": route["duration"],
        }
        for route in data["routes"]
    ]


def detour_points(origin: tuple[float, float], dest: tuple[float, float]) -> list[tuple[float, float]]:
    d = haversine(*origin, *dest)
    mid = ((origin[0] + dest[0]) / 2, (origin[1] + dest[1]) / 2)
    # unit vector perpendicular to origin->dest in (north, east) metres
    north = (dest[0] - origin[0]) * 111_320
    east = (dest[1] - origin[1]) * 111_320 * math.cos(math.radians(mid[0]))
    norm = math.hypot(north, east) or 1
    pn, pe = -east / norm, north / norm
    return [offset_point(*mid, pn * d * f, pe * d * f) for f in (0.15, -0.15, 0.3, -0.3)]


def _similar(a: dict, b: dict) -> bool:
    if abs(a["distance_m"] - b["distance_m"]) > 0.03 * max(a["distance_m"], b["distance_m"]):
        return False
    ma, mb = a["coords"][len(a["coords"]) // 2], b["coords"][len(b["coords"]) // 2]
    return haversine(*ma, *mb) < 60


def dedupe(routes: list[dict], max_detour_ratio: float = 1.7) -> list[dict]:
    if not routes:
        return []
    shortest = min(r["distance_m"] for r in routes)
    out: list[dict] = []
    for r in sorted(routes, key=lambda r: r["distance_m"]):
        if r["distance_m"] > shortest * max_detour_ratio:
            continue
        if any(_similar(r, o) for o in out):
            continue
        out.append(r)
    return out[:5]


def overpass_query(south: float, west: float, north: float, east: float) -> str:
    return f"""[out:json][timeout:25][bbox:{south},{west},{north},{east}];
(
  node["shop"]; way["shop"];
  node["amenity"]; way["amenity"];
  node["highway"="bus_stop"]; node["public_transport"];
  node["railway"~"station|subway_entrance"];
  node["tourism"~"hotel|hostel|guest_house"]; way["tourism"~"hotel|hostel|guest_house"];
  way["leisure"~"park|garden|playground"];
);
out tags center;
way["highway"]["lit"];
out tags geom;"""


def parse_overpass(data: dict) -> OSMData:
    osm = OSMData()
    for el in data.get("elements", []):
        tags = el.get("tags", {})
        if el["type"] == "way" and "geometry" in el and "lit" in tags and "highway" in tags:
            osm.add_lit_way([(p["lat"], p["lon"]) for p in el["geometry"]], tags["lit"])
            continue
        if "lat" in el:
            osm.add_poi(el["lat"], el["lon"], tags)
        elif "center" in el:
            osm.add_poi(el["center"]["lat"], el["center"]["lon"], tags)
    return osm


async def _overpass(client: httpx.AsyncClient, routes: list[dict]) -> OSMData:
    lats = [p[0] for r in routes for p in r["coords"]]
    lngs = [p[1] for r in routes for p in r["coords"]]
    pad = 0.0012
    q = overpass_query(min(lats) - pad, min(lngs) - pad, max(lats) + pad, max(lngs) + pad)
    r = await client.post(get_settings().overpass_url, data={"data": q}, timeout=40)
    if r.status_code != 200:
        raise RoutingError(f"map data service unavailable ({r.status_code}); try again in a minute")
    return parse_overpass(r.json())


def rank(candidates: list[dict], osm: OSMData, hour: int, weekday: int) -> list[dict]:
    night = is_night(hour)
    scored = []
    for r in candidates:
        m = score_route(r["coords"], osm, hour, weekday)
        scored.append({**r, "metrics": m})
    fastest = min(scored, key=lambda r: r["duration_s"])
    scored.sort(key=lambda r: (-r["metrics"].safety_score, r["duration_s"]))
    out = []
    for i, r in enumerate(scored):
        m = r["metrics"]
        label = "safest" if i == 0 else "fastest" if r is fastest else "alternative"
        rs = reasons(m, night)
        if i == 0 and r is not fastest:
            extra = r["duration_s"] - fastest["duration_s"]
            rs.insert(0, f"About {max(1, round(extra / 60))} min longer than the fastest route, "
                         f"but busier (score {m.safety_score} vs {fastest['metrics'].safety_score})")
        out.append({
            "id": i,
            "label": label,
            "safety_score": m.safety_score,
            "distance_m": round(r["distance_m"], 1),
            "duration_s": round(r["duration_s"], 1),
            "busy_fraction": m.busy_fraction,
            "lit_fraction": m.lit_fraction,
            "longest_quiet_stretch_m": m.longest_quiet_stretch_m,
            "police_nearby": m.police_nearby,
            "open_places_nearby": m.open_places_nearby,
            "geometry": [[a, b] for a, b in r["coords"]],
            "segments": segments(m),
            "reasons": rs,
        })
    return out


async def safest_routes(origin: tuple[float, float], dest: tuple[float, float], hour: int | None) -> dict:
    s = get_settings()
    if haversine(*origin, *dest) > s.max_route_km * 1000:
        raise RoutingError(f"Destination is over {s.max_route_km:g} km away; safest-route is for walking distances")
    now = datetime.now(IST)
    hour = now.hour if hour is None else hour
    headers = {"User-Agent": s.http_user_agent}
    async with httpx.AsyncClient(timeout=20, headers=headers) as client:
        main = _osrm(client, [origin, dest], alternatives=True)
        detours = [_osrm(client, [origin, via, dest], alternatives=False) for via in detour_points(origin, dest)]
        results = await asyncio.gather(main, *detours, return_exceptions=True)
        candidates = [r for res in results if isinstance(res, list) for r in res]
        candidates = [c for c in candidates if path_length(c["coords"]) > 0]
        candidates = dedupe(candidates)
        if not candidates:
            raise RoutingError("Couldn't find a walking route between these points")
        osm = await _overpass(client, candidates)
    return {"hour": hour, "is_night": is_night(hour), "routes": rank(candidates, osm, hour, now.weekday())}


async def geocode(q: str, near: tuple[float, float] | None) -> list[dict]:
    s = get_settings()
    params = {"q": q, "format": "jsonv2", "limit": "6", "countrycodes": "in"}
    if near:
        lat, lng = near
        params["viewbox"] = f"{lng - 0.3},{lat + 0.3},{lng + 0.3},{lat - 0.3}"
    async with httpx.AsyncClient(timeout=10, headers={"User-Agent": s.http_user_agent}) as client:
        r = await client.get(f"{s.nominatim_url.rstrip('/')}/search", params=params)
    if r.status_code != 200:
        return []
    return [{"label": x["display_name"], "lat": float(x["lat"]), "lng": float(x["lon"])} for x in r.json()]
