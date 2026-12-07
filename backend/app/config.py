from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All runtime configuration. Override any value in backend/.env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # MySQL in real use, e.g. mysql+pymysql://garuda:password@localhost:3306/garuda
    # SQLite is the zero-setup default for local dev and tests.
    database_url: str = "sqlite:///./garuda.db"

    # Public URL of the frontend. Used to build the live-tracking links sent to contacts.
    public_app_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000"

    # Routing + map data (all free OpenStreetMap services; swap for self-hosted in production)
    osrm_url: str = "https://routing.openstreetmap.de/routed-foot"
    overpass_url: str = "https://overpass-api.de/api/interpreter"
    nominatim_url: str = "https://nominatim.openstreetmap.org"
    http_user_agent: str = "Garuda-SafetyApp/0.1 (student project)"
    max_route_km: float = 15.0

    # SMS delivery: "console" (prints, for dev), "twilio", or "fast2sms" (India)
    sms_provider: str = "console"
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    fast2sms_api_key: str = ""

    # "Phone went dark" watchdog: alert contacts if no location ping for this long
    dark_after_seconds_sos: int = 45
    dark_after_seconds_trip: int = 120
    watchdog_interval_seconds: int = 15
    enable_watchdog: bool = True

    upload_dir: str = "./uploads"


@lru_cache
def get_settings() -> Settings:
    return Settings()
