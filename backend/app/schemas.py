from datetime import datetime

from pydantic import BaseModel, Field, field_validator


def _clean_phone(v: str) -> str:
    v = "".join(ch for ch in v if ch.isdigit() or ch == "+")
    digits = v.lstrip("+")
    if not (8 <= len(digits) <= 15):
        raise ValueError("enter a valid phone number")
    # Bare 10-digit Indian mobile -> E.164
    if not v.startswith("+") and len(digits) == 10:
        v = "+91" + digits
    elif not v.startswith("+"):
        v = "+" + digits
    return v


class LatLng(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


# ---- users / contacts -------------------------------------------------------

BLOOD_GROUPS = ("", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str
    blood_group: str = ""
    home_address: str = Field(default="", max_length=255)

    @field_validator("blood_group")
    @classmethod
    def _blood(cls, v: str) -> str:
        v = v.replace("\u2212", "-").strip().upper()  # the UI uses a real minus sign
        if v not in BLOOD_GROUPS:
            raise ValueError("unknown blood group")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return _clean_phone(v)


class UserOut(BaseModel):
    id: int
    name: str
    phone: str
    blood_group: str = ""
    home_address: str = ""


class UserCreated(UserOut):
    token: str


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str
    relation: str = Field(default="", max_length=50)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return _clean_phone(v)


class ContactOut(BaseModel):
    id: int
    name: str
    phone: str
    relation: str


# ---- tracking -----------------------------------------------------------------

class SessionStart(BaseModel):
    mode: str = Field(default="trip", pattern="^(trip|sos)$")
    destination_label: str = ""
    destination: LatLng | None = None
    start: LatLng | None = None
    battery_pct: int | None = Field(default=None, ge=0, le=100)


class PingIn(LatLng):
    accuracy_m: float | None = None
    battery_pct: int | None = Field(default=None, ge=0, le=100)
    charging: bool | None = None
    going_offline: bool = False  # sent from pagehide/sendBeacon when the tab is being closed


class SessionOut(BaseModel):
    id: int
    mode: str
    status: str
    share_url: str
    share_token: str
    beacon_key: str
    contacts_notified: int
    sms_fallback: list[str] = []  # contact phones for a client-side sms: link if server SMS is not configured
    message: str = ""


class PingOut(BaseModel):
    lat: float
    lng: float
    accuracy_m: float | None
    battery_pct: int | None
    recorded_at: datetime


class TrackView(BaseModel):
    name: str
    phone: str
    mode: str
    status: str
    is_dark: bool
    went_offline_cleanly: bool
    started_at: datetime
    last_ping_at: datetime | None
    seconds_since_ping: int | None
    destination_label: str
    destination: LatLng | None
    path: list[PingOut]
    audio_clips: list[str]


# ---- routing ------------------------------------------------------------------

class RouteRequest(BaseModel):
    origin: LatLng
    destination: LatLng
    hour: int | None = Field(default=None, ge=0, le=23, description="Local hour to score for; default = now (IST)")


class RouteSegment(BaseModel):
    coords: list[list[float]]  # [[lat,lng], ...]
    safety: float  # 0..1


class ScoredRoute(BaseModel):
    id: int
    label: str  # "safest" | "fastest" | "alternative"
    safety_score: int  # 0..100
    distance_m: float
    duration_s: float
    busy_fraction: float
    lit_fraction: float
    longest_quiet_stretch_m: float
    police_nearby: int
    open_places_nearby: int
    geometry: list[list[float]]
    segments: list[RouteSegment]
    reasons: list[str]


class RouteResponse(BaseModel):
    hour: int
    is_night: bool
    routes: list[ScoredRoute]
