import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { guidance, progressOn, TIER_COLOR, TIER_LABEL, tier } from '../utils/journey';
import MapComponent from './MapComponent';
import PassiveStatusBar from './PassiveStatusBar';
import RouteStrip from './RouteStrip';
import SOSButton from './SOSButton';

const LiveNavigation = () => {
  const { plan, selectedId, dest, position, active, triggerSOS, endSession } = useGaruda();
  const navigate = useNavigate();
  const [confirmEnd, setConfirmEnd] = useState(false);

  if (!plan) return <Navigate to="/" replace />;
  const route = plan.routes.find((r) => r.id === selectedId) || plan.routes[0];
  const prog = progressOn(route, position);
  const g = guidance(prog);
  const here = prog?.current ? tier(prog.current.safety) : null;

  const finish = async () => {
    await endSession();
    navigate('/');
  };

  return (
    <main className="nav">
      <div className="nav__map">
        <MapComponent me={position} destination={dest} routes={[route]} selectedId={route.id} fit="routes" bottomPad={70} />
        <header className="nav__top">
          <button className="icon-btn" onClick={() => navigate('/routes')} aria-label="Back to routes">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <span style={{ flex: 1 }} />
          {active ? <span className="live">Sharing live</span> : <span className="t-small">Not sharing</span>}
        </header>
        {here && (
          <div className="nav__here">
            <i style={{ background: TIER_COLOR[here] }} /> {TIER_LABEL[here]}
          </div>
        )}
      </div>

      <section className="nav__panel">
        <div style={{ display: 'grid', gap: 6 }}>
          <h1 className="t-h1" aria-live="polite">{g.title}</h1>
          <p className="t-quiet">{g.note}</p>
        </div>

        <RouteStrip route={route} progress={prog?.fractionDone ?? 0} />

        {confirmEnd ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <p className="t-body">Tell your contacts you reached safely and stop sharing?</p>
            <div className="btn-row">
              <button className="btn" onClick={() => setConfirmEnd(false)}>Not yet</button>
              <button className="btn btn--primary" onClick={finish}>Yes, I've reached</button>
            </div>
          </div>
        ) : (
          <div className="nav__actions">
            <button className="btn" onClick={() => navigate('/companion')}>Companion</button>
            <SOSButton onTrigger={triggerSOS} />
            <button className="btn" onClick={() => setConfirmEnd(true)}>I'm here</button>
          </div>
        )}

        <PassiveStatusBar progress={prog} />
      </section>
    </main>
  );
};

export default LiveNavigation;
