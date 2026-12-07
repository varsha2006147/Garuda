"""Sends SMS alerts to emergency contacts and records every attempt.

Providers:
  console  - prints to the server log (development)
  twilio   - Twilio REST API
  fast2sms - Fast2SMS "quick" route (India; production use needs DLT registration)
"""

import logging

import httpx
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import Contact, Notification, TrackingSession

log = logging.getLogger("garuda.notifier")


def maps_link(lat: float, lng: float) -> str:
    return f"https://maps.google.com/?q={lat:.6f},{lng:.6f}"


def share_url(session: TrackingSession) -> str:
    return f"{get_settings().public_app_url.rstrip('/')}/track/{session.share_token}"


def server_sms_enabled() -> bool:
    return get_settings().sms_provider.lower() != "console"


def _send_sms(to: str, body: str) -> None:
    s = get_settings()
    provider = s.sms_provider.lower()
    if provider == "console":
        log.warning("SMS (console) to %s: %s", to, body)
        return
    if provider == "twilio":
        r = httpx.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{s.twilio_account_sid}/Messages.json",
            data={"To": to, "From": s.twilio_from_number, "Body": body},
            auth=(s.twilio_account_sid, s.twilio_auth_token),
            timeout=10,
        )
        r.raise_for_status()
        return
    if provider == "fast2sms":
        number = to[-10:]  # Fast2SMS wants bare 10-digit Indian numbers
        r = httpx.post(
            "https://www.fast2sms.com/dev/bulkV2",
            headers={"authorization": s.fast2sms_api_key},
            data={"route": "q", "message": body, "numbers": number},
            timeout=10,
        )
        r.raise_for_status()
        return
    raise RuntimeError(f"unknown sms_provider {provider!r}")


def notify_contacts(
    db: Session, session: TrackingSession, contacts: list[Contact], kind: str, body: str
) -> int:
    """Send `body` to every contact. Never raises: one failed SMS must not block the others."""
    sent = 0
    for c in contacts:
        n = Notification(session_id=session.id, contact_phone=c.phone, kind=kind, message=body)
        try:
            _send_sms(c.phone, body)
            n.delivered = True
            sent += 1
        except Exception as e:  # noqa: BLE001
            n.error = str(e)[:250]
            log.exception("SMS to %s failed", c.phone)
        db.add(n)
    db.commit()
    return sent
