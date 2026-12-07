"""Live tracking logic: pings, battery alerts, and the "phone went dark" watchdog.

A browser (or a phone that is switched off) cannot report its own shutdown reliably,
so the server watches for *silence*: if an active session stops sending pings, the
contacts get the last known location, the time it was recorded, and the battery level.
"""

import asyncio
import logging
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import SessionLocal
from ..models import LocationPing, TrackingSession, User, utcnow
from .notifier import maps_link, notify_contacts, share_url

log = logging.getLogger("garuda.tracking")

BATTERY_ALERT_LEVELS = (15, 5)


def last_ping(session: TrackingSession) -> LocationPing | None:
    return session.pings[-1] if session.pings else None


def _fmt_time(dt) -> str:
    # Contacts are in India: show IST.
    return (dt + timedelta(hours=5, minutes=30)).strftime("%I:%M %p").lstrip("0") + " IST"


def record_ping(
    db: Session,
    session: TrackingSession,
    lat: float,
    lng: float,
    accuracy_m: float | None = None,
    battery_pct: int | None = None,
    charging: bool | None = None,
    going_offline: bool = False,
) -> LocationPing:
    now = utcnow()
    ping = LocationPing(
        session_id=session.id, lat=lat, lng=lng, accuracy_m=accuracy_m,
        battery_pct=battery_pct, charging=charging, recorded_at=now,
    )
    db.add(ping)
    session.last_ping_at = now
    contacts = session.user.contacts
    name = session.user.name
    link = share_url(session)

    if session.is_dark:
        session.is_dark = False
        db.commit()
        notify_contacts(db, session, contacts, "back_online",
                        f"GARUDA: {name}'s phone is back online. Live location: {link}")

    if battery_pct is not None and not charging:
        for level in BATTERY_ALERT_LEVELS:
            if battery_pct <= level < session.battery_alert_level:
                session.battery_alert_level = level
                db.commit()
                notify_contacts(
                    db, session, contacts, "battery",
                    f"GARUDA: {name}'s phone battery is at {battery_pct}% during a "
                    f"{'SOS' if session.mode == 'sos' else 'tracked trip'}. "
                    f"Last location {maps_link(lat, lng)} . Live: {link}",
                )
                break

    if going_offline:
        session.went_offline_cleanly = True
        db.commit()
        notify_contacts(
            db, session, contacts, "offline",
            f"GARUDA: {name}'s Garuda app was closed or the phone is shutting down at {_fmt_time(now)}. "
            f"Last location {maps_link(lat, lng)}"
            + (f" (battery {battery_pct}%)" if battery_pct is not None else "")
            + f". Live page: {link}",
        )
    else:
        session.went_offline_cleanly = False

    db.commit()
    return ping


def check_dark_sessions(db: Session) -> int:
    """Find active sessions that stopped pinging and alert contacts once. Returns number alerted."""
    s = get_settings()
    now = utcnow()
    alerted = 0
    sessions = db.scalars(
        select(TrackingSession).where(TrackingSession.status == "active", TrackingSession.is_dark.is_(False))
    ).all()
    for sess in sessions:
        limit = s.dark_after_seconds_sos if sess.mode == "sos" else s.dark_after_seconds_trip
        reference = sess.last_ping_at or sess.started_at
        if (now - reference).total_seconds() < limit:
            continue
        sess.is_dark = True
        db.commit()
        p = last_ping(sess)
        where = f"Last known location {maps_link(p.lat, p.lng)} at {_fmt_time(p.recorded_at)}" if p else "No location was received"
        battery = f", battery {p.battery_pct}%" if p and p.battery_pct is not None else ""
        prefix = "URGENT - SOS ACTIVE. " if sess.mode == "sos" else ""
        notify_contacts(
            db, sess, sess.user.contacts, "dark",
            f"GARUDA: {prefix}{sess.user.name}'s phone stopped sending location "
            f"(switched off, no signal, or app closed). {where}{battery}. "
            f"Try calling her. Live page: {share_url(sess)}",
        )
        alerted += 1
    return alerted


async def watchdog_loop() -> None:
    interval = get_settings().watchdog_interval_seconds
    while True:
        try:
            with SessionLocal() as db:
                n = check_dark_sessions(db)
                if n:
                    log.warning("watchdog: %d session(s) went dark", n)
        except Exception:  # noqa: BLE001
            log.exception("watchdog iteration failed")
        await asyncio.sleep(interval)


def end_active_sessions(db: Session, user: User, mode: str | None = None) -> None:
    q = select(TrackingSession).where(TrackingSession.user_id == user.id, TrackingSession.status == "active")
    if mode:
        q = q.where(TrackingSession.mode == mode)
    for sess in db.scalars(q):
        sess.status = "ended"
        sess.ended_at = utcnow()
    db.commit()
