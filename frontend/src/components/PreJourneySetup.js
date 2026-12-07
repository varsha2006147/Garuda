import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { api } from '../services/api';
import MapComponent from './MapComponent';
import SOSButton from './SOSButton';

const PeopleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);
const PinIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
  </svg>
);

function splitLabel(label) {
  const [head, ...rest] = label.split(',');
  return { head: head.trim(), rest: rest.slice(0, 2).join(',').trim() };
}

/** Home: where are you walking tonight? */
const PreJourneySetup = () => {
  const { contacts, position, active, dest, setDest, setPlan, setSelectedId, prefs, setPrefs, triggerSOS } = useGaruda();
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

  const findRoutes = async () => {
    if (!dest) return setErr('Search for a place, or tap the map where you are going.');
    if (!position) return setErr('Still waiting for your location. Allow location access for Garuda in your browser.');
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
    <main className="home">
      <div className="home__map">
        <MapComponent me={position} destination={dest} onMapClick={(pt) => choose({ ...pt, label: 'Pin on the map' })} />
      </div>

      <header className="home__top">
        <Link to="/setup/contacts" className="icon-btn" aria-label="Emergency contacts"><PeopleIcon /></Link>
        <span className="wordmark">Garuda</span>
        <SOSButton compact onTrigger={triggerSOS} />
      </header>

      <section className="sheet">
        {active && (
          <button className={`note ${active.mode === 'sos' ? 'note--sos' : 'note--live'}`} onClick={() => navigate(active.mode === 'sos' ? '/sos' : '/navigate')}>
            {active.mode === 'sos' ? 'SOS is on. Open it.' : 'You are sharing a walk. Open navigation.'}
          </button>
        )}
        {!contacts.length && (
          <Link to="/setup/contacts" className="note note--warn">Add an emergency contact so SOS can reach someone.</Link>
        )}

        <h1 className="t-h1">Where to tonight?</h1>

        <div>
          <label className="input-wrap">
            <span className="input-icon"><PinIcon /></span>
            <input
              className="input input--icon"
              placeholder="Metro station, PG, college…"
              aria-label="Destination"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDest(null);
              }}
            />
          </label>
          {results.length > 0 && (
            <ul className="results">
              {results.map((r) => {
                const { head, rest } = splitLabel(r.label);
                return (
                  <li key={`${r.lat},${r.lng}`}>
                    <button onClick={() => choose(r)}>{head}<small>{rest}</small></button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <label className="toggle">
            <span className="toggle__text">
              <strong>Share my live location</strong>
              <span className="t-small">
                {contacts.length ? `${contacts.length} contact${contacts.length === 1 ? '' : 's'} can follow this walk` : 'Add a contact first'}
              </span>
            </span>
            <span className="switch">
              <input type="checkbox" checked={prefs.share} onChange={() => setPrefs((p) => ({ ...p, share: !p.share }))} />
              <span />
            </span>
          </label>
          <label className="toggle">
            <span className="toggle__text">
              <strong>Record audio on the way</strong>
              <span className="t-small">Saved every 15 seconds. SOS always records.</span>
            </span>
            <span className="switch">
              <input type="checkbox" checked={prefs.audio} disabled={!prefs.share} onChange={() => setPrefs((p) => ({ ...p, audio: !p.audio }))} />
              <span />
            </span>
          </label>
        </div>

        {err && <p className="error">{err}</p>}
        <button className="btn btn--primary" onClick={findRoutes} disabled={loading}>
          {loading ? 'Checking which streets are busy' : 'Find the busiest route'}
        </button>
      </section>
    </main>
  );
};

export default PreJourneySetup;
