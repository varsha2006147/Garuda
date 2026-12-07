import React, { useEffect, useState } from 'react';
import { useGaruda } from '../App';
import { readBattery } from '../utils/tracker';
import './PassiveStatusBar.css';

function gpsLabel(acc) {
  if (acc == null) return 'GPS: Searching';
  if (acc <= 20) return 'GPS: Strong';
  if (acc <= 60) return 'GPS: OK';
  return 'GPS: Weak';
}

const PassiveStatusBar = ({ progress }) => {
  const { position, active, link, rec, contacts } = useGaruda();
  const [isExpanded, setIsExpanded] = useState(false);
  const [battery, setBattery] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const refresh = () => readBattery().then((b) => setBattery(b.battery_pct ?? null));
    refresh();
    const id = setInterval(refresh, 30000);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const networkOk = online && link.online !== false;
  const shareCopy = () => {
    if (!active) return;
    if (navigator.share) navigator.share({ title: 'Garuda live location', url: active.share_url }).catch(() => {});
    else navigator.clipboard?.writeText(active.share_url);
  };

  return (
    <div className={`passive-status-container ${isExpanded ? 'expanded' : 'collapsed'}`}>
      <div className="swipe-handle" onClick={() => setIsExpanded(!isExpanded)}></div>

      <div className="status-row-1" onClick={() => setIsExpanded(!isExpanded)}>
        <div className="active-indicator">
          <div className="pulsing-dot-teal"></div>
          <span>{progress ? `Active · ${progress.remainingMin} min left` : 'Active'}</span>
        </div>
        <div className="progress-bar-wrapper">
          <div className="progress-bar-inner" style={{ width: `${Math.round((progress?.fractionDone || 0) * 100)}%` }}></div>
        </div>
        <span className="battery-text">{battery != null ? `${battery}%` : '—'}</span>
      </div>

      <div className="status-row-2">
        <span className="status-pill pill-gps">{gpsLabel(position?.accuracy_m)}</span>
        <span className="status-pill pill-network">Network: {networkOk ? 'Online' : 'Offline'}</span>
        <span className="status-pill pill-rec">Rec: {rec.recording ? 'On' : 'Off'}</span>
      </div>

      <div className="expanded-content">
        <div className="safety-metric-row">
          <span className="metric-label">Live location</span>
          <span className="metric-value">
            {active ? `Shared with ${contacts.length} contact${contacts.length === 1 ? '' : 's'}` : 'Not shared'}
          </span>
        </div>
        <div className="safety-metric-row">
          <span className="metric-label">Last update sent</span>
          <span className="metric-value">
            {link.sentAt ? link.sentAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}
          </span>
        </div>
        <div className="safety-metric-row">
          <span className="metric-label">Audio</span>
          <span className="metric-value">{rec.recording ? `${rec.clips || 0} clip(s) uploaded` : 'Off'}</span>
        </div>
        {active && (
          <button className="g-btn g-btn--block" onClick={shareCopy} style={{ marginTop: 12 }}>
            Share live link
          </button>
        )}
      </div>
    </div>
  );
};

export default PassiveStatusBar;
