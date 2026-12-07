# Garuda

A women's safety app. It does three things:

1. **Busiest-route navigation.** It doesn't send you down the shortest street. It ranks walking routes by how many people are likely around *at this hour* (open shops, eateries, bus stops, fuel pumps, police stations) and by street lighting, and it highlights the longest empty stretch on each route.
2. **Real SOS.** Hold the button for 1.5 s. Your emergency contacts get an SMS with a live-tracking link. You get one-tap **Call 112**, buttons to call your contacts, and audio recording that uploads in 15-second clips.
3. **Live GPS sharing.** Contacts open a link with no app and no login, and see your location, path, battery and status update every 5 s.

## Screens

Splash → Onboarding → **Tell us about you** (name, number, blood group) → **Emergency contacts** → **Before you leave** (search or tap the map, share-live and audio toggles, hold-SOS in the corner) → **Route selection** (each route scored out of 10 with tags like "67% busy", "19 open places" and its longest quiet stretch) → **Live navigation** (map, your current stretch, a warning before a quiet part, status bar showing GPS, network, battery and recording) → **Companion** (reads out your progress every minute, plus one-tap calling of a contact) → **SOS** (Call 112, text all contacts, call each contact, live audio clips).

## "What if her phone is switched off?"

Once a phone is off, its GPS is off too. No app can track it after that. Garuda covers the moments around a shutdown instead:

| Situation | What contacts get |
|---|---|
| Phone switched off, no signal, app killed | **Watchdog alert.** If an SOS goes 45 s without a ping (a trip, 120 s), contacts get an SMS with the *last known location, time and battery*. |
| Tab closed or phone shutting down cleanly | A **last-gasp ping** (`sendBeacon`) sends the final location and a "app closed / shutting down" alert. |
| Battery running out | Alerts at **15%** and **5%** with the current location (skipped while charging). |
| Phone comes back | A "back online" SMS, and the live page resumes. |

## How the safest route is scored

`backend/app/services/safety.py` is pure Python with unit tests.

1. **Candidate routes.** OSRM (OpenStreetMap walking router) gives the fastest route and its alternatives. We add detours forced through points on either side of the straight line, so there is always a real choice.
2. **Area data.** One Overpass query fetches every shop, amenity, bus stop and station in the area, plus streets tagged `lit=yes/no`.
3. **Sampling.** We sample each route every 40 m. For each point we add up the places within 75 m that are **open at this hour**. The `opening_hours` tag is parsed where it exists; otherwise we use defaults per category (shops 10–21, eateries 8–23, police 24 h, parks count only by day).
4. **Score.**

   `score = 65% × average safety + 35% × (1 − longest quiet stretch / 600 m)`

   At night, lighting counts for 40% of each point's value; by day it counts for 15%.
5. **Display.** The map colours the chosen route green, amber or red in roughly 200 m segments, and each route lists its reasons ("Passes 19 places open at this hour", "Longest quiet stretch: 400 m").

**Ideas for the next step:** crowd-sourced density from Garuda users, live foot-traffic APIs (e.g. BestTime), and a "reported unsafe" layer.

## Run it

```bash
# Backend (Python 3.11+)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # set DATABASE_URL for MySQL, or delete that line for SQLite
uvicorn app.main:app --reload --port 8000
pytest                        # 33 tests

# Frontend
cd frontend
npm install
npm start                     # http://localhost:3000  (API at http://localhost:8000; override with REACT_APP_API_URL)
```

With `SMS_PROVIDER=console`, SMS messages are printed in the backend terminal, and the app offers a **"Text my contacts"** button that opens your phone's SMS app with the alert filled in. For real automatic SMS, set `SMS_PROVIDER=twilio` or `fast2sms` in `.env`. Fast2SMS is cheaper in India but needs DLT registration for production use.

**Testing on a real phone.** Browsers only give GPS to HTTPS pages (or localhost). Deploy the app, or expose both servers with `ngrok`. Set `PUBLIC_APP_URL` to the frontend's public URL so the tracking links work from your contacts' phones.

## Browser limits

This is a PWA (installable web app). Browsers stop GPS when the screen locks or the tab goes to the background, especially on iPhone. During an SOS or trip, Garuda keeps the screen awake with the Wake Lock API, and the server watchdog covers the gap. Continuous background tracking and silent auto-SMS without the server would need a native app, e.g. Expo/React Native.

## Layout

```
backend/   FastAPI + SQLAlchemy (MySQL or SQLite)
  app/routers/    users & contacts · tracking & SOS · routes & geocode
  app/services/   safety.py (scoring) · routing.py (OSRM/Overpass) · tracking.py (pings, battery, watchdog) · notifier.py (SMS)
  tests/
frontend/  React PWA — Leaflet map, SOS, trip sharing, /track/:token page for contacts
```
