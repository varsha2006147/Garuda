import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { guidance, progressOn } from '../utils/journey';
import MapComponent from './MapComponent';
import PassiveStatusBar from './PassiveStatusBar';
import SOSButton from './SOSButton';
import './LiveNavigation.css';

function segmentLabel(seg) {
  if (!seg) return 'Locating you on the route…';
  if (seg.safety >= 0.6) return 'Busy street · places open';
  if (seg.safety >= 0.35) return 'Some people around';
  return 'Quiet stretch — stay alert';
}

const LiveNavigation = () => {
  const { plan, selectedId, dest, position, active, triggerSOS, endSession } = useGaruda();
  const navigate = useNavigate();
  const [confirmEnd, setConfirmEnd] = useState(false);

  if (!plan) return <Navigate to="/" replace />;
  const route = plan.routes.find((r) => r.id === selectedId) || plan.routes[0];
  const prog = progressOn(route, position);
  const g = guidance(prog);
  const seg = prog?.current;
  const segColor = !seg ? '#8e8e93' : seg.safety >= 0.6 ? '#1d9e75' : seg.safety >= 0.35 ? '#ffb800' : '#e53935';

  const finish = async () => {
    await endSession();
    navigate('/');
  };

  return (
    <div className="live-nav-container" style={{ paddingBottom: '0' }}>
      <div className="nav-top-bar">
        <button className="nav-back-btn" onClick={() => navigate('/routes')} aria-label="Back to routes">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
        </button>
        <div className="status-badge">
          <span className="status-text">{active ? 'En Route · Shared' : 'En Route'}</span>
          <div className="pulse-dot"></div>
        </div>
        <div style={{ width: '44px' }}></div>
      </div>

      <div className="live-map-area">
        <MapComponent me={position} destination={dest} routes={[route]} selectedId={route.id} fit="routes" />
        <div className="safety-overlay">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={segColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span className="safety-text">{segmentLabel(seg)}</span>
        </div>
      </div>

      <div className="guidance-card">
        <h2 className="next-instruction">{g.title}</h2>
        <p className="safety-warning">{g.note}</p>
      </div>

      {confirmEnd ? (
        <div className="g-confirm">
          <p>Tell your contacts you reached safely and stop sharing?</p>
          <div className="g-row">
            <button className="g-btn" onClick={() => setConfirmEnd(false)}>Not yet</button>
            <button className="g-btn g-btn--primary" onClick={finish}>Yes, I've reached</button>
          </div>
        </div>
      ) : (
        <div className="action-row" style={{ paddingBottom: '24px' }}>
          <button className="action-btn btn-companion" onClick={() => navigate('/companion')} aria-label="Companion mode" title="Companion mode">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </button>

          <div className="btn-sos-wrapper">
            <div className="sos-pulse-ring"></div>
            <SOSButton onTrigger={triggerSOS} />
          </div>

          <button className="action-btn btn-check-in" onClick={() => setConfirmEnd(true)} aria-label="I've reached" title="I've reached">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </button>
        </div>
      )}

      <PassiveStatusBar progress={prog} />
    </div>
  );
};

export default LiveNavigation;
