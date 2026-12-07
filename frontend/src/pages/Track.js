import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import MapComponent from "../components/MapComponent";
import { api } from "../services/api";

const POLL_MS = 5000;

function ago(s) {
  if (s == null) return "no update yet";
  if (s < 10) return "just now";
  if (s < 60) return `${s} seconds ago`;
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
        .then((d) => {
          if (!stop) {
            setData(d);
            setErr("");
          }
        })
        .catch((e) => !stop && setErr(e.message));
    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [token]);

  if (err && !data)
    return (
      <main className="screen">
        <h1 className="t-h1">This link has expired</h1>
        <p className="t-quiet">{err}. If you think someone needs help, call them or call 112.</p>
      </main>
    );
  if (!data) return <main className="screen"><p className="t-quiet">Loading her location.</p></main>;

  const first = data.name.split(" ")[0];
  const last = data.path[data.path.length - 1];
  const me = last ? { lat: last.lat, lng: last.lng, accuracy_m: last.accuracy_m } : null;
  const ended = data.status === "ended";
  const sos = data.mode === "sos" && !ended;

  let headline = `${first} is walking home`;
  let note = { cls: "note--live", text: `Live. Updated ${ago(data.seconds_since_ping)}.` };
  if (sos) headline = `${first} pressed SOS`;
  if (ended) {
    headline = data.mode === "sos" ? `${first} says she is safe` : `${first} reached`;
    note = { cls: "", text: "Sharing has ended." };
  } else if (data.went_offline_cleanly) {
    note = { cls: "note--sos", text: `Her app closed or her phone switched off ${ago(data.seconds_since_ping)}. The map shows the last place we heard from her.` };
  } else if (data.is_dark) {
    note = { cls: "note--sos", text: `Her phone stopped sending location ${ago(data.seconds_since_ping)}. The map shows the last place we heard from her.` };
  }

  return (
    <main className={`screen track ${sos ? "screen--sos" : ""}`}>
      <div style={{ display: "grid", gap: 10, paddingTop: 8 }}>
        <h1 className={sos ? "t-display sos-title" : "t-h1"}>{headline}</h1>
        {data.destination_label && <p className="t-quiet">Heading to <span className="board" style={{ fontSize: 14, padding: "6px 10px 5px", verticalAlign: "middle" }}>{data.destination_label}</span></p>}
      </div>

      <p className={`note ${note.cls}`} style={{ cursor: "default" }}>{note.text}</p>

      <div className="map-frame track__map">
        <MapComponent me={me} destination={data.destination} path={data.path} fit={data.path.length > 1 ? "path" : null} />
      </div>

      <p className="track__facts">
        {last?.battery_pct != null && <span>Battery <b>{last.battery_pct}%</b></span>}
        {me?.accuracy_m != null && <span>Accurate to <b>{Math.round(me.accuracy_m)} m</b></span>}
        <span>Started <b>{new Date(data.started_at + "Z").toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</b></span>
      </p>

      {!ended && (
        <div style={{ display: "grid", gap: 10 }}>
          <div className="btn-row">
            <a className="btn btn--primary" href={`tel:${data.phone}`}>Call {first}</a>
            <a className="btn btn--sos" style={{ fontSize: 16, minHeight: 56 }} href="tel:112">Call 112</a>
          </div>
          {me && (
            <a className="btn" href={`https://www.google.com/maps/dir/?api=1&destination=${me.lat},${me.lng}`} target="_blank" rel="noreferrer">
              Get directions to her
            </a>
          )}
        </div>
      )}

      {data.audio_clips.length > 0 && (
        <section style={{ display: "grid", gap: 10 }}>
          <h2 className="t-h2">Audio from her phone</h2>
          {data.audio_clips.map((f) => <audio key={f} controls src={api.audioUrl(token, f)} />)}
        </section>
      )}
    </main>
  );
}
