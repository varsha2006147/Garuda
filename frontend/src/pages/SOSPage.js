import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGaruda } from "../App";
import { SOSRecorder } from "../components/Audiorecorder";
import MapComponent from "../components/MapComponent";

export default function SOSPage() {
  const { user, contacts, position, active, link, error, endSession } = useGaruda();
  const [rec, setRec] = useState({});
  const [confirmSafe, setConfirmSafe] = useState(false);
  const recorder = useRef(null);
  const navigate = useNavigate();
  const isSOS = active?.mode === "sos";

  // Start recording as soon as the SOS session exists.
  useEffect(() => {
    if (!isSOS || recorder.current) return;
    recorder.current = new SOSRecorder(active.id, setRec);
    recorder.current.start();
    return () => {
      recorder.current?.stop();
      recorder.current = null;
    };
  }, [isSOS, active?.id]);

  const smsHref = () => {
    const phones = (active?.sms_fallback?.length ? active.sms_fallback : contacts.map((c) => c.phone)).join(",");
    const body = active?.message || `SOS from ${user?.name}. I need help. My location: https://maps.google.com/?q=${position?.lat},${position?.lng}`;
    return `sms:${phones}?body=${encodeURIComponent(body)}`;
  };

  const safe = async () => {
    recorder.current?.stop();
    await endSession();
    navigate("/");
  };

  return (
    <div className="sos-page">
      <div className="sos-page__head">
        <h1>SOS {isSOS ? "ACTIVE" : "starting…"}</h1>
        {isSOS ? (
          <p>
            {active.sms_fallback?.length
              ? "Server SMS isn't set up — tap “Text my contacts” to send the alert from your phone."
              : active.contacts_notified
              ? `${active.contacts_notified} contact${active.contacts_notified === 1 ? "" : "s"} alerted by SMS with your live location.`
              : "Live tracking started."}{" "}
            {link.online ? "Location is streaming." : "No internet — retrying."}
          </p>
        ) : (
          <p>{error || "Getting your location and alerting contacts…"}</p>
        )}
      </div>

      <a className="btn btn--call" href="tel:112">
        Call 112 (Police / Emergency)
      </a>

      <div className="sos-actions">
        {(active?.sms_fallback?.length > 0 || !isSOS) && (
          <a className="btn btn--warn" href={smsHref()}>
            Text my contacts{active?.sms_fallback?.length ? " (tap send)" : ""}
          </a>
        )}
        {contacts.slice(0, 3).map((c) => (
          <a key={c.id} className="btn" href={`tel:${c.phone}`}>
            Call {c.name}
          </a>
        ))}
        {isSOS && navigator.share && (
          <button className="btn" onClick={() => navigator.share({ title: "SOS — live location", url: active.share_url }).catch(() => {})}>
            Share live link
          </button>
        )}
      </div>

      <p className="muted small">
        {rec.recording
          ? `🎙 Recording audio — ${rec.clips || 0} clip(s) uploaded`
          : rec.denied
          ? "Microphone blocked — audio evidence is off."
          : rec.supported === false
          ? "Audio recording not supported in this browser."
          : ""}
        {" "}Keep the screen on; if the phone goes off, your contacts are alerted automatically with your last location.
      </p>

      <div className="sos-page__map">
        <MapComponent me={position} />
      </div>

      {isSOS &&
        (confirmSafe ? (
          <div className="row">
            <button className="btn" onClick={() => setConfirmSafe(false)}>Cancel</button>
            <button className="btn btn--primary" onClick={safe}>Yes, I'm safe — stop SOS</button>
          </div>
        ) : (
          <button className="btn btn--ghost btn--block" onClick={() => setConfirmSafe(true)}>
            I'm safe
          </button>
        ))}
    </div>
  );
}
