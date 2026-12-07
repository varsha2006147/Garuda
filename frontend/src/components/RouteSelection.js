import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { fmtDist, routeFacts } from '../utils/journey';
import MapComponent from './MapComponent';
import RouteStrip, { StripLegend } from './RouteStrip';

const LETTERS = 'ABCDE';

function hourLabel(h) {
  const suffix = h >= 12 ? 'pm' : 'am';
  return `${h % 12 === 0 ? 12 : h % 12} ${suffix}`;
}

const RouteSelection = () => {
  const { plan, dest, position, selectedId, setSelectedId, prefs, startTrip, contacts } = useGaruda();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [err, setErr] = useState('');

  if (!plan) return <Navigate to="/" replace />;
  const routes = plan.routes;
  const selected = routes.find((r) => r.id === selectedId) || routes[0];
  const selIndex = routes.indexOf(selected);
  const place = dest?.label && dest.label !== 'Pin on the map' ? dest.label.split(',')[0] : 'Your pin';
  const sharing = prefs.share && contacts.length > 0;

  const start = async () => {
    setErr('');
    if (sharing) {
      setStarting(true);
      try {
        const s = await startTrip();
        if (s.sms_fallback?.length) {
          // No SMS gateway on the server yet: let the phone's own SMS app send the link.
          window.location.href = `sms:${s.sms_fallback.join(',')}?body=${encodeURIComponent(s.message)}`;
        }
      } catch (e) {
        setErr(`Live sharing didn't start: ${e.message}`);
        setStarting(false);
        return;
      }
      setStarting(false);
    }
    navigate('/navigate');
  };

  return (
    <main className="screen">
      <div className="bar">
        <button className="back" onClick={() => navigate('/')}>Change destination</button>
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        <h1 className="board" title={dest?.label}>{place}</h1>
        <p className="t-quiet">
          {routes.length} way{routes.length === 1 ? '' : 's'} to walk, ranked by how many people are around at {hourLabel(plan.hour)}.
          {plan.is_night ? ' After dark, lit streets count for more.' : ''}
        </p>
      </div>

      <div className="map-frame" style={{ height: 210 }}>
        <MapComponent me={position} destination={dest} routes={routes} selectedId={selected.id} fit="routes" bottomPad={30} />
      </div>

      <div className="routes" aria-label="Routes">
        {routes.map((r, i) => {
          const on = r.id === selected.id;
          return (
            <button key={r.id} className="route" aria-pressed={on} onClick={() => setSelectedId(r.id)}>
              <div className="route__head">
                <span className={`roundel ${on ? '' : 'roundel--off'}`}>{LETTERS[i]}</span>
                <span className="route__what">
                  <span className="t-h2" style={{ fontSize: 18 }}>{Math.round(r.duration_s / 60)} min, {fmtDist(r.distance_m)}</span>
                  <span className="t-small">
                    {r.label === 'safest' ? 'Busiest route' : r.label === 'fastest' ? 'Fastest route' : 'Another way'}
                  </span>
                </span>
                <span className="route__score">
                  <b>{(r.safety_score / 10).toFixed(1)}</b>
                  <small>out of 10</small>
                </span>
              </div>
              <RouteStrip route={r} />
              {on && (
                <ul className="route__facts">
                  {routeFacts(r).map((f) => (
                    <li key={f.text} className={f.warn ? 'warn' : ''}>{f.text}</li>
                  ))}
                </ul>
              )}
            </button>
          );
        })}
      </div>

      <StripLegend />

      <div className="screen__push">
        {err && <p className="error">{err}</p>}
        {selIndex === 0 && selected.reasons[0]?.includes('longer') && <p className="t-small">{selected.reasons[0]}.</p>}
        <button className="btn btn--primary" onClick={start} disabled={starting}>
          {starting ? 'Starting your walk' : sharing ? `Walk route ${LETTERS[selIndex]} and share live` : `Walk route ${LETTERS[selIndex]}`}
        </button>
      </div>
    </main>
  );
};

export default RouteSelection;
