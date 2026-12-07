import os
import secrets
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import current_user
from ..config import get_settings
from ..db import get_db
from ..models import AudioClip, TrackingSession, User, utcnow
from ..schemas import PingIn, PingOut, SessionOut, SessionStart, TrackView
from ..services.notifier import maps_link, notify_contacts, server_sms_enabled, share_url
from ..services.tracking import end_active_sessions, record_ping

router = APIRouter(prefix="/api", tags=["tracking"])


def _own_session(db: Session, user: User, session_id: int) -> TrackingSession:
    sess = db.get(TrackingSession, session_id)
    if not sess or sess.user_id != user.id:
        raise HTTPException(404, "session not found")
    return sess


def _start(db: Session, user: User, body: SessionStart) -> SessionOut:
    if not user.contacts:
        raise HTTPException(400, "add at least one emergency contact first")
    # An SOS supersedes any trip; a new trip replaces an old trip.
    end_active_sessions(db, user, None if body.mode == "sos" else "trip")
    sess = TrackingSession(
        user_id=user.id, mode=body.mode, share_token=secrets.token_urlsafe(16),
        beacon_key=secrets.token_urlsafe(16),
        destination_label=body.destination_label,
        dest_lat=body.destination.lat if body.destination else None,
        dest_lng=body.destination.lng if body.destination else None,
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    if body.start:
        record_ping(db, sess, body.start.lat, body.start.lng, battery_pct=body.battery_pct)

    link = share_url(sess)
    where = f" Current location: {maps_link(body.start.lat, body.start.lng)} ." if body.start else ""
    if body.mode == "sos":
        msg = (f"SOS from {user.name} via Garuda. She needs help NOW.{where} "
               f"Live tracking: {link} . Call her: {user.phone}."
               + (f" Blood group: {user.blood_group}." if user.blood_group else "")
               + " Police: 112")
    else:
        dest = f" to {body.destination_label}" if body.destination_label else ""
        msg = f"{user.name} started a trip{dest} and is sharing live location with you: {link}"
    sent = notify_contacts(db, sess, user.contacts, body.mode if body.mode == "sos" else "trip_started", msg)
    return SessionOut(
        id=sess.id, mode=sess.mode, status=sess.status, share_url=link, share_token=sess.share_token,
        beacon_key=sess.beacon_key, contacts_notified=sent,
        sms_fallback=[] if server_sms_enabled() else [c.phone for c in user.contacts],
        message=msg,
    )


@router.post("/sessions", response_model=SessionOut, status_code=201)
def start_session(body: SessionStart, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _start(db, user, body)


@router.post("/sos", response_model=SessionOut, status_code=201)
def sos(body: SessionStart, user: User = Depends(current_user), db: Session = Depends(get_db)):
    body.mode = "sos"
    return _start(db, user, body)


@router.post("/sessions/{session_id}/ping", status_code=204)
def ping(session_id: int, body: PingIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    sess = _own_session(db, user, session_id)
    if sess.status != "active":
        raise HTTPException(409, "session already ended")
    record_ping(db, sess, body.lat, body.lng, body.accuracy_m, body.battery_pct, body.charging, body.going_offline)


@router.post("/beacon/{share_token}", status_code=204)
async def beacon(share_token: str, k: str, request: Request, db: Session = Depends(get_db)):
    """Last-gasp ping sent with navigator.sendBeacon when the page is closing.

    sendBeacon cannot set an Authorization header, so the share token plus the session's
    beacon_key (known only to the owner's device, never to contacts) authenticates it.
    """
    try:
        data = PingIn.model_validate_json(await request.body())
    except Exception:  # noqa: BLE001
        raise HTTPException(422, "bad beacon")
    sess = db.scalar(select(TrackingSession).where(TrackingSession.share_token == share_token))
    if not sess or sess.status != "active" or not secrets.compare_digest(k, sess.beacon_key):
        return
    record_ping(db, sess, data.lat, data.lng, data.accuracy_m, data.battery_pct, data.charging, going_offline=True)


@router.post("/sessions/{session_id}/end", status_code=204)
def end_session(session_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    sess = _own_session(db, user, session_id)
    if sess.status == "ended":
        return
    sess.status = "ended"
    sess.ended_at = utcnow()
    db.commit()
    if sess.mode == "sos":
        notify_contacts(db, sess, user.contacts, "safe", f"GARUDA: {user.name} marked herself SAFE. SOS ended.")
    else:
        notify_contacts(db, sess, user.contacts, "safe", f"GARUDA: {user.name} reached safely. Trip ended.")


@router.post("/sessions/{session_id}/audio", status_code=201)
async def upload_audio(
    session_id: int, file: UploadFile = File(...), user: User = Depends(current_user), db: Session = Depends(get_db)
):
    sess = _own_session(db, user, session_id)
    os.makedirs(get_settings().upload_dir, exist_ok=True)
    ext = ".webm" if "webm" in (file.content_type or "") else ".m4a" if "mp4" in (file.content_type or "") else ".bin"
    name = f"{sess.share_token}-{uuid.uuid4().hex[:8]}{ext}"
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "clip too large")
    with open(os.path.join(get_settings().upload_dir, name), "wb") as f:
        f.write(data)
    db.add(AudioClip(session_id=sess.id, filename=name))
    db.commit()
    return {"filename": name}


@router.get("/active", response_model=SessionOut | None)
def active_session(user: User = Depends(current_user), db: Session = Depends(get_db)):
    sess = db.scalar(
        select(TrackingSession)
        .where(TrackingSession.user_id == user.id, TrackingSession.status == "active")
        .order_by(TrackingSession.started_at.desc())
    )
    if not sess:
        return None
    return SessionOut(id=sess.id, mode=sess.mode, status=sess.status, share_url=share_url(sess),
                      share_token=sess.share_token, beacon_key=sess.beacon_key, contacts_notified=0,
                      sms_fallback=[] if server_sms_enabled() else [c.phone for c in user.contacts])


# ---- public: what emergency contacts see -------------------------------------

@router.get("/track/{share_token}", response_model=TrackView)
def track(share_token: str, db: Session = Depends(get_db)):
    sess = db.scalar(select(TrackingSession).where(TrackingSession.share_token == share_token))
    if not sess:
        raise HTTPException(404, "tracking link not found or expired")
    pings = sess.pings[-300:]
    clips = db.scalars(select(AudioClip).where(AudioClip.session_id == sess.id).order_by(AudioClip.created_at)).all()
    since = int((utcnow() - sess.last_ping_at).total_seconds()) if sess.last_ping_at else None
    return TrackView(
        name=sess.user.name, phone=sess.user.phone, mode=sess.mode, status=sess.status,
        is_dark=sess.is_dark, went_offline_cleanly=sess.went_offline_cleanly,
        started_at=sess.started_at, last_ping_at=sess.last_ping_at, seconds_since_ping=since,
        destination_label=sess.destination_label,
        destination={"lat": sess.dest_lat, "lng": sess.dest_lng} if sess.dest_lat is not None else None,
        path=[PingOut(lat=p.lat, lng=p.lng, accuracy_m=p.accuracy_m, battery_pct=p.battery_pct,
                      recorded_at=p.recorded_at) for p in pings],
        audio_clips=[c.filename for c in clips],
    )


@router.get("/track/{share_token}/audio/{filename}")
def track_audio(share_token: str, filename: str, db: Session = Depends(get_db)):
    sess = db.scalar(select(TrackingSession).where(TrackingSession.share_token == share_token))
    if not sess or not filename.startswith(share_token + "-") or "/" in filename or ".." in filename:
        raise HTTPException(404, "not found")
    path = os.path.join(get_settings().upload_dir, filename)
    if not os.path.isfile(path):
        raise HTTPException(404, "not found")
    return FileResponse(path)
