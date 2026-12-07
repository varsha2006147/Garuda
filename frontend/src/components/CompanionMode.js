import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { guidance, progressOn } from '../utils/journey';
import './CompanionMode.css';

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
 * Walks with you: reads out how far you have left and what kind of street is ahead,
 * once a minute, so you can keep the phone at your ear like a call. One tap to call a real contact.
 */
const CompanionMode = () => {
  const { plan, selectedId, position, contacts } = useGaruda();
  const navigate = useNavigate();
  const [micActive, setMicActive] = useState(true);
  const [messages, setMessages] = useState([]);
  const posRef = useRef(position);
  posRef.current = position;

  const route = plan?.routes.find((r) => r.id === selectedId) || plan?.routes[0];
  const first = contacts[0];

  useEffect(() => {
    if (!route) return;
    const update = () => {
      const prog = progressOn(route, posRef.current);
      const g = guidance(prog);
      const text = prog
        ? prog.arrived
          ? "You've arrived. Well done."
          : `You're about ${prog.remainingMin} minute${prog.remainingMin === 1 ? '' : 's'} away. ${g.note}`
        : 'Still finding your location. Keep walking on the highlighted route.';
      setMessages((m) => [...m.slice(-3), { id: Date.now(), text }]);
      return text;
    };
    const opening = update();
    if (micActive) speak(opening);
    const id = setInterval(() => {
      const t = update();
      if (micActive) speak(t);
    }, SPEAK_EVERY_MS);
    return () => {
      clearInterval(id);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [route, micActive]);

  if (!plan) return <Navigate to="/" replace />;

  return (
    <div className="companion-container">
      <div className="companion-header">
        <div className="avatar">G</div>
        <h2 className="companion-name">Garuda Companion</h2>
        <span className="companion-status">{micActive ? 'Voice updates on · Walking with you' : 'Voice muted · Walking with you'}</span>
      </div>

      <div className="waveform" style={{ opacity: micActive ? 1 : 0.3 }}>
        <div className="waveform-bar"></div>
        <div className="waveform-bar"></div>
        <div className="waveform-bar"></div>
        <div className="waveform-bar"></div>
        <div className="waveform-bar"></div>
      </div>

      <div className="messages-area">
        {messages.map((m) => (
          <div key={m.id} className="message-bubble">{m.text}</div>
        ))}

        {first && (
          <div className="action-bubble">
            <p className="action-text">Want to talk to a real person instead?</p>
            <div className="action-buttons">
              <a className="cm-btn btn-outline" href={`tel:${first.phone}`}>Call {first.name.split(' ')[0]}</a>
              <button className="cm-btn btn-filled" onClick={() => navigate('/navigate')}>Keep going</button>
            </div>
          </div>
        )}
      </div>

      <div className="companion-controls">
        <button
          className="control-btn btn-mic"
          onClick={() => setMicActive(!micActive)}
          style={{ opacity: micActive ? 1 : 0.5 }}
          aria-label={micActive ? 'Mute voice updates' : 'Turn on voice updates'}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {micActive ? (
              <>
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                <line x1="12" y1="19" x2="12" y2="23"></line>
                <line x1="8" y1="23" x2="16" y2="23"></line>
              </>
            ) : (
              <>
                <line x1="1" y1="1" x2="23" y2="23"></line>
                <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path>
                <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path>
                <line x1="12" y1="19" x2="12" y2="23"></line>
                <line x1="8" y1="23" x2="16" y2="23"></line>
              </>
            )}
          </svg>
        </button>

        <button className="control-btn btn-end" onClick={() => navigate('/navigate')} aria-label="Close companion">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path>
            <line x1="23" y1="1" x2="1" y2="23"></line>
          </svg>
        </button>
      </div>
    </div>
  );
};

export default CompanionMode;
