import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useGaruda } from "../App";
import MapComponent from "../components/MapComponent";
import RouteCard from "../components/RouteCard";
import SOSButton from "../components/SOSButton";
import { api } from "../services/api";

function shareLink(url, name) {
  const text = `${name} is sharing live location with you on Garuda`;
  if (navigator.share) navigator.share({ title: "Garuda live location", text, url }).catch(() => {});
  else navigator.clipboard?.writeText(url);
}

export default function Home() {
  const { user, contacts, position, active, link, error, setError, triggerSOS, startTrip, endSession } = useGaruda();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [dest, setDest] = useState(null); // {lat,lng,label}
  const [plan, setPlan] = useState(null); // backend RouteResponse
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const debounce = useRef(null);

  useEffect(() => {
    clearTimeout(debounce.current);
    if (query.trim().length < 3 || (dest && query === dest.label)) {
      setResults([]);
      return;
    }
    debounce.current = setTimeout(() => {
      api.geocode(query.trim(), position).then(setResults).catch(() => setResults([]));
    }, 450);
    return () => clearTimeout(debounce.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const chooseDest = async (d) => {
    setDest(d);
    setQuery(d.label);
    setResults([]);
    setPlan(null);
    if (!position) {
      setError("Waiting for your GPS location…");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const p = await api.safestRoutes({ lat: position.lat, lng: position.lng }, { lat: d.lat, lng: d.lng });
      setPlan(p);
      setSelected(p.routes[0]?.id ?? null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const onMapClick = (pt) => {
    if (active) return;
    chooseDest({ ...pt, label: `Dropped pin (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})` });
  };

  const go = async () => {
    try {
      const s = await startTrip({ lat: dest.lat, lng: dest.lng }, dest.label.split(",")[0]);
      if (s.sms_fallback?.length) {
        // No SMS gateway configured on the server: let the phone's SMS app send the link.
        window.location.href = `sms:${s.sms_fallback.join(",")}?body=${encodeURIComponent(s.message)}`;
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const routes = plan?.routes || [];
  const sel = routes.find((r) => r.id === selected);

  return (
    <div className="home">
      <MapComponent me={position} destination={dest} routes={routes} selectedId={selected} onMapClick={onMapClick} fit={sel ? "routes" : null} bottomPad={Math.round(window.innerHeight * 0.55)} />

      <header className="topbar">
        <span className="brand">Garuda</span>
        {active ? (
          <span className={`pill ${link.online ? "pill--live" : "pill--warn"}`}>
            {active.mode === "sos" ? "SOS" : "Sharing live"} {link.online ? "●" : "· offline, retrying"}
          </span>
        ) : (
          <Link to="/profile" className="pill">
            {user?.name} · {contacts.length} contact{contacts.length === 1 ? "" : "s"}
          </Link>
        )}
      </header>

      <div className="sheet">
        {!contacts.length && (
          <Link to="/profile" className="banner banner--warn">
            Add an emergency contact so SOS can reach someone →
          </Link>
        )}
        {error && <div className="banner banner--error">{error}</div>}

        {active?.mode === "trip" ? (
          <div className="trip-active">
            <div>
              <strong>Live location shared</strong>
              <div className="muted">
                {contacts.length} contact{contacts.length === 1 ? "" : "s"} can follow you. Keep this screen open.
                {link.sentAt && ` Last update ${link.sentAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`}
              </div>
            </div>
            <div className="row">
              <button className="btn" onClick={() => shareLink(active.share_url, user?.name)}>Share link</button>
              <button className="btn btn--primary" onClick={endSession}>I've reached</button>
            </div>
          </div>
        ) : (
          <>
            <div className="search">
              <input
                placeholder="Where to? (or tap the map)"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDest(null);
                }}
              />
              {results.length > 0 && (
                <ul className="search__results">
                  {results.map((r) => (
                    <li key={`${r.lat},${r.lng}`}>
                      <button onClick={() => chooseDest(r)}>{r.label}</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {loading && <p className="muted">Checking which streets are busy and lit right now…</p>}

            {plan && (
              <>
                <p className="muted small">
                  Ranked for {String(plan.hour).padStart(2, "0")}:00 {plan.is_night ? "(night — lighting counts more)" : ""}. Green = busy, red = quiet.
                </p>
                <div className="routes">
                  {routes.map((r) => (
                    <RouteCard key={r.id} route={r} selected={r.id === selected} onSelect={setSelected} />
                  ))}
                </div>
                <button className="btn btn--primary btn--block" onClick={go} disabled={!contacts.length}>
                  Start trip & share live location
                </button>
              </>
            )}
          </>
        )}
      </div>

      <div className="sos-dock">
        <SOSButton onTrigger={triggerSOS} />
      </div>
    </div>
  );
}
