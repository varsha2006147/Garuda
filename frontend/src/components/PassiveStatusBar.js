import React, { useEffect, useState } from 'react';
import { useGaruda } from '../App';
import { readBattery } from '../utils/tracker';

function gps(acc) {
  if (acc == null) return { text: 'searching', weak: true };
  if (acc <= 20) return { text: 'strong', weak: false };
  if (acc <= 60) return { text: 'good', weak: false };
  return { text: 'weak', weak: true };
}

/** One quiet line of facts under the navigation: time left, battery, GPS, network, recording. */
const PassiveStatusBar = ({ progress }) => {
  const { position, active, link, rec } = useGaruda();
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

  const g = gps(position?.accuracy_m);
  const net = online && link.online !== false;

  return (
    <p className="gauges" aria-label="Status">
      <span><b>{progress ? `${progress.remainingMin} min` : '–'}</b> left</span>
      <span className={battery != null && battery <= 15 ? 'weak' : ''}>Battery <b>{battery != null ? `${battery}%` : '–'}</b></span>
      <span className={g.weak ? 'weak' : ''}>GPS <b>{g.text}</b></span>
      <span className={net ? '' : 'weak'}>{net ? 'Online' : 'Offline, retrying'}</span>
      {active && rec.recording && <span>Recording, <b>{rec.clips || 0}</b> saved</span>}
      {active && link.sentAt && (
        <span>Last sent <b>{link.sentAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b></span>
      )}
    </p>
  );
};

export default PassiveStatusBar;
