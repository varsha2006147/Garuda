<div align="center">

# Garuda

**Walk the lit way home.**

A night-walk companion for Bengaluru. It routes you through the busiest, best-lit streets instead of the shortest ones, and keeps the people you trust one press away.

[![CI](https://github.com/varsha2006147/Garuda/actions/workflows/ci.yml/badge.svg)](https://github.com/varsha2006147/Garuda/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

![Garuda screens: welcome, route choice, live navigation, SOS, and the page a contact sees](docs/screenshots/hero.png)

</div>

## Why

Map apps optimise for the fastest route. At 10 pm, the fastest route can be a dark lane with nothing open. Garuda asks a different question: **which way home has the most people around right now?** And if something goes wrong, it makes sure someone knows where you are, even if your phone doesn't survive the night.

## What it does

### Busiest-route navigation
- Builds several walking routes: the fastest one, its alternatives, and detours on either side.
- Scores every 40 m of each route by the shops, eateries, bus stops, fuel pumps and police stations **open at that hour**, using real OpenStreetMap `opening_hours` where they exist.
- At night, street lighting counts for more. The **longest empty stretch** is penalised on its own, because one dark 400 m lane matters more than a good average.
- Shows every route as a railway-style line diagram, with busy stretches glowing and quiet ones dark.

### Real SOS
- Hold the button for 1.5 seconds so it can't fire from a pocket.
- Your contacts get an SMS with your live-tracking link, your number and your blood group.
- One tap calls **112**, or any of your contacts.
- Audio is recorded in 15-second clips, and each clip uploads as soon as it ends. If the phone is taken, the evidence is already on the server.

### Live tracking that survives a dead phone
A phone that is switched off can't send its location, so Garuda watches for silence instead:

| What happens | What your contacts get |
|---|---|
| Phone dies, loses signal, or the app is killed | **Watchdog alert** after 45 s of silence during SOS (2 min on a walk), with the last location, time and battery |
| App closed or phone shutting down cleanly | A last-gasp `sendBeacon` ping with the final location |
| Battery drops to 15% and again at 5% | A warning with the current location (not sent while charging) |
| Phone comes back | A "back online" message, and the live map resumes |

Contacts follow along on a **no-login web page**. It shows the live path, battery, how fresh the location is, buttons to call her or 112, and the audio clips.

### Companion
Reads out your progress once a minute ("About 6 minutes to go. Quiet stretch in 200 m."), so you can hold the phone to your ear like a call. One tap reaches a real person.

## Screens

| Plan | Routes | Navigate | Companion |
|:-:|:-:|:-:|:-:|
| ![Plan a walk](docs/screenshots/plan.png) | ![Choose a route](docs/screenshots/routes.png) | ![Live navigation](docs/screenshots/navigate.png) | ![Companion](docs/screenshots/companion.png) |
| **Contacts** | **SOS** | **What a contact sees** | **Welcome** |
| ![Emergency contacts](docs/screenshots/contacts.png) | ![SOS](docs/screenshots/sos.png) | ![Contact tracking page](docs/screenshots/contact-view.png) | ![Welcome](docs/screenshots/welcome.png) |

<sub>Screenshots use demo route data, and the map tiles are left blank.</sub>

## How the score works

`backend/app/services/safety.py` is pure Python, with no network calls, and is unit-tested.

```
for each point every 40 m along a route:
    activity = Σ weight(place)  for places within 75 m that are open at this hour
               police 3 · hospital 2 · fuel 2 · metro 2 · eatery 1.5 · bus stop 1.2 · shop 1 · park 0 after dark
    light    = 1 if the street is tagged lit, 0 if tagged unlit, 0.4 if unknown
    safety   = night ? 0.6·activity + 0.4·light : 0.85·activity + 0.15·light

score = 65% × mean safety  +  35% × (1 − longest quiet stretch / 600 m)
```

Candidate routes come from **OSRM** (OpenStreetMap walking router). All points of interest and street lighting for the area come from a single **Overpass** query.

## Architecture

```
frontend/  React PWA (installable)
  components/   one file per screen, plus MapComponent (Leaflet) and RouteStrip
  utils/        tracker.js (GPS, battery, wake lock, beacon), journey.js (progress on route)
  styles/       garuda.css, the whole design system (see DESIGN.md)

backend/   FastAPI + SQLAlchemy 2 (MySQL in production, SQLite for tests)
  routers/      users & contacts · trips & SOS · routes & place search
  services/     safety.py (scoring) · routing.py (OSRM + Overpass)
                tracking.py (pings, battery alerts, dark-phone watchdog) · notifier.py (SMS)
  tests/        34 tests
```

## Run it

**Backend + MySQL with Docker**

```bash
docker compose up --build          # API on http://localhost:8000, docs at /docs
```

**Or without Docker**

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env               # leave DATABASE_URL out to use a local SQLite file
uvicorn app.main:app --reload
pytest
```

**Frontend**

```bash
cd frontend
npm install
npm start                          # http://localhost:3000
```

### SMS
With `SMS_PROVIDER=console`, messages print in the backend terminal, and the app offers a **Text all contacts** button that opens the phone's SMS app with the alert filled in. Set `SMS_PROVIDER=twilio` or `fast2sms` in `.env` to send automatically. Fast2SMS is cheaper in India but needs DLT registration for production.

### Trying it on a phone
Browsers only give GPS to HTTPS pages (or localhost). Deploy it, or expose both servers with `ngrok`. Set `PUBLIC_APP_URL` so the tracking links work on your contacts' phones.

## Honest limits

- **It's a web app.** Browsers pause GPS when the screen locks, especially on iPhone. Garuda keeps the screen awake during a walk or SOS, and the server watchdog covers the gap. Continuous background tracking would need a native build.
- **It doesn't have live crowd counts.** "Busy" means places that are *likely open*, based on OpenStreetMap. Coverage varies by area, and lighting data is sparse in Indian cities.
- **The SOS button doesn't replace 112.** It makes the call one tap away and gets your location to people who can act.

## Roadmap

- Crowd-sourced density from Garuda users walking the same streets
- Live foot-traffic data, and an "unsafe here" layer reported by users
- Kannada and Hindi interface
- Native Android build for background tracking and automatic SMS

## Design

The interface is designed around a Bengaluru street at night: sodium-amber light where people are, dim dashed lines where they aren't, and Indian Railways station boards for destinations. See [DESIGN.md](DESIGN.md).

## License

[MIT](LICENSE) © TM Varsha
