from datetime import timedelta

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Notification, TrackingSession
from app.services.tracking import check_dark_sessions

BLR = {"lat": 12.9716, "lng": 77.5946}


def kinds():
    with SessionLocal() as db:
        return [n.kind for n in db.scalars(select(Notification).order_by(Notification.id))]


def test_phone_normalised_and_contacts(client, user):
    me = client.get("/api/me", headers=user).json()
    assert me["phone"] == "+919845012345"
    contacts = client.get("/api/contacts", headers=user).json()
    assert contacts[0]["phone"] == "+919876543210"
    assert client.post("/api/contacts", json={"name": "x", "phone": "9876543210"}, headers=user).status_code == 409


def test_requires_auth(client):
    assert client.get("/api/me").status_code == 401
    assert client.post("/api/sos", json={}).status_code == 401


def test_sos_needs_contacts(client):
    token = client.post("/api/users", json={"name": "A", "phone": "9000000001"}).json()["token"]
    r = client.post("/api/sos", json={"start": BLR}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 400


def test_sos_alerts_contacts_and_shares_live_location(client, user):
    r = client.post("/api/sos", json={"start": BLR, "battery_pct": 60}, headers=user)
    assert r.status_code == 201
    body = r.json()
    assert body["mode"] == "sos" and body["contacts_notified"] == 1
    assert "/track/" in body["share_url"] and "112" in body["message"]
    assert body["sms_fallback"] == ["+919876543210"]  # console provider -> client should open sms:

    client.post(f"/api/sessions/{body['id']}/ping", json={"lat": 12.972, "lng": 77.595, "battery_pct": 59}, headers=user)
    view = client.get(f"/api/track/{body['share_token']}").json()
    assert view["mode"] == "sos" and view["status"] == "active"
    assert len(view["path"]) == 2 and view["path"][-1]["battery_pct"] == 59
    assert kinds() == ["sos"]


def test_battery_alerts_fire_once_per_level(client, user):
    s = client.post("/api/sessions", json={"mode": "trip", "start": BLR}, headers=user).json()
    for pct in (40, 15, 14, 13, 5, 4):
        client.post(f"/api/sessions/{s['id']}/ping", json={**BLR, "battery_pct": pct}, headers=user)
    assert kinds() == ["trip_started", "battery", "battery"]


def test_charging_suppresses_battery_alert(client, user):
    s = client.post("/api/sessions", json={"mode": "trip", "start": BLR}, headers=user).json()
    client.post(f"/api/sessions/{s['id']}/ping", json={**BLR, "battery_pct": 10, "charging": True}, headers=user)
    assert kinds() == ["trip_started"]


def test_phone_went_dark_then_back_online(client, user):
    s = client.post("/api/sos", json={"start": BLR, "battery_pct": 30}, headers=user).json()
    with SessionLocal() as db:
        assert check_dark_sessions(db) == 0  # just pinged
        sess = db.get(TrackingSession, s["id"])
        sess.last_ping_at -= timedelta(seconds=60)
        db.commit()
        assert check_dark_sessions(db) == 1
        assert check_dark_sessions(db) == 0  # alert only once
    view = client.get(f"/api/track/{s['share_token']}").json()
    assert view["is_dark"] is True
    with SessionLocal() as db:
        msg = db.scalars(select(Notification).where(Notification.kind == "dark")).one().message
    assert "URGENT" in msg and "maps.google.com" in msg and "battery 30%" in msg

    client.post(f"/api/sessions/{s['id']}/ping", json=BLR, headers=user)
    assert client.get(f"/api/track/{s['share_token']}").json()["is_dark"] is False
    assert kinds() == ["sos", "dark", "back_online"]


def test_trip_has_longer_dark_threshold(client, user):
    s = client.post("/api/sessions", json={"mode": "trip", "start": BLR}, headers=user).json()
    with SessionLocal() as db:
        sess = db.get(TrackingSession, s["id"])
        sess.last_ping_at -= timedelta(seconds=60)
        db.commit()
        assert check_dark_sessions(db) == 0


def test_beacon_requires_owner_key(client, user):
    s = client.post("/api/sos", json={"start": BLR}, headers=user).json()
    url = f"/api/beacon/{s['share_token']}"
    client.post(url, params={"k": "wrong"}, content=b'{"lat": 1, "lng": 1}')
    assert kinds() == ["sos"]
    client.post(url, params={"k": s["beacon_key"]}, content=b'{"lat": 12.97, "lng": 77.59, "battery_pct": 3}')
    assert "offline" in kinds()
    assert client.get(f"/api/track/{s['share_token']}").json()["went_offline_cleanly"] is True


def test_sos_supersedes_trip_and_end_notifies_safe(client, user):
    trip = client.post("/api/sessions", json={"mode": "trip", "start": BLR}, headers=user).json()
    sos = client.post("/api/sos", json={"start": BLR}, headers=user).json()
    assert client.get(f"/api/track/{trip['share_token']}").json()["status"] == "ended"
    assert client.get("/api/active", headers=user).json()["id"] == sos["id"]
    assert client.post(f"/api/sessions/{sos['id']}/end", headers=user).status_code == 204
    assert client.get("/api/active", headers=user).json() is None
    assert kinds()[-1] == "safe"
    r = client.post(f"/api/sessions/{sos['id']}/ping", json=BLR, headers=user)
    assert r.status_code == 409


def test_audio_upload_visible_to_contacts(client, user):
    s = client.post("/api/sos", json={"start": BLR}, headers=user).json()
    r = client.post(f"/api/sessions/{s['id']}/audio", files={"file": ("a.webm", b"fake-audio", "audio/webm")}, headers=user)
    assert r.status_code == 201
    view = client.get(f"/api/track/{s['share_token']}").json()
    assert len(view["audio_clips"]) == 1
    got = client.get(f"/api/track/{s['share_token']}/audio/{view['audio_clips'][0]}")
    assert got.content == b"fake-audio"
    assert client.get(f"/api/track/{s['share_token']}/audio/..%2F..%2Fetc").status_code == 404


def test_other_user_cannot_touch_session(client, user):
    s = client.post("/api/sos", json={"start": BLR}, headers=user).json()
    other = client.post("/api/users", json={"name": "B", "phone": "9000000002"}).json()["token"]
    r = client.post(f"/api/sessions/{s['id']}/ping", json=BLR, headers={"Authorization": f"Bearer {other}"})
    assert r.status_code == 404


def test_profile_extras_and_blood_group_in_sos(client):
    r = client.post("/api/users", json={"name": "Varsha", "phone": "9845011111", "blood_group": "O\u2212",
                                        "home_address": "Yelahanka"})
    assert r.status_code == 201 and r.json()["blood_group"] == "O-"
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    client.post("/api/contacts", json={"name": "Amma", "phone": "9876543210"}, headers=h)
    msg = client.post("/api/sos", json={"start": BLR}, headers=h).json()["message"]
    assert "Blood group: O-" in msg
    assert client.post("/api/users", json={"name": "x", "phone": "9845011112", "blood_group": "Z"}).status_code == 422
