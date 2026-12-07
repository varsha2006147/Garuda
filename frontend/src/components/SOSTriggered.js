import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import './SOSTriggered.css';

const CLIP_S = 15;

function initials(name) {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
}

const SOSTriggered = () => {
  const { user, contacts, position, active, link, rec, error, endSession } = useGaruda();
  const navigate = useNavigate();
  const [elapsed, setElapsed] = useState(0);
  const [confirmSafe, setConfirmSafe] = useState(false);
  const isSOS = active?.mode === 'sos';
  const serverSms = isSOS && !active.sms_fallback?.length && active.contacts_notified > 0;

  useEffect(() => {
    if (!rec.recording) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [rec.recording]);

  const smsHref = () => {
    const phones = (active?.sms_fallback?.length ? active.sms_fallback : contacts.map((c) => c.phone)).join(',');
    const body =
      active?.message ||
      `SOS from ${user?.name || 'me'}. I need help. My location: https://maps.google.com/?q=${position?.lat},${position?.lng}`;
    return `sms:${phones}?body=${encodeURIComponent(body)}`;
  };

  const safe = async () => {
    await endSession();
    navigate('/');
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');

  let subtext = 'Getting your location and alerting contacts…';
  if (error) subtext = error;
  else if (isSOS && serverSms) subtext = `Live location sent to ${active.contacts_notified} contact${active.contacts_notified === 1 ? '' : 's'} by SMS.`;
  else if (isSOS) subtext = 'Tap “Text all contacts” to send the alert from your phone.';

  return (
    <div className="sos-triggered-container">
      <div className="sos-header">
        <div className="sos-badge-wrapper">
          <div className="sos-expand-ring"></div>
          <div className="sos-badge-circle">SOS</div>
        </div>
        <h1 className="sos-title">{isSOS ? 'SOS Activated' : 'Activating SOS…'}</h1>
        <p className="sos-subtext">{subtext}</p>
      </div>

      <a className="sos-btn btn-emergency g-call112" href="tel:112">
        Call 112 — Police / Emergency
      </a>

      {!serverSms && contacts.length > 0 && (
        <a className="sos-btn g-sms-all" href={smsHref()}>
          Text all contacts
        </a>
      )}

      <div className="sos-contacts-list">
        {contacts.map((contact) => (
          <a key={contact.id} className="contact-row" href={`tel:${contact.phone}`}>
            <div className="contact-avatar">{initials(contact.name)}</div>
            <div className="contact-info">
              <span className="contact-name">{contact.name}{contact.relation ? ` (${contact.relation})` : ''}</span>
              <div className="contact-status">
                {serverSms ? (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="status-sent">
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    <span className="status-sent">Alert sent · tap to call</span>
                  </>
                ) : (
                  <span className="status-sending">Tap to call</span>
                )}
              </div>
            </div>
          </a>
        ))}
        {!contacts.length && <p className="sos-subtext">No emergency contacts saved — call 112.</p>}
      </div>

      <div className="recording-card">
        <div className="recording-info">
          <span className="recording-label">
            {rec.recording
              ? `Audio captured: ${mm}:${ss} · ${rec.clips || 0} clip(s) uploaded`
              : rec.denied
              ? 'Microphone blocked — no audio evidence'
              : rec.supported === false
              ? 'Audio recording not supported here'
              : 'Starting audio recording…'}
          </span>
          <span className="recording-timer">{isSOS && link.online !== false ? 'LIVE' : 'OFFLINE'}</span>
        </div>
        <div className="progress-bar-bg">
          <div className="progress-bar-fill" style={{ width: `${rec.recording ? ((elapsed % CLIP_S) / CLIP_S) * 100 : 0}%` }}></div>
        </div>
      </div>

      <p className="g-muted g-small" style={{ textAlign: 'center' }}>
        Keep this screen on. If your phone switches off, your contacts automatically get your last location.
      </p>

      <div className="sos-actions">
        {confirmSafe ? (
          <>
            <button className="sos-btn btn-cancel" onClick={() => setConfirmSafe(false)}>Keep SOS on</button>
            <button className="sos-btn g-safe" onClick={safe}>Yes, I'm safe — stop</button>
          </>
        ) : (
          <button className="sos-btn btn-cancel" onClick={() => (isSOS ? setConfirmSafe(true) : navigate('/'))}>
            I'm Safe — Cancel
          </button>
        )}
      </div>
    </div>
  );
};

export default SOSTriggered;
