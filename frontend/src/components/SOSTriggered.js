import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';

const CLIP_S = 15;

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
    const body = active?.message || `SOS from ${user?.name || 'me'}. I need help. https://maps.google.com/?q=${position?.lat},${position?.lng}`;
    return `sms:${phones}?body=${encodeURIComponent(body)}`;
  };

  const safe = async () => {
    await endSession();
    navigate('/');
  };

  let status = 'Finding your location and alerting your contacts.';
  if (error) status = error;
  else if (serverSms) status = `${active.contacts_notified} contact${active.contacts_notified === 1 ? ' has' : 's have'} your live location. They can watch you on the map.`;
  else if (isSOS) status = 'Your live location is ready. Send it to your contacts with the button below.';

  const mm = Math.floor(elapsed / 60);
  const ss = String(elapsed % 60).padStart(2, '0');

  return (
    <main className="screen screen--sos">
      <div style={{ display: 'grid', gap: 10, paddingTop: 12 }}>
        <h1 className="t-display sos-title">{isSOS ? 'SOS is on' : 'Starting SOS'}</h1>
        <p className="t-body" aria-live="assertive">{status}</p>
      </div>

      <a className="btn btn--sos" href="tel:112">Call 112</a>
      {!serverSms && contacts.length > 0 && (
        <a className="btn btn--primary" href={smsHref()}>{contacts.length === 1 ? `Text ${contacts[0].name.split(' ')[0]}` : `Text all ${contacts.length} contacts`}</a>
      )}

      {contacts.length > 0 ? (
        <ul className="people">
          {contacts.map((c) => (
            <li key={c.id}>
              <a href={`tel:${c.phone}`}>
                <span className="avatar" aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</span>
                <span className="people__who">
                  {c.name}
                  <small>{serverSms ? 'Alert sent' : c.relation || c.phone}</small>
                </span>
                <span className="people__call">Call</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note note--sos">You have no emergency contacts saved. Call 112.</p>
      )}

      <div style={{ display: 'grid', gap: 8 }}>
        <p className="t-small">
          {rec.recording
            ? `Recording audio, ${mm}:${ss}. ${rec.clips || 0} clip${rec.clips === 1 ? '' : 's'} saved for your contacts.`
            : rec.denied
            ? 'The microphone is blocked, so no audio is being recorded.'
            : rec.supported === false
            ? 'This browser cannot record audio.'
            : 'Starting the recording.'}
          {isSOS && link.online === false ? ' No internet: updates will send when the signal returns.' : ''}
        </p>
        {rec.recording && <div className="meter" aria-hidden="true"><i style={{ width: `${((elapsed % CLIP_S) / CLIP_S) * 100}%` }} /></div>}
        <p className="t-small">Keep this screen on. If your phone switches off, your contacts get your last location automatically.</p>
      </div>

      <div className="screen__push">
        {confirmSafe ? (
          <div className="btn-row">
            <button className="btn" onClick={() => setConfirmSafe(false)}>Keep SOS on</button>
            <button className="btn btn--primary" onClick={safe}>I'm safe, stop</button>
          </div>
        ) : (
          <button className="btn" onClick={() => (isSOS ? setConfirmSafe(true) : navigate('/'))}>I'm safe</button>
        )}
      </div>
    </main>
  );
};

export default SOSTriggered;
