import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { guidance, progressOn } from '../utils/journey';

const SPEAK_EVERY_MS = 60000;

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-IN';
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

/**
 * Walks with you: every minute it reads out how far you have left and what the street ahead is like,
 * so you can hold the phone to your ear like a call. One tap reaches a real person.
 */
const CompanionMode = () => {
  const { plan, selectedId, position, contacts } = useGaruda();
  const navigate = useNavigate();
  const [voice, setVoice] = useState(true);
  const [said, setSaid] = useState([]);
  const posRef = useRef(position);
  posRef.current = position;
  const route = plan?.routes.find((r) => r.id === selectedId) || plan?.routes[0];

  useEffect(() => {
    if (!route) return;
    const update = () => {
      const prog = progressOn(route, posRef.current);
      const g = guidance(prog);
      const text = !prog
        ? 'Still finding you on the map. Keep to the lit route.'
        : prog.arrived
        ? "You're here. Well done."
        : `About ${prog.remainingMin} minute${prog.remainingMin === 1 ? '' : 's'} to go. ${g.title}. ${g.note}`;
      setSaid((s) => [...s.slice(-2), { id: Date.now(), text }]);
      return text;
    };
    const opening = update();
    if (voice) speak(opening);
    const id = setInterval(() => {
      const t = update();
      if (voice) speak(t);
    }, SPEAK_EVERY_MS);
    return () => {
      clearInterval(id);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [route, voice]);

  if (!plan) return <Navigate to="/" replace />;

  return (
    <main className="screen companion">
      <div className="bar">
        <button className="back" onClick={() => navigate('/navigate')}>Back to the map</button>
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        <h1 className="t-h1">Walking with you</h1>
        <p className="t-quiet">Hold the phone to your ear. Garuda tells you how far is left once a minute.</p>
      </div>

      <div className={`wave ${voice ? '' : 'wave--off'}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>

      <div className="said" aria-live="polite">
        {said.map((m) => <p key={m.id}>{m.text}</p>)}
      </div>

      <div className="screen__push">
        {contacts.slice(0, 2).map((c) => (
          <a key={c.id} className="btn btn--primary" href={`tel:${c.phone}`}>Call {c.name.split(' ')[0]}</a>
        ))}
        <button className="btn" onClick={() => setVoice((v) => !v)}>{voice ? 'Mute voice' : 'Turn voice on'}</button>
      </div>
    </main>
  );
};

export default CompanionMode;
