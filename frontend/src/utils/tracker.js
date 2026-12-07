/**
 * LiveTracker: streams GPS + battery to the backend for one tracking session.
 *
 * Browser limits (honest version):
 *  - GPS stops when the tab is backgrounded or the screen locks (especially on iPhone).
 *    We hold a Screen Wake Lock to keep the screen on during SOS/trips.
 *  - When the page is closing we fire one last `sendBeacon` ping, which tells contacts
 *    "the app was closed / phone is shutting down" with the last location.
 *  - Anything else (phone switched off, no signal) is caught by the server watchdog,
 *    which alerts contacts when pings stop.
 */
import { api } from "../services/api";

const MIN_INTERVAL_MS = { sos: 4000, trip: 10000 };
const HEARTBEAT_MS = { sos: 15000, trip: 30000 };
const MIN_MOVE_M = 15;

function distanceM(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export async function readBattery() {
  try {
    if (!navigator.getBattery) return {};
    const b = await navigator.getBattery();
    return { battery_pct: Math.round(b.level * 100), charging: b.charging };
  } catch {
    return {};
  }
}

export function getPosition(options = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser has no GPS access"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy }),
      (e) => reject(new Error(e.code === 1 ? "Location permission denied. Allow location for Garuda in your browser settings." : "Couldn't get your location")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000, ...options }
    );
  });
}

export class LiveTracker {
  constructor(session, { onUpdate, onError } = {}) {
    this.session = session; // {id, mode, share_token, beacon_key}
    this.onUpdate = onUpdate || (() => {});
    this.onError = onError || (() => {});
    this.last = null;
    this.lastSentAt = 0;
    this.queue = [];
    this.lastBattery = {};
    this.watchId = null;
    this.wakeLock = null;
    this.heartbeat = null;
    this._onPageHide = this._onPageHide.bind(this);
    this._onVisible = this._onVisible.bind(this);
  }

  start() {
    if (!navigator.geolocation) {
      this.onError(new Error("This browser has no GPS access"));
      return;
    }
    this.watchId = navigator.geolocation.watchPosition(
      (p) => this._onPosition({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy }),
      (e) => this.onError(new Error(e.code === 1 ? "Location permission denied" : "GPS signal lost")),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 }
    );
    // Re-send the last fix periodically so the server knows the phone is alive even when standing still.
    this.heartbeat = setInterval(() => this.last && this._send(this.last, true), HEARTBEAT_MS[this.session.mode]);
    window.addEventListener("pagehide", this._onPageHide);
    document.addEventListener("visibilitychange", this._onVisible);
    this._acquireWakeLock();
  }

  stop() {
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    clearInterval(this.heartbeat);
    window.removeEventListener("pagehide", this._onPageHide);
    document.removeEventListener("visibilitychange", this._onVisible);
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }

  async _acquireWakeLock() {
    try {
      if ("wakeLock" in navigator) this.wakeLock = await navigator.wakeLock.request("screen");
    } catch {
      /* not supported or denied (e.g. low battery mode) */
    }
  }

  _onVisible() {
    if (document.visibilityState === "visible") {
      this._acquireWakeLock(); // wake locks are dropped when the tab is hidden
      if (this.last) this._send(this.last, true);
    }
  }

  _onPageHide() {
    // Must be synchronous: the page may be gone before any await resolves.
    if (!this.last || !navigator.sendBeacon) return;
    const payload = JSON.stringify({ ...this.last, ...this.lastBattery, going_offline: true });
    navigator.sendBeacon(
      api.beaconUrl(this.session.share_token, this.session.beacon_key),
      new Blob([payload], { type: "text/plain" }) // text/plain avoids a CORS preflight
    );
  }

  _onPosition(pos) {
    const now = Date.now();
    const moved = !this.last || distanceM(this.last, pos) >= MIN_MOVE_M;
    this.last = pos;
    this.onUpdate({ position: pos });
    if (moved && now - this.lastSentAt >= MIN_INTERVAL_MS[this.session.mode]) this._send(pos);
  }

  async _send(pos, force = false) {
    if (!force && Date.now() - this.lastSentAt < 1000) return;
    this.lastSentAt = Date.now();
    const battery = await readBattery();
    this.lastBattery = battery;
    const body = { ...pos, ...battery };
    try {
      // flush anything that failed earlier (keep only the latest few to save data)
      while (this.queue.length) {
        await api.ping(this.session.id, this.queue[0]);
        this.queue.shift();
      }
      await api.ping(this.session.id, body);
      this.onUpdate({ sentAt: new Date(), battery: battery.battery_pct, online: true });
    } catch (e) {
      if (e.status === 409) {
        this.stop();
        this.onUpdate({ ended: true });
        return;
      }
      this.queue = [...this.queue, body].slice(-5);
      this.onUpdate({ online: false });
    }
  }
}
