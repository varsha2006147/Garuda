import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import MapComponent from "../components/MapComponent";
import { api } from "../services/api";

const POLL_MS = 5000;

function ago(s) {
  if (s == null) return "never";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}

/** What an emergency contact sees when they open the SMS link. No login needed. */
export default function Track() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let stop = false;
    const load = () =>
      api
        .track(token)
        .then((d) => !stop && (setData(d), setErr("")))
        .catch((e) => !stop && setErr(e.message));
    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [token]);

  if (err && !data) return <div className="page"><div className="card"><p className="error">{err}</p></div></div>;
  if (!data) return <div className="page"><p className="muted center">Loading…</p></div>;

  const last = data.path[data.path.length - 1];
  const me = last ? { lat: last.lat, lng: last.lng, accuracy_m: last.accuracy_m } : null;
  const ended = data.status === "ended";

  let banner = { cls: "banner--live", text: `${data.mode === "sos" ? "SOS — " : ""}Live · updated ${ago(data.seconds_since_ping)}` };
  if (ended) banner = { cls: "", text: data.mode === "sos" ? `${data.name} marked herself safe.` : `${data.name} reached / ended the trip.` };
  else if (data.went_offline_cleanly) banner = { cls: "banner--error", text: `App closed or phone shutting down — last seen ${ago(data.seconds_since_ping)}` };
  else if (data.is_dark) banner = { cls: "banner--error", text: `Phone stopped sending location ${ago(data.seconds_since_ping)}. Showing last known spot.` };

  return (
    <div className={`track ${data.mode === "sos" && !ended ? "track--sos" : ""}`}>
      <header className="track__head">
        <div>
          <h1>{data.mode === "sos" && !ended ? `🚨 ${data.name} needs help` : `${data.name}'s live location`}</h1>
          {data.destination_label && <p className="muted">Heading to {data.destination_label}</p>}
        </div>
        {last?.battery_pct != null && <span className={`pill ${last.battery_pct <= 15 ? "pill--warn" : ""}`}>🔋 {last.battery_pct}%</span>}
      </header>
      <div className={`banner ${banner.cls}`}>{banner.text}</div>

      <div className="track__map">
        <MapComponent me={me} destination={data.destination} path={data.path} fit={data.path.length > 1 ? "path" : null} />
      </div>

      {!ended && (
        <div className="track__actions">
          <a className="btn btn--primary" href={`tel:${data.phone}`}>Call {data.name}</a>
          <a className="btn btn--call" href="tel:112">Call 112</a>
          {me && (
            <a className="btn" href={`https://www.google.com/maps/dir/?api=1&destination=${me.lat},${me.lng}`} target="_blank" rel="noreferrer">
              Navigate to her
            </a>
          )}
        </div>
      )}

      {data.audio_clips.length > 0 && (
        <div className="card">
          <h3>Audio recorded during SOS</h3>
          {data.audio_clips.map((f) => (
            <audio key={f} controls src={api.audioUrl(token, f)} />
          ))}
        </div>
      )}
    </div>
  );
}
