import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { api } from '../services/api';
import MapComponent from './MapComponent';
import SOSButton from './SOSButton';
import './PreJourneySetup.css';

const PreJourneySetup = () => {
  const { user, contacts, position, active, dest, setDest, setPlan, setSelectedId, prefs, setPrefs, triggerSOS } = useGaruda();
  const navigate = useNavigate();
  const [query, setQuery] = useState(dest?.label || '');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const debounce = useRef(null);

  useEffect(() => {
    clearTimeout(debounce.current);
    if (query.trim().length < 3 || (dest && query === dest.label)) {
      setResults([]);
      return;
    }
    debounce.current = setTimeout(() => {
      api.geocode(query.trim(), position).then(setResults).catch(() => setResults([]));
    }, 450);
    return () => clearTimeout(debounce.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const choose = (d) => {
    setDest(d);
    setQuery(d.label);
    setResults([]);
    setErr('');
  };

  const onMapClick = (pt) => choose({ ...pt, label: `Dropped pin (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})` });

  const toggleSetting = (key) => setPrefs((p) => ({ ...p, [key]: !p[key] }));

  const findRoutes = async () => {
    if (!dest) return setErr('Search for a place or tap the map to set where you are going.');
    if (!position) return setErr('Waiting for your GPS location — allow location access for Garuda.');
    setLoading(true);
    setErr('');
    try {
      const p = await api.safestRoutes({ lat: position.lat, lng: position.lng }, { lat: dest.lat, lng: dest.lng });
      setPlan(p);
      setSelectedId(p.routes[0]?.id ?? null);
      navigate('/routes');
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="setup-container">
      <div className="top-bar">
        <Link to="/setup/contacts" className="back-btn" aria-label="Emergency contacts" title="Emergency contacts">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
            <circle cx="9" cy="7" r="4"></circle>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
          </svg>
        </Link>
        <h1>Before you leave</h1>
        <div className="top-bar-sos">
          <SOSButton compact onTrigger={triggerSOS} />
        </div>
      </div>

      {active && (
        <button className="g-banner g-banner--live" onClick={() => navigate(active.mode === 'sos' ? '/sos' : '/navigate')}>
          {active.mode === 'sos' ? 'SOS is active — open' : 'Trip in progress — sharing live location →'}
        </button>
      )}
      {!contacts.length && (
        <Link to="/setup/contacts" className="g-banner g-banner--warn">
          Add an emergency contact so SOS can reach someone →
        </Link>
      )}

      <div className="input-wrapper">
        <div className="input-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
        </div>
        <input
          type="text"
          className="location-input"
          placeholder="Where are you going?"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setDest(null);
          }}
        />
        {results.length > 0 && (
          <ul className="g-results">
            {results.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button onClick={() => choose(r)}>{r.label}</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="map-preview">
        <MapComponent me={position} destination={dest} onMapClick={onMapClick} />
      </div>

      <div className="settings-card">
        <div className="toggle-row">
          <svg className="row-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
            <circle cx="9" cy="7" r="4"></circle>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
          </svg>
          <div className="row-content">
            <span className="row-label">Share live location</span>
            <span className="row-sublabel">
              With {contacts.length} contact{contacts.length === 1 ? '' : 's'} for this trip
            </span>
          </div>
          <label className="switch">
            <input type="checkbox" checked={prefs.share} onChange={() => toggleSetting('share')} />
            <span className="slider"></span>
          </label>
        </div>

        <div className="toggle-row">
          <svg className="row-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
            <line x1="12" y1="19" x2="12" y2="23"></line>
            <line x1="8" y1="23" x2="16" y2="23"></line>
          </svg>
          <div className="row-content">
            <span className="row-label">Record audio during trip</span>
            <span className="row-sublabel">Uploaded every 15 s · SOS always records</span>
          </div>
          <label className="switch">
            <input type="checkbox" checked={prefs.audio} onChange={() => toggleSetting('audio')} disabled={!prefs.share} />
            <span className="slider"></span>
          </label>
        </div>
      </div>

      {err && <p className="g-error">{err}</p>}

      <div className="footer-section">
        <button className="lock-btn" onClick={findRoutes} disabled={loading}>
          {loading ? 'Checking busy streets…' : 'Find Safest Route'}
        </button>
        <p className="lock-note">
          Ranked by people and open places around you right now{user?.name ? `, ${user.name.split(' ')[0]}` : ''}.
        </p>
      </div>
    </div>
  );
};

export default PreJourneySetup;
