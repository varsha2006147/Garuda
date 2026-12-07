from fastapi import APIRouter, HTTPException, Query

from ..schemas import RouteRequest, RouteResponse
from ..services.routing import RoutingError, geocode, safest_routes

router = APIRouter(prefix="/api", tags=["routes"])


@router.post("/routes/safest", response_model=RouteResponse)
async def safest(body: RouteRequest):
    try:
        return await safest_routes((body.origin.lat, body.origin.lng),
                                   (body.destination.lat, body.destination.lng), body.hour)
    except RoutingError as e:
        raise HTTPException(422, str(e))


@router.get("/geocode")
async def search_place(q: str = Query(min_length=2), lat: float | None = None, lng: float | None = None):
    return await geocode(q, (lat, lng) if lat is not None and lng is not None else None)
