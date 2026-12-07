import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { fmtDist, routeRisk, routeTags, scoreColor } from '../utils/journey';
import MapComponent from './MapComponent';
import './RouteSelection.css';

const LETTERS = 'ABCDE';

const RouteSelection = () => {
  const { plan, dest, position, selectedId, setSelectedId, prefs, startTrip, contacts } = useGaruda();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [err, setErr] = useState('');

  if (!plan) return <Navigate to="/" replace />;
  const routes = plan.routes;
  const selected = routes.find((r) => r.id === selectedId) || routes[0];
  const place = dest?.label?.split(',')[0] || 'Destination';

  const choose = async (route) => {
    setSelectedId(route.id);
    setErr('');
    if (prefs.share && contacts.length) {
      setStarting(true);
      try {
        const s = await startTrip();
        if (s.sms_fallback?.length) {
          // No SMS gateway on the server yet: hand the message to the phone's SMS app.
          window.location.href = `sms:${s.sms_fallback.join(',')}?body=${encodeURIComponent(s.message)}`;
        }
      } catch (e) {
        setErr(`Couldn't start live sharing: ${e.message}`);
        setStarting(false);
        return;
      }
      setStarting(false);
    }
    navigate('/navigate');
  };

  return (
    <div className="selection-container">
      <div className="selection-header">
        <button className="g-link" onClick={() => navigate('/')}>← Change destination</button>
        <h1 className="destination-summary">
          {place} · {Math.round(selected.duration_s / 60)} min walk
        </h1>
        <p className="g-muted">
          Ranked for {String(plan.hour).padStart(2, '0')}:00{plan.is_night ? ' — night, so lighting counts more' : ''}.
        </p>
      </div>

      <div className="g-route-map">
        <MapComponent me={position} destination={dest} routes={routes} selectedId={selected.id} fit="routes" />
      </div>

      <div className="route-cards-list">
        {routes.map((route, i) => {
          const score = route.safety_score / 10;
          const color = scoreColor(score);
          const risk = routeRisk(route);
          return (
            <div
              key={route.id}
              className={`route-card ${selected.id === route.id ? 'selected' : ''}`}
              onClick={() => setSelectedId(route.id)}
            >
              {route.label === 'safest' && <div className="recommended-badge">Recommended</div>}
              <div className="card-top">
                <span className="route-label">
                  Route {LETTERS[i]} — {Math.round(route.duration_s / 60)} min · {fmtDist(route.distance_m)}
                </span>
              </div>

              <div className="score-container">
                <div className="score-bar-bg">
                  <div className="score-bar-fill" style={{ width: `${route.safety_score}%`, backgroundColor: color }}></div>
                </div>
                <span className="score-number" style={{ color }}>{score.toFixed(1)}</span>
              </div>

              <div className="pill-tags">
                {routeTags(route).map((tag) => (
                  <span key={tag} className="pill">{tag}</span>
                ))}
              </div>

              {risk && (
                <div className="risk-note">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                    <line x1="12" y1="9" x2="12" y2="13"></line>
                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                  </svg>
                  {risk}
                </div>
              )}

              {selected.id === route.id && i === 0 && route.reasons[0]?.includes('longer') && (
                <p className="g-muted g-small">{route.reasons[0]}</p>
              )}

              <button
                className="choose-btn"
                disabled={starting}
                onClick={(e) => {
                  e.stopPropagation();
                  choose(route);
                }}
              >
                {starting && selected.id === route.id ? 'Starting…' : prefs.share && contacts.length ? 'Choose & share live' : 'Choose route'}
              </button>
            </div>
          );
        })}
      </div>

      {err && <p className="g-error">{err}</p>}

      <div className="legend-row">
        <div className="legend-item">
          <span className="g-swatch" style={{ background: '#1d9e75' }} />
          <span className="legend-label">Busy</span>
        </div>
        <div className="legend-item">
          <span className="g-swatch" style={{ background: '#ffb800' }} />
          <span className="legend-label">Some people</span>
        </div>
        <div className="legend-item">
          <span className="g-swatch" style={{ background: '#e53935' }} />
          <span className="legend-label">Quiet</span>
        </div>
      </div>
    </div>
  );
};

export default RouteSelection;
